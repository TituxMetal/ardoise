import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps, createApp } from '~/createApp'
import { demoSeedOnBoot } from '~/demo/application'
import { defaultDemoSettings, type DemoSettings } from '~/demo/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'

// Every migration, in order: the Reset drives the adapters the running database
// serves, so the schema has to match it whole rather than a subset.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const NOW = new Date('2026-12-06T10:00:00.000Z')
const HOUR = 60 * 60 * 1000

const createDemoInstance = async (overrides: Partial<DemoSettings> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-reset-routes-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const clock = { now: NOW }
  const prisma = createPrismaClient(url)
  const demoSettings: DemoSettings = {
    ...defaultDemoSettings,
    demoMode: true,
    now: () => clock.now,
    resetMinIntervalMs: 5 * 60 * 1000,
    ...overrides
  }
  const auth = createAuth(prisma, demoSettings)
  await demoSeedOnBoot({
    ...createApiDeps(prisma, demoSettings),
    signUp: auth.signUp,
    demoMode: demoSettings.demoMode,
    now: NOW
  })
  const app = createApp(prisma, auth, demoSettings)
  const advance = (ms: number) => {
    clock.now = new Date(clock.now.getTime() + ms)
  }
  const demoAccountId = async (email: string) =>
    (await prisma.user.findFirstOrThrow({ where: { email } })).id
  return { prisma, app, advance, demoAccountId }
}

type ResetBody = {
  accounts: { id: string; name: string; balance: number }[]
  groups: { id: string; name: string }[]
  lastResetAt: string | null
}

const reset = (app: ReturnType<typeof createApp>) => app.request('/demo/reset', { method: 'POST' })

describe('POST /demo/reset', () => {
  it('answers 404 on an instance whose flag is off', async () => {
    const { app } = await createDemoInstance({ demoMode: false })

    const response = await reset(app)

    expect(response.status).toBe(404)
  })

  it('restores the demo dataset and answers the freshly computed status', async () => {
    const { app, prisma, demoAccountId } = await createDemoInstance()
    const leaId = await demoAccountId('lea@ardoise.test')
    await prisma.user.update({ where: { id: leaId }, data: { name: 'Vandale' } })

    const response = await reset(app)
    const body = (await response.json()) as ResetBody

    expect(response.status).toBe(200)
    expect(body.accounts.map(account => [account.name, account.balance])).toEqual([
      ['Bob', -33],
      ['Camille', -333],
      ['Léa', 766],
      ['Mina', 0],
      ['Nino', -400]
    ])
    expect(body.groups).toEqual([
      { id: 'demo-1-coloc', name: 'Coloc' },
      { id: 'demo-2-week-end', name: 'Week-end' },
      { id: 'demo-3-anniversaire', name: 'Anniversaire' },
      { id: 'demo-4-bureau', name: 'Bureau' }
    ])
    expect(body.lastResetAt).toBe(NOW.toISOString())
  })

  it('refuses a second press before its interval and carries the instant of the last Reset', async () => {
    const { app } = await createDemoInstance()
    await reset(app)

    const response = await reset(app)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({
      statusCode: 409,
      code: 'DEMO_RESET_TOO_EARLY',
      message: 'La démo vient d’être réinitialisée.',
      lastResetAt: NOW.toISOString(),
      retryAt: new Date(NOW.getTime() + 5 * 60 * 1000).toISOString()
    })
  })

  it('answers a press that arrives after the TTL, instead of the interval it just reset', async () => {
    const { app, advance } = await createDemoInstance()
    await app.request('/demo/status')
    advance(24 * HOUR)

    // The middleware resets this stale demo before the route runs; the button must
    // then answer the press rather than refuse it for the interval that Reset began.
    const response = await reset(app)
    const body = (await response.json()) as ResetBody

    expect(response.status).toBe(200)
    expect(body.lastResetAt).toBe(new Date(NOW.getTime() + 24 * HOUR).toISOString())
  })

  it("leaves a real User's own Group, name and session untouched", async () => {
    const { app, prisma, demoAccountId } = await createDemoInstance()
    const leaId = await demoAccountId('lea@ardoise.test')
    await prisma.user.create({
      data: { id: 'camille', name: 'Camille', email: 'camille@example.com' }
    })
    await prisma.group.create({
      data: {
        id: 'g-real',
        name: 'Vrai Groupe',
        inviteSecret: 'real-invite',
        members: {
          create: [
            { id: 'm-real-1', userId: 'camille', name: 'Camille' },
            { id: 'm-real-2', userId: leaId, name: 'Léa' }
          ]
        }
      }
    })
    await prisma.session.create({
      data: {
        id: 's-real',
        token: 'token-real',
        userId: 'camille',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      }
    })

    await reset(app)

    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'camille' } })).name).toBe('Camille')
    expect(await prisma.member.count({ where: { groupId: 'g-real' } })).toBe(2)
    expect(await prisma.session.count({ where: { id: 's-real' } })).toBe(1)
  })

  it('restores the published password, so a visitor can sign in again afterwards', async () => {
    const { app } = await createDemoInstance()

    await reset(app)
    const signIn = await app.request('/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'lea@ardoise.test', password: 'ardoise-demo' })
    })

    expect(signIn.status).toBe(200)
  })

  it('resets the demo on a request that arrives after the TTL, before answering it', async () => {
    const { app, prisma, advance } = await createDemoInstance()
    await app.request('/demo/status')
    await prisma.group.deleteMany({ where: { isDemo: true } })
    advance(24 * HOUR)

    const response = await app.request('/demo/status')
    const body = (await response.json()) as ResetBody

    expect(body.groups).toHaveLength(4)
    expect(body.lastResetAt).toBe(new Date(NOW.getTime() + 24 * HOUR).toISOString())
  })
})
