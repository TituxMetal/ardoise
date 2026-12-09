import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps, createApp } from '~/createApp'
import { defaultDemoSettings, type DemoSettings } from '~/demo/domain'
import { demoSeedOnBoot } from '~/demo/application'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'

// Every migration, in order: the demo seed drives the adapters the running
// database serves, so the schema has to match it whole rather than a subset.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

type Prisma = Awaited<ReturnType<typeof createDemoInstance>>['prisma']

const createDemoInstance = async (demoSettings: DemoSettings) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-demo-routes-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const prisma = createPrismaClient(url)
  const auth = createAuth(prisma, demoSettings)
  const deps = {
    ...createApiDeps(prisma),
    signUp: auth.signUp,
    now: new Date()
  }
  const app = createApp(prisma, auth, demoSettings)
  return { prisma, auth, app, deps }
}

const demoMode: DemoSettings = { ...defaultDemoSettings, demoMode: true }
const normalMode: DemoSettings = { ...defaultDemoSettings, demoMode: false }

const demoAccountId = async (prisma: Prisma, email: string) =>
  (await prisma.user.findFirstOrThrow({ where: { email } })).id

/** The ids the panel names, by the published Demo emails: some are in no Group at all. */
const demoAccountIds = async (prisma: Prisma) => ({
  bob: await demoAccountId(prisma, 'bob@ardoise.test'),
  camille: await demoAccountId(prisma, 'camille@ardoise.test'),
  lea: await demoAccountId(prisma, 'lea@ardoise.test'),
  mina: await demoAccountId(prisma, 'mina@ardoise.test'),
  nino: await demoAccountId(prisma, 'nino@ardoise.test')
})

const status = (app: ReturnType<typeof createApp>) => app.request('/demo/status')

const switchTo = async (app: ReturnType<typeof createApp>, userId: string) => {
  const response = await app.request('/demo/sessions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId })
  })
  return response.headers
    .getSetCookie()
    .map(cookie => cookie.split(';')[0])
    .join('; ')
}

const demoAccountsOf = async (app: ReturnType<typeof createApp>) => {
  const response = await status(app)
  const body = (await response.json()) as {
    accounts: { id: string; name: string; balance: number }[]
    groups: { id: string; name: string }[]
    lastResetAt: string | null
  }
  return body
}

describe('GET /demo/status', () => {
  it('answers 404 on an instance whose flag is off', async () => {
    const { app, deps } = await createDemoInstance(normalMode)
    await demoSeedOnBoot({ ...deps, demoMode: false })

    const response = await status(app)

    expect(response.status).toBe(404)
  })

  it('answers the Demo accounts with their derived Balances and the demo Groups', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)

    const body = await demoAccountsOf(app)

    expect(body.accounts).toEqual([
      {
        id: ids.bob,
        name: 'Bob',
        balance: -33,
        groupIds: ['demo-1-coloc', 'demo-2-week-end', 'demo-3-anniversaire']
      },
      {
        id: ids.camille,
        name: 'Camille',
        balance: -333,
        groupIds: ['demo-1-coloc', 'demo-3-anniversaire', 'demo-4-bureau']
      },
      {
        id: ids.lea,
        name: 'Léa',
        balance: 766,
        groupIds: ['demo-1-coloc', 'demo-2-week-end', 'demo-3-anniversaire']
      },
      { id: ids.mina, name: 'Mina', balance: 0, groupIds: [] },
      { id: ids.nino, name: 'Nino', balance: -400, groupIds: ['demo-4-bureau'] }
    ])
    // The ids are the dataset's own, never minted per run: a shared link survives a Reset.
    expect(body.groups).toEqual([
      { id: 'demo-1-coloc', name: 'Coloc' },
      { id: 'demo-2-week-end', name: 'Week-end' },
      { id: 'demo-3-anniversaire', name: 'Anniversaire' },
      { id: 'demo-4-bureau', name: 'Bureau' }
    ])
    expect(body.lastResetAt).toBeNull()
  })

  it('answers without a session, so the sign-in card can read the same signal', async () => {
    const { app, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })

    const response = await status(app)

    expect(response.status).toBe(200)
  })

  it('leaves the free seat of Bureau to a Demo account that is not yet a Member', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)

    // The published Invite link is live before anybody signs in, which is what makes
    // the flow playable by a visitor rather than a fixture only a spec can reach.
    const preview = await app.request('/invites/ardoise-demo-invite/preview')
    // Mina is the Demo account the runbook sends to that link, one click from the panel.
    const cookie = await switchTo(app, ids.mina)
    const joined = await app.request('/invites/ardoise-demo-invite', {
      method: 'POST',
      headers: { cookie }
    })
    const group = (await joined.json()) as { members: { name: string }[] }

    expect(preview.status).toBe(200)
    expect(((await preview.json()) as { name: string }).name).toBe('Bureau')
    expect(joined.status).toBe(200)
    expect(group.members.map(member => member.name).sort()).toEqual(['Camille', 'Mina', 'Nino'])
  })

  it('leaves a real Group out of both the Balances and the Group list', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)
    const leaId = ids.lea
    const bobId = ids.bob

    await prisma.group.create({
      data: {
        id: 'g-real',
        name: 'Vrai Groupe',
        inviteSecret: 'real-invite',
        members: {
          create: [
            { id: 'm-real-1', userId: leaId, name: 'Léa' },
            { id: 'm-real-2', userId: bobId, name: 'Bob' }
          ]
        },
        expenses: {
          create: {
            id: 'e-real',
            label: 'Loyer',
            day: '2026-01-02',
            amount: 5000,
            payerId: leaId,
            parts: {
              create: [{ userId: bobId, amount: 5000, ordinal: 0 }]
            }
          }
        }
      }
    })

    const body = await demoAccountsOf(app)

    expect(body.accounts).toEqual([
      {
        id: ids.bob,
        name: 'Bob',
        balance: -33,
        groupIds: ['demo-1-coloc', 'demo-2-week-end', 'demo-3-anniversaire']
      },
      {
        id: ids.camille,
        name: 'Camille',
        balance: -333,
        groupIds: ['demo-1-coloc', 'demo-3-anniversaire', 'demo-4-bureau']
      },
      {
        id: ids.lea,
        name: 'Léa',
        balance: 766,
        groupIds: ['demo-1-coloc', 'demo-2-week-end', 'demo-3-anniversaire']
      },
      { id: ids.mina, name: 'Mina', balance: 0, groupIds: [] },
      { id: ids.nino, name: 'Nino', balance: -400, groupIds: ['demo-4-bureau'] }
    ])
    expect(body.groups.map(group => group.id)).not.toContain('g-real')
  })
})
