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

const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const createDemoInstance = async (demoSettings: DemoSettings) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-demo-sessions-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const prisma = createPrismaClient(url)
  const auth = createAuth(prisma, demoSettings)
  const deps = { ...createApiDeps(prisma, demoSettings), signUp: auth.signUp }
  const app = createApp(prisma, auth, demoSettings)
  return { prisma, auth, app, deps }
}

const demoMode: DemoSettings = { ...defaultDemoSettings, demoMode: true }
const normalMode: DemoSettings = { ...defaultDemoSettings, demoMode: false }

/** The published Lea's id: she is a Member of three of the four seeded Groups. */
const leaId = async (prisma: Awaited<ReturnType<typeof createDemoInstance>>['prisma']) =>
  (await prisma.user.findFirstOrThrow({ where: { email: 'lea@ardoise.test' } })).id

/** A demo instance holding the seeded dataset, a real User, and the ids the specs switch to. */
const createSeededDemoInstance = async () => {
  const instance = await createDemoInstance(demoMode)
  await demoSeedOnBoot({ ...instance.deps, demoMode: true, now: new Date() })
  // A real User exists the way better-auth creates one server-side: the demo
  // instance closes `/auth/sign-up/email` on the browser, never on `auth.api`.
  const real = await instance.auth.signUp({
    email: 'vrai@ardoise.test',
    password: 'password1234',
    name: 'Vraie'
  })
  return { ...instance, leaId: await leaId(instance.prisma), realId: real.id }
}

const postSession = (app: ReturnType<typeof createApp>, body: unknown) =>
  app.request('/demo/sessions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })

/** The `name=value` pairs of every relayed cookie, joined the way a browser sends them. */
const cookieHeader = (response: Response) =>
  response.headers
    .getSetCookie()
    .map(cookie => cookie.split(';')[0])
    .join('; ')

describe('POST /demo/sessions', () => {
  it('hands the browser a cookie the session middleware accepts on a normal route', async () => {
    const { app, leaId } = await createSeededDemoInstance()

    const response = await postSession(app, { userId: leaId })
    const groups = await app.request('/groups', { headers: { cookie: cookieHeader(response) } })

    expect(response.status).toBe(204)
    expect(groups.status).toBe(200)
  })

  it('answers with the relayed cookie and no body', async () => {
    const { app, leaId } = await createSeededDemoInstance()

    const response = await postSession(app, { userId: leaId })

    expect(response.headers.getSetCookie().length).toBeGreaterThan(0)
    expect(await response.text()).toBe('')
  })

  it('relays the cookie attributes the sign-in produced, not just its name and value', async () => {
    const { app, leaId } = await createSeededDemoInstance()

    const response = await postSession(app, { userId: leaId })
    const session = response.headers.getSetCookie().find(cookie => cookie.includes('session_token'))

    expect(session).toContain('Path=/')
    expect(session).toContain('HttpOnly')
    expect(session).toContain('SameSite=Lax')
  })

  it('relays every cookie the sign-in set, not only the session token', async () => {
    const { app, leaId } = await createSeededDemoInstance()

    const response = await postSession(app, { userId: leaId })

    // A bounded sign-in answers two cookies; a relay that collapsed them — or
    // that set the header once — would store the session and lose the bound.
    expect(response.headers.getSetCookie().map(cookie => cookie.split('=')[0])).toEqual([
      'better-auth.session_token',
      'better-auth.dont_remember'
    ])
  })

  it('bounds the session row it creates to a day', async () => {
    const { app, prisma, leaId } = await createSeededDemoInstance()

    await postSession(app, { userId: leaId })

    const row = await prisma.session.findFirst({ orderBy: { createdAt: 'desc' } })

    // The lifetime is a range, never an exact instant: better-auth computes
    // `expiresAt` from a JavaScript `Date`, while SQLite fills `createdAt` from
    // its own `now()` a few milliseconds later, so the gap is one day minus that
    // sliver. The bounds still fail for a session that lives a week or a minute.
    const day = 24 * 60 * 60 * 1000
    const slack = 5 * 1000
    const lifetime = row!.expiresAt.getTime() - row!.createdAt.getTime()

    expect(lifetime).toBeGreaterThan(day - slack)
    expect(lifetime).toBeLessThanOrEqual(day)
  })

  it('does not remember the session, so it dies with the day', async () => {
    const { app, leaId } = await createSeededDemoInstance()

    const response = await postSession(app, { userId: leaId })

    expect(
      response.headers
        .getSetCookie()
        .find(cookie => cookie.includes('session_token'))
        ?.toLowerCase()
    ).not.toContain('max-age')
  })

  it('refuses a real User exactly as an id that does not exist', async () => {
    const { app, realId } = await createSeededDemoInstance()

    const real = await postSession(app, { userId: realId })
    const unknown = await postSession(app, { userId: 'no-such-user' })

    expect(real.status).toBe(404)
    expect(real.status).toBe(unknown.status)
    expect(await real.text()).toBe(await unknown.text())
    expect(real.headers.getSetCookie()).toEqual([])
  })

  it('serves a signed-out visitor, since the panel is the only identity it needs', async () => {
    const { app, leaId } = await createSeededDemoInstance()

    const response = await postSession(app, { userId: leaId })

    expect(response.status).toBe(204)
  })

  it('answers 404 on an instance whose flag is off', async () => {
    const { app, auth } = await createDemoInstance(normalMode)
    const real = await auth.signUp({
      email: 'vrai@ardoise.test',
      password: 'password1234',
      name: 'Vraie'
    })

    const response = await postSession(app, { userId: real.id })

    expect(response.status).toBe(404)
  })
})
