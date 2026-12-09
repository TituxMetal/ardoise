import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { allMigrationsSql } from '~/test/migrations'
import { amountFromCents, dayFrom } from '~/shared/domain'
import { createPrismaClient } from '~/shared/infrastructure'
import { expenseCreate, labelFrom } from '~/expenses/domain'
import { prismaExpenseAdapter } from '~/expenses/infrastructure'
import { groupAddMember, groupCreate, groupNameFrom, memberOf } from '../domain'
import { prismaGroupAdapter } from '../infrastructure'
import { paybackCreate } from '~/paybacks/domain'
import { prismaPaybackAdapter } from '~/paybacks/infrastructure'
import { serviceCreate } from '~/services/domain'
import { prismaServiceAdapter } from '~/services/infrastructure'
import { getSlate } from './getSlate.uc'

const createTestSlate = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
  sqlite.close()
  const prisma = createPrismaClient(url)
  for (const user of [
    { id: 'u1', name: 'Léa', email: 'lea@example.com' },
    { id: 'u2', name: 'Bob', email: 'bob@example.com' },
    { id: 'u3', name: 'Camille', email: 'camille@example.com' }
  ]) {
    await prisma.user.create({ data: { ...user, updatedAt: new Date() } })
  }
  const groups = prismaGroupAdapter(prisma)
  const expenses = prismaExpenseAdapter(prisma)
  const services = prismaServiceAdapter(prisma)
  const paybacks = prismaPaybackAdapter(prisma)
  const group = groupCreate(groupNameFrom('Potes de Bob'), memberOf('u1', 'Léa'), false)
  groupAddMember(group, memberOf('u2', 'Bob'))
  groupAddMember(group, memberOf('u3', 'Camille'))
  await groups.save(group)
  await expenses.save(
    expenseCreate(group.id, labelFrom('Pizza'), dayFrom('2026-08-15'), amountFromCents(100), 'u1', [
      'u1',
      'u2',
      'u3'
    ])
  )
  await services.save(
    serviceCreate(group.id, labelFrom('Ordi'), dayFrom('2026-08-16'), amountFromCents(50), 'u2', [
      'u1',
      'u2',
      'u3'
    ])
  )
  await paybacks.save(
    paybackCreate(group.id, 'u3', 'u1', dayFrom('2026-08-31'), amountFromCents(10), -39, 40)
  )
  return { view: getSlate(groups, expenses, services, paybacks), group }
}

describe('getSlate', () => {
  it('refuses a User who is not a Member with Groupe introuvable', async () => {
    const { view, group } = await createTestSlate()

    const read = view('u4', group.id)

    await expect(read).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Groupe introuvable'
    })
  })

  it('refuses an unknown Group with Groupe introuvable', async () => {
    const { view } = await createTestSlate()

    const read = view('u1', crypto.randomUUID())

    await expect(read).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Groupe introuvable'
    })
  })

  it('returns the Group DTO with its entries and derived Balances', async () => {
    const { view, group } = await createTestSlate()

    const slate = await view('u1', group.id)

    expect(slate).toEqual({
      id: group.id,
      name: 'Potes de Bob',
      selfMemberId: 'u1',
      members: [
        { userId: 'u1', name: 'Léa' },
        { userId: 'u2', name: 'Bob' },
        { userId: 'u3', name: 'Camille' }
      ],
      invite: { secret: group.inviteSecret },
      expenses: [
        {
          id: expect.any(String),
          label: 'Pizza',
          day: '2026-08-15',
          amount: 100,
          payerId: 'u1',
          participantIds: ['u1', 'u2', 'u3'],
          parts: [
            { userId: 'u1', amount: 34 },
            { userId: 'u2', amount: 33 },
            { userId: 'u3', amount: 33 }
          ]
        }
      ],
      services: [
        {
          id: expect.any(String),
          label: 'Ordi',
          day: '2026-08-16',
          amount: 50,
          providerId: 'u2',
          participantIds: ['u1', 'u2', 'u3'],
          parts: [
            { userId: 'u1', amount: 16 },
            { userId: 'u2', amount: 18 },
            { userId: 'u3', amount: 16 }
          ]
        }
      ],
      paybacks: [
        {
          id: expect.any(String),
          debtorId: 'u3',
          creditorId: 'u1',
          day: '2026-08-31',
          amount: 10
        }
      ],
      balances: [
        { userId: 'u1', name: 'Léa', amount: 40 },
        { userId: 'u2', name: 'Bob', amount: -1 },
        { userId: 'u3', name: 'Camille', amount: -39 }
      ]
    })
  })
})
