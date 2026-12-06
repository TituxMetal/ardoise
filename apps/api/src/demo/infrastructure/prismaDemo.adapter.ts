import type { PrismaClient } from '@prisma/client'
import { amountReconstitute } from '~/shared/domain'
import type { DemoRepository } from '../domain'

const include = {
  members: true,
  expenses: { include: { parts: true } },
  services: { include: { parts: true } },
  paybacks: true
} as const

export const prismaDemoAdapter = (prisma: PrismaClient): DemoRepository => ({
  async markAccount(userId) {
    await prisma.user.update({ where: { id: userId }, data: { isDemo: true } })
  },
  async markGroup(groupId) {
    await prisma.group.update({ where: { id: groupId }, data: { isDemo: true } })
  },
  // One read of the demo flag, its Groups and every Slate they hold: the panel
  // derives its Balances from this answer alone, never from a per-account Slate.
  async readGroups() {
    const rows = await prisma.group.findMany({
      where: { isDemo: true },
      include,
      orderBy: { id: 'asc' }
    })
    return rows.map(row => ({
      id: row.id,
      name: row.name,
      members: row.members.map(member => ({ userId: member.userId, name: member.name })),
      expenses: row.expenses.map(expense => ({
        payerId: expense.payerId,
        amount: expense.amount,
        parts: expense.parts.map(part => ({
          userId: part.userId,
          amount: amountReconstitute(part.amount)
        }))
      })),
      services: row.services.map(service => ({
        providerId: service.providerId,
        amount: service.amount,
        parts: service.parts.map(part => ({
          userId: part.userId,
          amount: amountReconstitute(part.amount)
        }))
      })),
      paybacks: row.paybacks.map(payback => ({
        debtorId: payback.debtorId,
        creditorId: payback.creditorId,
        amount: payback.amount
      }))
    }))
  }
})
