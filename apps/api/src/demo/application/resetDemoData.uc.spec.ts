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
import { seedDemoData, type DemoDatasetDeps } from './seedDemoData.uc'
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
    ...createApiDeps(prisma),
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

const expenseDaysOf = async (
  prisma: Awaited<ReturnType<typeof createTestReset>>['prisma'],
  groupId: string
) =>
  (await prisma.expense.findMany({ where: { groupId }, orderBy: { label: 'asc' } })).map(
    expense => [expense.label, expense.amount, expense.day]
  )

describe('resetDemoData', () => {
  it('restores a renamed Demo account, the published password, and the dataset at the moment it is handed', async () => {
    const { prisma, auth, deps, seedDeps } = await createTestReset()
    await seedDemoData(seedDeps)
    const lea = await userByEmail(prisma, 'lea@ardoise.test')
    expect(await expenseDaysOf(prisma, 'demo-1-coloc')).toEqual([['Courses', 1000, '2026-12-04']])
    await deps.users.rename(lea.id, 'Vandale')
    await prisma.account.updateMany({
      where: { userId: lea.id },
      data: { password: 'salt:deadbeef' }
    })
    await expenseMutation(deps.expenses, deps.view).create(lea.id, 'demo-1-coloc', {
      label: 'Junk',
      day: '2026-12-05',
      amount: 999,
      payerId: lea.id,
      participantIds: [lea.id]
    })

    await resetDemoData(deps)(LATER)

    expect((await userByEmail(prisma, 'lea@ardoise.test')).name).toBe('Léa')
    // The Reset's own moment dates the dataset, not the moment the seed ran.
    expect(await expenseDaysOf(prisma, 'demo-1-coloc')).toEqual([['Courses', 1000, '2026-12-05']])
    const coloc = await prisma.group.findFirstOrThrow({
      where: { id: 'demo-1-coloc' },
      include: { members: true }
    })
    expect(coloc.members.map(member => member.name).sort()).toEqual(['Bob', 'Camille', 'Léa'])
    const bureau = await prisma.group.findFirstOrThrow({ where: { id: 'demo-4-bureau' } })
    expect(bureau.inviteSecret).toBe('ardoise-demo-invite')
    const signIn = await auth.handler(
      new Request('http://localhost/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'lea@ardoise.test', password: 'ardoise-demo' })
      })
    )
    expect(signIn.status).toBe(200)
  })

  it('leaves the four Group ids a shared link points at exactly where they were', async () => {
    const { prisma, deps, seedDeps } = await createTestReset()
    await seedDemoData(seedDeps)

    await resetDemoData(deps)(LATER)

    const groups = await prisma.group.findMany({
      where: { isDemo: true },
      orderBy: { id: 'asc' },
      select: { id: true, name: true }
    })
    expect(groups).toEqual([
      { id: 'demo-1-coloc', name: 'Coloc' },
      { id: 'demo-2-week-end', name: 'Week-end' },
      { id: 'demo-3-anniversaire', name: 'Anniversaire' },
      { id: 'demo-4-bureau', name: 'Bureau' }
    ])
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

  it('puts its own seats back at a fixed id another write recreated', async () => {
    const { prisma, deps, seedDeps } = await createTestReset()
    await seedDemoData(seedDeps)
    const mina = await userByEmail(prisma, 'mina@ardoise.test')
    // A visitor's join that lands between the Reset's delete and its own write: the
    // Group comes back at its fixed id carrying a seat the dataset never gave it.
    const groups = {
      ...deps.groups,
      deleteDemo: async () => {
        const count = await deps.groups.deleteDemo()
        await prisma.group.create({
          data: {
            id: 'demo-4-bureau',
            name: 'Bureau',
            inviteSecret: 'ardoise-demo-invite',
            isDemo: true,
            members: { create: [{ id: 'm-left-over', userId: mina.id, name: 'Mina' }] }
          }
        })
        return count
      }
    }

    await resetDemoData({ ...deps, groups })(LATER)

    const bureau = await prisma.group.findFirstOrThrow({
      where: { id: 'demo-4-bureau' },
      include: { members: true }
    })
    expect(bureau.members.map(member => member.name).sort()).toEqual(['Camille', 'Nino'])
  })

  it('leaves no session behind: the closing sign-in is deleted with the demo sessions', async () => {
    const { prisma, deps, seedDeps } = await createTestReset()
    await seedDemoData(seedDeps)

    await resetDemoData(deps)(LATER)

    expect(await prisma.session.count()).toBe(0)
  })

  it('is the seed on an empty user table', async () => {
    const { prisma, deps } = await createTestReset()

    await resetDemoData(deps)(NOW)

    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } })
    expect(users.map(user => [user.email, user.name, user.isDemo])).toEqual([
      ['bob@ardoise.test', 'Bob', true],
      ['camille@ardoise.test', 'Camille', true],
      ['lea@ardoise.test', 'Léa', true],
      ['mina@ardoise.test', 'Mina', true],
      ['nino@ardoise.test', 'Nino', true]
    ])
    expect(await prisma.group.count({ where: { isDemo: true } })).toBe(4)
    expect(await prisma.expense.count()).toBe(7)
    expect(await prisma.service.count()).toBe(3)
    expect(await prisma.payback.count()).toBe(4)
  })
})
