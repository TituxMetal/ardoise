import type { PrismaClient } from '@prisma/client'
import type { DemoRepository } from '../domain'

export const prismaDemoAdapter = (prisma: PrismaClient): DemoRepository => ({
  async markAccount(userId) {
    await prisma.user.update({ where: { id: userId }, data: { isDemo: true } })
  },
  async markGroup(groupId) {
    await prisma.group.update({ where: { id: groupId }, data: { isDemo: true } })
  }
})
