import type { PrismaClient } from '@prisma/client'
import type { UserRepository } from '../domain'

export const prismaUserAdapter = (prisma: PrismaClient): UserRepository => ({
  async rename(userId, name) {
    await prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: userId }, data: { name } })
      await tx.member.updateMany({ where: { userId }, data: { name } })
    })
  },
  async count() {
    return prisma.user.count()
  },
  async hasEmail(email) {
    return (await prisma.user.count({ where: { email } })) > 0
  },
  async listDemo() {
    const rows = await prisma.user.findMany({
      where: { isDemo: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' }
    })
    return rows.map(row => ({ id: row.id, name: row.name, email: row.email }))
  },
  async findDemoById(userId) {
    // The `isDemo` filter is the gate, not a hint: a real User's id finds no row.
    return prisma.user.findFirst({
      where: { id: userId, isDemo: true },
      select: { id: true, name: true, email: true }
    })
  },
  async isDemoAccount(userId) {
    return (await prisma.user.count({ where: { id: userId, isDemo: true } })) > 0
  }
})
