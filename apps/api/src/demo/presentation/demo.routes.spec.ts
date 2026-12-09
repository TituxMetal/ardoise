import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps, createApp } from '~/createApp'
import { defaultDemoSettings, type DemoSettings } from '~/shared/domain'
import { demoSeedOnBoot } from '../application'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { allMigrationsSql } from '~/shared/test'

type Prisma = Awaited<ReturnType<typeof createDemoInstance>>['prisma']

const createDemoInstance = async (demoSettings: DemoSettings) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-demo-routes-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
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

describe('POST /demo/sessions', () => {
  const switchRequest = (app: ReturnType<typeof createApp>, userId: string, site?: string) =>
    app.request('/demo/sessions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(site === undefined ? {} : { 'sec-fetch-site': site })
      },
      body: JSON.stringify({ userId })
    })

  it('refuses a switch asked for by another site, and hands out no cookie', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)

    const response = await switchRequest(app, ids.lea, 'cross-site')

    expect(response.status).toBe(403)
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('refuses a foreign Origin when the browser states no Sec-Fetch-Site', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)

    // An older browser, or a header a proxy stripped: the origin is the only signal left.
    const response = await app.request('/demo/sessions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
      body: JSON.stringify({ userId: ids.lea })
    })

    expect(response.status).toBe(403)
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('accepts a same-origin Origin, which is what the panel sends', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)

    const response = await app.request('/demo/sessions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://ardoise.test',
        'x-forwarded-host': 'ardoise.test'
      },
      body: JSON.stringify({ userId: ids.lea })
    })

    expect(response.status).toBe(204)
  })

  it('lets the panel switch from the page it is on', async () => {
    const { app, prisma, deps } = await createDemoInstance(demoMode)
    await demoSeedOnBoot({ ...deps, demoMode: true })
    const ids = await demoAccountIds(prisma)

    const response = await switchRequest(app, ids.lea, 'same-origin')

    expect(response.status).toBe(204)
    expect(response.headers.getSetCookie()).not.toEqual([])
  })
})

describe('a demo whose Reset throws', () => {
  it('answers 503 on the demo surface, and leaves the rest of the API answering', async () => {
    const clock = { now: new Date('2026-12-06T10:00:00.000Z') }
    const failing: DemoSettings = {
      ...demoMode,
      resetTtlMs: 60 * 60 * 1000,
      now: () => clock.now
    }
    const { app, prisma } = await createDemoInstance(failing)
    // A real User holding a demo address: the Reset's `signUp` cannot create that
    // account, which is the reachable way a Reset throws on a live instance.
    await prisma.user.create({
      data: { id: 'real-lea', email: 'lea@ardoise.test', name: 'Léa' }
    })
    clock.now = new Date('2026-12-06T12:00:00.000Z')

    const ping = await app.request('/ping')
    const failed = await status(app)

    expect(ping.status).toBe(200)
    expect(failed.status).toBe(503)
    expect(await failed.json()).toEqual({
      statusCode: 503,
      code: 'DEMO_RESET_FAILED',
      message: 'La démo ne peut pas être restaurée pour le moment.'
    })
  })

  it('lets the Reset button try again instead of answering it 503', async () => {
    const clock = { now: new Date('2026-12-06T10:00:00.000Z') }
    const failing: DemoSettings = {
      ...demoMode,
      resetTtlMs: 60 * 60 * 1000,
      now: () => clock.now
    }
    const { app, prisma } = await createDemoInstance(failing)
    await prisma.user.create({
      data: { id: 'real-lea', email: 'lea@ardoise.test', name: 'Léa' }
    })
    clock.now = new Date('2026-12-06T12:00:00.000Z')
    await app.request('/ping')

    // The panel's button is the one way out of a broken demo: it must reach the Reset,
    // which fails again on the same cause rather than being refused by the guard.
    const press = await app.request('/demo/reset', { method: 'POST' })

    expect(press.status).toBe(500)
  })

  it('tries once per TTL rather than once per request', async () => {
    const clock = { now: new Date('2026-12-06T10:00:00.000Z') }
    const failing: DemoSettings = {
      ...demoMode,
      resetTtlMs: 60 * 60 * 1000,
      now: () => clock.now
    }
    const { app, prisma } = await createDemoInstance(failing)
    await prisma.user.create({
      data: { id: 'real-lea', email: 'lea@ardoise.test', name: 'Léa' }
    })
    clock.now = new Date('2026-12-06T12:00:00.000Z')
    await app.request('/ping')

    // The demo's own data never came back, and the API does not pay for it again: the
    // failure is remembered, so the next request inside the window is refused at once.
    const second = await status(app)

    expect(second.status).toBe(503)
    expect(await prisma.user.count({ where: { isDemo: true } })).toBe(0)
  })
})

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
