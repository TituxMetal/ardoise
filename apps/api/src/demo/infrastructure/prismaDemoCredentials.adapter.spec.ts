import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyPassword } from 'better-auth/crypto'
import { describe, expect, it } from 'vite-plus/test'
import { createPrismaClient } from '~/shared/infrastructure'
import { prismaDemoCredentialsAdapter } from './prismaDemoCredentials.adapter'

// Every migration, in order: the credential rows belong to better-auth's tables,
// so the harness serves the schema the running database has rather than a subset.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const createTestDb = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-credentials-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()
  return createPrismaClient(url)
}

const seedAccount = async (
  prisma: Awaited<ReturnType<typeof createTestDb>>,
  user: { id: string; isDemo?: boolean }
) => {
  await prisma.user.create({
    data: {
      id: user.id,
      name: user.id,
      email: `${user.id}@ardoise.test`,
      isDemo: user.isDemo ?? false
    }
  })
  await prisma.account.create({
    data: {
      id: `account-${user.id}`,
      accountId: user.id,
      providerId: 'credential',
      userId: user.id,
      password: 'salt:not-a-real-hash'
    }
  })
}

const seedSession = async (
  prisma: Awaited<ReturnType<typeof createTestDb>>,
  id: string,
  userId: string
) => {
  await prisma.session.create({
    data: {
      id,
      token: `token-${id}`,
      userId,
      expiresAt: new Date('2027-01-01T00:00:00.000Z')
    }
  })
}

describe('prismaDemoCredentialsAdapter', () => {
  it("rewrites a Demo account's password hash into the format better-auth verifies", async () => {
    const prisma = await createTestDb()
    await seedAccount(prisma, { id: 'lea', isDemo: true })
    const adapter = prismaDemoCredentialsAdapter(prisma)

    await adapter.restorePassword('lea', 'ardoise-demo')

    const account = await prisma.account.findFirstOrThrow({ where: { userId: 'lea' } })
    expect(await verifyPassword({ hash: account.password ?? '', password: 'ardoise-demo' })).toBe(
      true
    )
    expect(await verifyPassword({ hash: account.password ?? '', password: 'wrong' })).toBe(false)
  })

  it('fails loudly when the account holds no credential row to rewrite', async () => {
    const prisma = await createTestDb()
    const adapter = prismaDemoCredentialsAdapter(prisma)

    await expect(adapter.restorePassword('missing', 'ardoise-demo')).rejects.toThrow()
  })

  it("deletes the sessions of Demo accounts and leaves a real User's session alone", async () => {
    const prisma = await createTestDb()
    await seedAccount(prisma, { id: 'lea', isDemo: true })
    await seedAccount(prisma, { id: 'camille' })
    await seedSession(prisma, 's-demo', 'lea')
    await seedSession(prisma, 's-real', 'camille')
    const adapter = prismaDemoCredentialsAdapter(prisma)

    await adapter.deleteDemoSessions()

    expect(await prisma.session.findMany({ select: { id: true } })).toEqual([{ id: 's-real' }])
  })
})
