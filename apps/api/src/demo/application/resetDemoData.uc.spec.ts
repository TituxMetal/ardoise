import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps } from '~/createApp'
import { defaultDemoSettings } from '~/demo/domain'
import { authDemoSignIn, prismaDemoCredentialsAdapter } from '~/demo/infrastructure'
import { expenseMutation } from '~/expenses/application'
import { seedDemoData, type DemoDatasetDeps } from '~/shared/application'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { resetDemoData, type ResetDemoDeps } from './resetDemoData.uc'

// Every migration, in order: the Reset drives the adapters and better-auth's own
// tables, so the schema has to match the running database whole.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const NOW = new Date('2026-12-06T10:00:00.000Z')
const LATER = new Date('2026-12-07T10:00:00.000Z')

const createTestReset = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-reset-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()

  const prisma = createPrismaClient(url)
  const demoSettings = { ...defaultDemoSettings, demoMode: true }
  const auth = createAuth(prisma, demoSettings)
  const deps: ResetDemoDeps = {
    ...createApiDeps(prisma, demoSettings),
    signUp: auth.signUp,
    credentials: prismaDemoCredentialsAdapter(prisma),
    signIn: authDemoSignIn(auth)
  }
  const seedDeps: DemoDatasetDeps = { ...deps, now: NOW }
  return { prisma, auth, deps, seedDeps }
}

const userByEmail = async (
  prisma: Awaited<ReturnType<typeof createTestReset>>['prisma'],
  email: string
) => await prisma.user.findFirstOrThrow({ where: { email } })

const balancesOfDemoGroup = async (
  prisma: Awaited<ReturnType<typeof createTestReset>>['prisma']
) => {
  const group = await prisma.group.findFirstOrThrow({
    where: { isDemo: true },
    include: { members: true, expenses: true }
  })
  return { group, members: group.members.map(member => member.name).sort() }
}

describe('resetDemoData', () => {
  it('restores a renamed Demo account and the published password, and replays the dataset', async () => {
    const { prisma, auth, deps, seedDeps } = await createTestReset()
    const seeded = await seedDemoData(seedDeps)
    if (!seeded.seeded) {
      throw new Error('expected the seed to run')
    }
    const leaId = seeded.slate.members.find(member => member.name === 'Léa')?.userId ?? ''
    await deps.users.rename(leaId, 'Vandale')
    await prisma.account.updateMany({
      where: { userId: leaId },
      data: { password: 'salt:deadbeef' }
    })
    await expenseMutation(deps.expenses, deps.view).create(leaId, seeded.slate.id, {
      label: 'Junk',
      day: '2026-01-02',
      amount: 999,
      payerId: leaId,
      participantIds: [leaId]
    })

    await resetDemoData(deps)(LATER)

    expect((await userByEmail(prisma, 'lea@ardoise.test')).name).toBe('Léa')
    const { group, members } = await balancesOfDemoGroup(prisma)
    expect(members).toEqual(['Bob', 'Léa'])
    expect(group.inviteSecret).toBe('ardoise-demo-invite')
    expect(
      (
        await prisma.expense.findMany({ where: { groupId: group.id }, orderBy: { label: 'asc' } })
      ).map(expense => [expense.label, expense.amount])
    ).toEqual([
      ['Courses', 3000],
      ['Essence', 2000]
    ])
    const signIn = await auth.handler(
      new Request('http://localhost/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'lea@ardoise.test', password: 'ardoise-demo' })
      })
    )
    expect(signIn.status).toBe(200)
  })

  it("leaves a real User's Group, name and session alone and closes the Demo accounts' sessions", async () => {
    const { prisma, deps, seedDeps } = await createTestReset()
    await seedDemoData(seedDeps)
    const lea = await userByEmail(prisma, 'lea@ardoise.test')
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
            { id: 'm-real-2', userId: lea.id, name: 'Léa' }
          ]
        }
      }
    })
    const session = (id: string, userId: string) => ({
      id,
      token: `token-${id}`,
      userId,
      expiresAt: new Date('2027-01-01T00:00:00.000Z')
    })
    await prisma.session.create({ data: session('s-demo', lea.id) })
    await prisma.session.create({ data: session('s-real', 'camille') })

    await resetDemoData(deps)(LATER)

    expect((await userByEmail(prisma, 'camille@example.com')).name).toBe('Camille')
    expect(await prisma.group.findFirst({ where: { id: 'g-real' } })).not.toBeNull()
    expect(await prisma.member.count({ where: { groupId: 'g-real' } })).toBe(2)
    expect(await prisma.session.findMany({ select: { id: true } })).toContainEqual({
      id: 's-real'
    })
    expect(await prisma.session.findMany({ select: { id: true } })).not.toContainEqual({
      id: 's-demo'
    })
  })

  it('is the seed on an empty user table', async () => {
    const { prisma, deps } = await createTestReset()

    await resetDemoData(deps)(NOW)

    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } })
    expect(users.map(user => [user.email, user.name, user.isDemo])).toEqual([
      ['bob@ardoise.test', 'Bob', true],
      ['lea@ardoise.test', 'Léa', true]
    ])
    expect(await prisma.group.count({ where: { isDemo: true } })).toBe(1)
    expect(await prisma.expense.count()).toBe(2)
  })
})
