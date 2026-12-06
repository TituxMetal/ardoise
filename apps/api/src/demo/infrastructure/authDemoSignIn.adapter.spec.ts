import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { defaultDemoSettings } from '../domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { authDemoSignIn } from './authDemoSignIn.adapter'

// Every migration, in order: the sign-in reads better-auth's own tables.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const createTestAuth = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-signin-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const prisma = createPrismaClient(url)
  const auth = createAuth(prisma, { ...defaultDemoSettings, demoMode: true })
  await auth.signUp({ email: 'lea@ardoise.test', password: 'ardoise-demo', name: 'Léa' })
  return { prisma, auth }
}

describe('authDemoSignIn', () => {
  it('signs in through the real auth surface with the published password', async () => {
    const { prisma, auth } = await createTestAuth()
    const signIn = authDemoSignIn(auth)
    const before = await prisma.session.count()

    await expect(signIn('lea@ardoise.test', 'ardoise-demo')).resolves.toBeUndefined()

    expect(await prisma.session.count()).toBe(before + 1)
  })

  it('fails loudly when the auth surface refuses the password', async () => {
    const { auth } = await createTestAuth()
    const signIn = authDemoSignIn(auth)

    await expect(signIn('lea@ardoise.test', 'moved-by-a-visitor')).rejects.toThrow(
      'The Reset could not sign a Demo account back in'
    )
  })
})
