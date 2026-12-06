import { createClient } from '@libsql/client'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { createPrismaClient } from '~/shared/infrastructure'
import { prismaDemoAdapter } from './prismaDemo.adapter'

// Every migration, in order: the adapter writes the columns the running
// database serves, so the schema has to match it whole.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const createTestDb = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-demo-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(migrationsSql)
  sqlite.close()
  return createPrismaClient(url)
}

const seedRows = async (prisma: Awaited<ReturnType<typeof createTestDb>>) => {
  await prisma.user.create({
    data: { id: 'u-lea', name: 'Léa', email: 'lea@ardoise.test' }
  })
  await prisma.user.create({
    data: { id: 'u-camille', name: 'Camille', email: 'camille@example.com' }
  })
  await prisma.group.create({
    data: { id: 'g-demo', name: 'Démo Ardoise', inviteSecret: 'ardoise-demo-invite' }
  })
}

describe('prismaDemoAdapter', () => {
  it('marks the account it is given as a Demo account and leaves the others alone', async () => {
    const prisma = await createTestDb()
    await seedRows(prisma)
    const demo = prismaDemoAdapter(prisma)

    await demo.markAccount('u-lea')

    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } })
    expect(users.map(user => [user.email, user.isDemo])).toEqual([
      ['camille@example.com', false],
      ['lea@ardoise.test', true]
    ])
  })

  it('marks the Group it is given as a Demo Group', async () => {
    const prisma = await createTestDb()
    await seedRows(prisma)
    const demo = prismaDemoAdapter(prisma)

    await demo.markGroup('g-demo')

    const group = await prisma.group.findUniqueOrThrow({ where: { id: 'g-demo' } })
    expect(group.isDemo).toBe(true)
  })

  it('reads every Demo Group with the Slate its Balances derive from', async () => {
    const prisma = await createTestDb()
    await seedRows(prisma)
    const demo = prismaDemoAdapter(prisma)
    await demo.markGroup('g-demo')
    await prisma.member.create({
      data: { id: 'm-demo', userId: 'u-lea', groupId: 'g-demo', name: 'Léa' }
    })
    await prisma.expense.create({
      data: {
        id: 'e-demo',
        groupId: 'g-demo',
        label: 'Courses',
        day: '2026-01-01',
        amount: 1000,
        payerId: 'u-lea',
        parts: { create: [{ userId: 'u-camille', amount: 1000, ordinal: 0 }] }
      }
    })

    const groups = await demo.readGroups()

    expect(groups).toEqual([
      {
        id: 'g-demo',
        name: 'Démo Ardoise',
        members: [{ userId: 'u-lea', name: 'Léa' }],
        expenses: [
          {
            payerId: 'u-lea',
            amount: 1000,
            parts: [{ userId: 'u-camille', amount: { value: 1000 } }]
          }
        ],
        services: [],
        paybacks: []
      }
    ])
  })

  it('reads the Demo Groups in a stable order, so the panel never shuffles them', async () => {
    const prisma = await createTestDb()
    await seedRows(prisma)
    const demo = prismaDemoAdapter(prisma)
    await prisma.group.update({ where: { id: 'g-demo' }, data: { isDemo: true } })
    await prisma.group.create({
      data: { id: 'a-demo', name: 'Coloc', inviteSecret: 'coloc-invite', isDemo: true }
    })

    const groups = await demo.readGroups()

    expect(groups.map(group => group.id)).toEqual(['a-demo', 'g-demo'])
  })

  it('reads no Group that is not a Demo Group', async () => {
    const prisma = await createTestDb()
    await seedRows(prisma)
    const demo = prismaDemoAdapter(prisma)

    expect(await demo.readGroups()).toEqual([])
  })

  it('marks nothing until it is asked, so a real account is never a Demo account', async () => {
    const prisma = await createTestDb()
    await seedRows(prisma)
    prismaDemoAdapter(prisma)

    expect(await prisma.user.count({ where: { isDemo: true } })).toBe(0)
    expect(await prisma.group.count({ where: { isDemo: true } })).toBe(0)
  })
})
