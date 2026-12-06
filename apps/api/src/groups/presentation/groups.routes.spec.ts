import { createClient } from '@libsql/client'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { createPrismaClient, createAuth } from '~/shared/infrastructure'
import { defaultDemoSettings } from '~/shared/domain'
import { createApp } from '~/createApp'
import type { GroupDto } from '../application'

const sessionSql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20260815130000_session_user/migration.sql', import.meta.url)
  ),
  'utf8'
)
const groupSql = readFileSync(
  fileURLToPath(
    new URL(
      '../../../prisma/migrations/20260815190000_groupe_membre/migration.sql',
      import.meta.url
    )
  ),
  'utf8'
)
const groupSecretSql = readFileSync(
  fileURLToPath(
    new URL(
      '../../../prisma/migrations/20260816042947_invitation_secret/migration.sql',
      import.meta.url
    )
  ),
  'utf8'
)
const expenseSql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20260816052720_depense/migration.sql', import.meta.url)
  ),
  'utf8'
)
const serviceSql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20260816061030_service/migration.sql', import.meta.url)
  ),
  'utf8'
)
const paybackSql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20260816070637_reglement/migration.sql', import.meta.url)
  ),
  'utf8'
)

const renameSql = readFileSync(
  fileURLToPath(
    new URL(
      '../../../prisma/migrations/20260816153023_rename_to_glossary/migration.sql',
      import.meta.url
    )
  ),
  'utf8'
)

const expenseColumnSql = readFileSync(
  fileURLToPath(
    new URL(
      '../../../prisma/migrations/20260817000000_expense_columns/migration.sql',
      import.meta.url
    )
  ),
  'utf8'
)

const inviteSecretSql = readFileSync(
  fileURLToPath(
    new URL(
      '../../../prisma/migrations/20260818000000_invite_secret/migration.sql',
      import.meta.url
    )
  ),
  'utf8'
)

const groupIdSql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20260818010000_group_id/migration.sql', import.meta.url)
  ),
  'utf8'
)
const paybackDaySql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20260831042629_payback_day/migration.sql', import.meta.url)
  ),
  'utf8'
)
const demoFlagsSql = readFileSync(
  fileURLToPath(
    new URL('../../../prisma/migrations/20261206171512_demo_flags/migration.sql', import.meta.url)
  ),
  'utf8'
)

const createTestDb = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(
    `${sessionSql}\n${groupSql}\n${groupSecretSql}\n${expenseSql}\n${serviceSql}\n${paybackSql}\n${renameSql}\n${expenseColumnSql}\n${inviteSecretSql}\n${groupIdSql}\n${paybackDaySql}\n${demoFlagsSql}`
  )
  sqlite.close()
  return createPrismaClient(url)
}

const createTestApp = async () => createApp(await createTestDb())

/**
 * A demo instance, with one deliberate seam: the auth it mounts is a normal one.
 * A demo instance closes better-auth's sign-up path, and this spec needs to open
 * both the Demo account and the real User whose Group the Reset must leave alone.
 * The Reset is mounted by the demo settings alone, so the two do not have to agree.
 */
const createDemoTestApp = async () => {
  const prisma = await createTestDb()
  const app = createApp(prisma, createAuth(prisma), { ...defaultDemoSettings, demoMode: true })
  return { app, prisma }
}

const credentials = {
  email: 'lea@example.com',
  password: 'password1234',
  name: 'Léa'
}

const signUp = (app: ReturnType<typeof createApp>, user = credentials) =>
  app.request('/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(user)
  })

const sessionCookie = (response: Response) =>
  response.headers.getSetCookie().find(cookie => cookie.includes('session_token'))

const cookieHeader = (response: Response) => sessionCookie(response)?.split(';')[0] ?? ''

const createGroup = (app: ReturnType<typeof createApp>, cookie: string, name: string) =>
  app.request('/groups', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ name })
  })

