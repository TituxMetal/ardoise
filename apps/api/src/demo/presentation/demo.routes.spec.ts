import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps, createApp } from '~/createApp'
import { defaultDemoSettings, type DemoSettings } from '~/demo/domain'
import { demoSeedOnBoot } from '~/demo/application'
import type { GroupDto } from '~/groups/application'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'

// Every migration, in order: the demo seed drives the adapters the running
// database serves, so the schema has to match it whole rather than a subset.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const createDemoInstance = async (demoSettings: DemoSettings) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-demo-routes-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const prisma = createPrismaClient(url)
  const auth = createAuth(prisma, demoSettings)
  const deps = {
    ...createApiDeps(prisma, demoSettings),
    signUp: auth.signUp,
    now: new Date()
  }
  const app = createApp(prisma, auth, demoSettings)
  return { prisma, auth, app, deps }
}

const demoMode: DemoSettings = { ...defaultDemoSettings, demoMode: true }
const normalMode: DemoSettings = { ...defaultDemoSettings, demoMode: false }

const memberId = (slate: GroupDto | null, name: string) =>
  slate?.members.find(member => member.name === name)?.userId ?? ''

const status = (app: ReturnType<typeof createApp>) => app.request('/demo/status')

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
    const { app, deps } = await createDemoInstance(demoMode)
    const outcome = await demoSeedOnBoot({ ...deps, demoMode: true })
    const seeded = outcome.seeded ? outcome.slate : null

    const body = await demoAccountsOf(app)

    expect(body.accounts).toEqual([
      { id: memberId(seeded, 'Bob'), name: 'Bob', balance: -1000 },
      { id: memberId(seeded, 'Léa'), name: 'Léa', balance: 1000 }
    ])
    expect(body.groups).toEqual([{ id: seeded?.id, name: 'Démo Ardoise' }])
    expect(body.lastResetAt).toBeNull()
  })

  it('answers without a session, so the sign-in card can read the same signal', async () => {
    const { app, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })

    const response = await status(app)

    expect(response.status).toBe(200)
  })

  it('leaves a real Group out of both the Balances and the Group list', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    const outcome = await demoSeedOnBoot({ ...deps, demoMode: true })
    const leaId = memberId(outcome.seeded ? outcome.slate : null, 'Léa')
    const bobId = memberId(outcome.seeded ? outcome.slate : null, 'Bob')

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
      { id: bobId, name: 'Bob', balance: -1000 },
      { id: leaId, name: 'Léa', balance: 1000 }
    ])
    expect(body.groups.map(group => group.id)).not.toContain('g-real')
  })
})
