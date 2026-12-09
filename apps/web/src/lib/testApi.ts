import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApiDeps, createApp } from 'api/createApp'
import { defaultDemoSettings } from 'api/shared/domain'
import {
  type Auth,
  type AuthSignIn,
  type AuthSignUp,
  type SessionUser
} from 'api/shared/application'
import { seedDemoData } from 'api/demo/application'
import { createAuth, createPrismaClient } from 'api/shared/infrastructure'
import { createDemoClient, type DemoClient } from '~features/demo'
import { createExpensesClient, type ExpensesClient } from '~features/expenses'
import { createGroupsClient, type GroupsClient } from '~features/groups'
import { createPaybacksClient, type PaybacksClient } from '~features/paybacks'
import { createServicesClient, type ServicesClient } from '~features/services'
import { createUsersClient, type UsersClient } from '~features/users'

export const testUsers = {
  lea: { id: 'lea', name: 'Léa' },
  bob: { id: 'bob', name: 'Bob' },
  camille: { id: 'camille', name: 'Camille' }
} satisfies Record<string, SessionUser>

// The session read and the switch's sign-in are the harness's (`x-test-user`); the
// rest of the auth surface is the real one, so the Reset's closing sign-in and the
// credential routes answer against the same database the app writes.
const stubAuth = (
  users: Record<string, SessionUser>,
  auth: Auth & AuthSignIn & AuthSignUp
): Auth & AuthSignIn & AuthSignUp => ({
  handler: request => auth.handler(request),
  signUp: auth.signUp,
  getSessionUser: async headers => {
    const userId = headers.get('x-test-user')
    return userId ? (users[userId] ?? null) : null
  },
  // The harness has no cookie jar and no credential rows, so this models the
  // relay rather than performing one: the switch's request is observed, and the
  // cookie it would store is what the caller then reads as `x-test-user`.
  signIn: async ({ email }) => [`x-test-user=${email.slice(0, email.indexOf('@'))}; Path=/`]
})

// vitest runs from the repo root; import.meta.url is not a file URL under happy-dom
const migrationsDir = join(process.cwd(), 'apps/api/prisma/migrations')

const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const seedUsers = async (prisma: ReturnType<typeof createPrismaClient>) => {
  for (const user of Object.values(testUsers)) {
    await prisma.user.create({
      data: { id: user.id, name: user.name, email: `${user.id}@example.com` }
    })
  }
}

export type TestApi = {
  app: ReturnType<typeof createApp>
  demo: DemoClient
  groups: (user: SessionUser) => GroupsClient
  expenses: (user: SessionUser) => ExpensesClient
  services: (user: SessionUser) => ServicesClient
  paybacks: (user: SessionUser) => PaybacksClient
  users: (user: SessionUser) => UsersClient
  close: () => Promise<void>
}

export type TestApiOptions = {
  /** Mounts the app with `DEMO_MODE` on and seeds the real demo dataset. */
  demoMode?: boolean
}

export const createTestApi = async (options: TestApiOptions = {}): Promise<TestApi> => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-web-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const prisma = createPrismaClient(url)
  const demoSettings = { ...defaultDemoSettings, demoMode: options.demoMode ?? false }
  const auth = createAuth(prisma, demoSettings)
  if (demoSettings.demoMode) {
    // The demo seed only runs on an empty user table, so it goes first: a demo
    // instance boots seeded, and the harness reproduces that rather than writing
    // the dataset by hand.
    await seedDemoData({
      ...createApiDeps(prisma),
      now: new Date(),
      signUp: auth.signUp
    })
  }
  await seedUsers(prisma)

  const app = createApp(prisma, stubAuth(testUsers, auth), demoSettings)
  const close = async () => {
    await prisma.$disconnect()
    rmSync(dir, { recursive: true, force: true })
  }
  const asUser = (user: SessionUser) => async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    headers.set('x-test-user', user.id)
    return await app.request(input, { ...init, headers })
  }
  return {
    app,
    close,
    demo: createDemoClient({ baseUrl: '', fetch: asUser(testUsers.lea) }),
    groups: user => createGroupsClient({ baseUrl: '', fetch: asUser(user) }),
    expenses: user => createExpensesClient({ baseUrl: '', fetch: asUser(user) }),
    services: user => createServicesClient({ baseUrl: '', fetch: asUser(user) }),
    paybacks: user => createPaybacksClient({ baseUrl: '', fetch: asUser(user) }),
    users: user => createUsersClient({ baseUrl: '', fetch: asUser(user) })
  }
}
