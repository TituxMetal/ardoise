import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { amountFromCents, dayReconstitute } from '~/shared/domain'
import { expenseCreate, expenseUpdate, labelReconstitute } from '../domain'
import { createPrismaClient } from '~/shared/infrastructure'
import { allMigrationsSql } from '~/shared/test'
import { prismaExpenseAdapter } from './prismaExpense.adapter'

const createTestDb = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-expense-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
  sqlite.close()
  return createPrismaClient(url)
}

const pizza = expenseCreate(
  'g1',
  labelReconstitute('Pizza'),
  dayReconstitute('2026-08-15'),
  amountFromCents(100),
  'u-lea',
  ['u-lea', 'u-bob']
)

describe('prismaExpenseAdapter', () => {
  it('saves an Expense and reads it back', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaExpenseAdapter(prisma)

    await adapter.save(pizza)

    expect(await adapter.findById(pizza.id)).toEqual(pizza)
  })

  it('returns null for an unknown Expense', async () => {
    const prisma = await createTestDb()
    const adapter = prismaExpenseAdapter(prisma)

    const found = await adapter.findById('missing')

    expect(found).toBeNull()
  })

  it('lists the Expenses of a Group by day', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaExpenseAdapter(prisma)
    const later = expenseCreate(
      'g1',
      labelReconstitute('Cinéma'),
      dayReconstitute('2026-08-20'),
      amountFromCents(60),
      'u-bob',
      ['u-bob']
    )

    await adapter.save(later)
    await adapter.save(pizza)

    expect(await adapter.findByGroupId('g1')).toEqual([pizza, later])
  })

  it('lists no Expense for a Group without one', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaExpenseAdapter(prisma)

    const found = await adapter.findByGroupId('g1')

    expect(found).toEqual([])
  })

  it('deletes an Expense', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaExpenseAdapter(prisma)
    await adapter.save(pizza)

    await adapter.delete(pizza.id)

    expect(await adapter.findById(pizza.id)).toBeNull()
  })
  it('updates an Expense and replaces its Participants and Parts', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaExpenseAdapter(prisma)
    await adapter.save(pizza)
    const edited = expenseUpdate(
      pizza.id,
      'g1',
      labelReconstitute('Pizza plus'),
      dayReconstitute('2026-08-16'),
      amountFromCents(200),
      'u-bob',
      ['u-bob']
    )

    await adapter.update(edited)

    expect(await adapter.findById(pizza.id)).toEqual(edited)
  })
})