describe('groups', () => {
  it('creating a named Group makes the creator the first Member', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)

    const response = await createGroup(app, cookieHeader(opened), 'Potes de Bob')

    expect(response.status).toBe(201)
    const body = (await response.json()) as GroupDto
    expect(body.name).toBe('Potes de Bob')
    expect(body.members).toEqual([{ userId: expect.any(String), name: 'Léa' }])
    expect(body).not.toHaveProperty('admin')
    expect(body.members[0]).not.toHaveProperty('admin')
    expect(body.selfMemberId).toBe(body.members[0]?.userId)
  })

  it('listing Groups returns only memberships of the session', async () => {
    const app = await createTestApp()
    const lea = await signUp(app)
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    await createGroup(app, cookieHeader(lea), 'Potes de Bob')
    await createGroup(app, cookieHeader(bob), 'Collègues')

    const response = await app.request('/groups', {
      headers: { cookie: cookieHeader(lea) }
    })

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toEqual([{ id: expect.any(String), name: 'Potes de Bob' }])
  })

  it('reading a Group shows an empty board and Balances at 0', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const created = await createGroup(app, cookieHeader(opened), 'Potes de Bob')
    const { id, members, invite } = (await created.json()) as GroupDto

    const response = await app.request(`/groups/${id}`, {
      headers: { cookie: cookieHeader(opened) }
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      id,
      name: 'Potes de Bob',
      selfMemberId: members[0]?.userId ?? '',
      members,
      invite,
      expenses: [],
      services: [],
      paybacks: [],
      balances: members.map((member: { userId: string; name: string }) => ({
        ...member,
        amount: 0
      }))
    })
  })

  it('two Groups created by the same User stay distinct', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const cookie = cookieHeader(opened)
    await createGroup(app, cookie, 'Potes de Bob')
    await createGroup(app, cookie, 'Collègues')

    const listed = await app.request('/groups', { headers: { cookie } })

    expect(listed.status).toBe(200)
    expect(await listed.json()).toEqual([
      { id: expect.any(String), name: 'Potes de Bob' },
      { id: expect.any(String), name: 'Collègues' }
    ])
  })

  it('refuses a non-string name with 400 Format invalide and a blank name with the domain rule', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const cookie = cookieHeader(opened)

    const malformed = await app.request('/groups', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 42 })
    })

    expect(malformed.status).toBe(400)
    expect(await malformed.json()).toEqual({
      statusCode: 400,
      code: 'INVALID_DATA',
      message: 'Format invalide'
    })

    const blank = await app.request('/groups', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '   ' })
    })

    expect(blank.status).toBe(400)
    expect(await blank.json()).toEqual({
      statusCode: 400,
      code: 'INVALID_DATA',
      message: 'Nom du Groupe requis'
    })
  })

  it('creating a Group without a session is refused with 401', async () => {
    const app = await createTestApp()

    const response = await app.request('/groups', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Potes de Bob' })
    })

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Session requise'
    })
  })

  it('a User who is not a Member reads a Group as 404', async () => {
    const app = await createTestApp()
    const lea = await signUp(app)
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    const created = await createGroup(app, cookieHeader(lea), 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const response = await app.request(`/groups/${id}`, {
      headers: { cookie: cookieHeader(bob) }
    })

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Groupe introuvable'
    })
  })

  it('a Member reads a stable Invite secret on the Group', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const cookie = cookieHeader(opened)
    const created = await createGroup(app, cookie, 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const first = await app.request(`/groups/${id}`, { headers: { cookie } })
    const second = await app.request(`/groups/${id}`, { headers: { cookie } })

    expect(first.status).toBe(200)
    const firstBody = (await first.json()) as GroupDto
    const secondBody = (await second.json()) as GroupDto
    expect(firstBody.invite.secret).toMatch(/^[0-9a-f-]{36}$/)
    expect(secondBody.invite.secret).toBe(firstBody.invite.secret)
  })

  it('renames a Group for every Member', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const cookie = cookieHeader(opened)
    const created = await createGroup(app, cookie, 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const response = await app.request(`/groups/${id}`, {
      method: 'PATCH',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '  Soirée de Bob  ' })
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ id, name: 'Soirée de Bob' })

    const read = await app.request(`/groups/${id}`, { headers: { cookie } })
    expect(((await read.json()) as GroupDto).name).toBe('Soirée de Bob')
  })

  it('refuses a blank rename with the domain rule and a malformed one with Format invalide', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const cookie = cookieHeader(opened)
    const created = await createGroup(app, cookie, 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const malformed = await app.request(`/groups/${id}`, {
      method: 'PATCH',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 42 })
    })

    expect(malformed.status).toBe(400)
    expect(await malformed.json()).toEqual({
      statusCode: 400,
      code: 'INVALID_DATA',
      message: 'Format invalide'
    })

    const blank = await app.request(`/groups/${id}`, {
      method: 'PATCH',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '   ' })
    })

    expect(blank.status).toBe(400)
    expect(await blank.json()).toEqual({
      statusCode: 400,
      code: 'INVALID_DATA',
      message: 'Nom du Groupe requis'
    })
  })

  it('refuses to rename a Group the User does not sit in with 404', async () => {
    const app = await createTestApp()
    const lea = await signUp(app)
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    const created = await createGroup(app, cookieHeader(lea), 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const response = await app.request(`/groups/${id}`, {
      method: 'PATCH',
      headers: { cookie: cookieHeader(bob), 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Soirée' })
    })

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Groupe introuvable'
    })
  })

  it('refuses to rename without a session with 401', async () => {
    const app = await createTestApp()

    const response = await app.request('/groups/g1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Soirée' })
    })

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Session requise'
    })
  })

  it('leaving a Group with other Members removes only the seat', async () => {
    const app = await createTestApp()
    const lea = await signUp(app)
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    const leaCookie = cookieHeader(lea)
    const bobCookie = cookieHeader(bob)
    const created = await createGroup(app, leaCookie, 'Potes de Bob')
    const { id, invite } = (await created.json()) as GroupDto
    await app.request(`/invites/${invite.secret}`, {
      method: 'POST',
      headers: { cookie: bobCookie }
    })

    const response = await app.request(`/groups/${id}`, {
      method: 'DELETE',
      headers: { cookie: leaCookie }
    })

    expect(response.status).toBe(204)
    const leaList = await app.request('/groups', { headers: { cookie: leaCookie } })
    expect(await leaList.json()).toEqual([])
    const bobList = await app.request('/groups', { headers: { cookie: bobCookie } })
    expect(await bobList.json()).toEqual([{ id, name: 'Potes de Bob' }])
    const read = await app.request(`/groups/${id}`, { headers: { cookie: bobCookie } })
    const body = (await read.json()) as GroupDto
    expect(body.members).toEqual([{ userId: expect.any(String), name: 'Bob' }])
  })

  it('leaving a Group as the last Member deletes it', async () => {
    const app = await createTestApp()
    const opened = await signUp(app)
    const cookie = cookieHeader(opened)
    const created = await createGroup(app, cookie, 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const response = await app.request(`/groups/${id}`, {
      method: 'DELETE',
      headers: { cookie }
    })

    expect(response.status).toBe(204)
    const read = await app.request(`/groups/${id}`, { headers: { cookie } })
    expect(read.status).toBe(404)
    const listed = await app.request('/groups', { headers: { cookie } })
    expect(await listed.json()).toEqual([])
  })

  it('refuses to leave a Group the User does not sit in with 404', async () => {
    const app = await createTestApp()
    const lea = await signUp(app)
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    const created = await createGroup(app, cookieHeader(lea), 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const response = await app.request(`/groups/${id}`, {
      method: 'DELETE',
      headers: { cookie: cookieHeader(bob) }
    })

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Groupe introuvable'
    })
  })

  it('refuses to leave without a session with 401', async () => {
    const app = await createTestApp()

    const response = await app.request('/groups/g1', { method: 'DELETE' })

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Session requise'
    })
  })

  it('makes a Group a Demo account created a Demo Group, which a Reset erases', async () => {
    const { app, prisma } = await createDemoTestApp()
    const lea = await signUp(app)
    await prisma.user.update({
      where: { email: credentials.email },
      data: { isDemo: true }
    })
    const demoGroup = await createGroup(app, cookieHeader(lea), 'Ardoise de la démo')
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    const realGroup = await createGroup(app, cookieHeader(bob), 'Potes de Bob')
    const demoGroupId = ((await demoGroup.json()) as GroupDto).id
    const realGroupId = ((await realGroup.json()) as GroupDto).id

    const reset = await app.request('/demo/reset', { method: 'POST' })

    expect(reset.status).toBe(200)
    expect(await prisma.group.findUnique({ where: { id: demoGroupId } })).toBeNull()
    expect(await prisma.group.findUnique({ where: { id: realGroupId } })).not.toBeNull()
  })

  it('leaves a real User’s Group out of the Demo Group set', async () => {
    const { app, prisma } = await createDemoTestApp()
    const bob = await signUp(app, {
      email: 'bob@example.com',
      password: 'password1234',
      name: 'Bob'
    })
    const created = await createGroup(app, cookieHeader(bob), 'Potes de Bob')
    const { id } = (await created.json()) as GroupDto

    const reset = await app.request('/demo/reset', { method: 'POST' })

    expect(reset.status).toBe(200)
    expect(await prisma.group.findUnique({ where: { id } })).not.toBeNull()
  })
})
