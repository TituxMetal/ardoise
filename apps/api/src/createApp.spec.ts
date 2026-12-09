import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { allMigrationsSql } from '~/test/migrations'
import { defaultDemoSettings, type DemoSettings } from '~/shared/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { createApp } from './createApp'

const createTestHarness = async (demoSettings: DemoSettings = defaultDemoSettings) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
  sqlite.close()
  const prisma = createPrismaClient(url)
  const auth = createAuth(prisma, demoSettings)
  return { prisma, auth, app: createApp(prisma, auth, demoSettings) }
}

const createTestApp = async () => (await createTestHarness()).app

const credentials = {
  email: 'lea@example.com',
  password: 'password1234',
  name: 'Léa'
}

const signUp = (app: ReturnType<typeof createApp>) =>
  app.request('/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials)
  })

const sessionCookie = (response: Response) =>
  response.headers.getSetCookie().find(cookie => cookie.includes('session_token'))

const cookieHeader = (response: Response) => sessionCookie(response)?.split(';')[0] ?? ''

describe('app', () => {
  it('ping responds 200', async () => {
    const app = await createTestApp()
    const response = await app.request('/ping')
    expect(response.status).toBe(200)
  })

  it('sign-up creates a User and sets an httpOnly session cookie', async () => {
    const app = await createTestApp()
    const response = await signUp(app)

    expect(response.status).toBe(200)
    const cookie = sessionCookie(response)
    expect(cookie).toBeDefined()
    expect(cookie).toMatch(/HttpOnly/i)
  })

  it('sign-in with the same credentials sets an httpOnly session cookie', async () => {
    const app = await createTestApp()
    await signUp(app)

    const response = await app.request('/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: credentials.email,
        password: credentials.password
      })
    })

    expect(response.status).toBe(200)
    const cookie = sessionCookie(response)
    expect(cookie).toBeDefined()
    expect(cookie).toMatch(/HttpOnly/i)
  })

  it('sign-out invalidates the session cookie', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)

    const closed = await app.request('/auth/sign-out', {
      method: 'POST',
      headers: { cookie: cookieHeader(opened) }
    })

    expect(closed.status).toBe(200)
    const write = await app.request('/groups', {
      method: 'POST',
      headers: { cookie: cookieHeader(closed) || cookieHeader(opened) }
    })
    expect(write.status).toBe(401)
  })

  it('write without a session is refused with 401', async () => {
    const app = await createTestApp()
    const response = await app.request('/groups', { method: 'POST' })

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Session requise'
    })
  })

  it('write with a session reaches the use-case', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const response = await app.request('/groups', {
      method: 'POST',
      headers: { cookie: cookieHeader(opened), 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Potes de Bob' })
    })
    expect(response.status).toBe(201)
  })
})

const changePassword = (app: ReturnType<typeof createApp>, cookie: string) =>
  app.request('/auth/change-password', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ currentPassword: credentials.password, newPassword: 'password5678' })
  })

const signIn = (app: ReturnType<typeof createApp>) =>
  app.request('/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: credentials.email, password: credentials.password })
  })

describe('the credential surface', () => {
  it('opens sign-up, sign-in and change-password outside demo mode', async () => {
    const { app } = await createTestHarness()
    const opened = await signUp(app)

    const signedIn = await signIn(app)
    const changed = await changePassword(app, cookieHeader(signedIn))

    expect(opened.status).toBe(200)
    expect(signedIn.status).toBe(200)
    expect(changed.status).toBe(200)
  })

  it('closes sign-up and change-password in demo mode while sign-in still answers', async () => {
    const { app, auth } = await createTestHarness({ ...defaultDemoSettings, demoMode: true })
    // The server's own sign-up runs outside the HTTP router, so the demo can still
    // create the account the browser is about to sign in as.
    await auth.signUp({ ...credentials, password: credentials.password })
    const opened = await signIn(app)

    const signUpAttempt = await signUp(app)
    const changeAttempt = await changePassword(app, cookieHeader(opened))

    expect(opened.status).toBe(200)
    expect(signUpAttempt.status).toBe(404)
    expect(changeAttempt.status).toBe(404)
  })
})
