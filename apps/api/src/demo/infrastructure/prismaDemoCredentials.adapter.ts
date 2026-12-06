import type { PrismaClient } from '@prisma/client'
import { hashPassword } from 'better-auth/crypto'
import type { DemoCredentials } from '../domain'

/**
 * better-auth's two credential capacities the Reset needs. The hash is re-derived
 * on every run rather than restored from a stored constant, and it is written to
 * the `credential` provider row better-auth reads at sign-in. Nothing here reads a
 * User by name or email.
 */
export const prismaDemoCredentialsAdapter = (prisma: PrismaClient): DemoCredentials => ({
  async restorePassword(userId, password) {
    const hash = await hashPassword(password)
    const { count } = await prisma.account.updateMany({
      where: { userId, providerId: 'credential' },
      data: { password: hash }
    })
    if (count === 0) {
      // A Demo account with no credential row cannot be signed into, and a silent
      // no-op would leave the demo closed with no error to read.
      throw new Error(`No credential account to restore for the Demo account ${userId}.`)
    }
  },
  async deleteDemoSessions() {
    const { count } = await prisma.session.deleteMany({ where: { user: { isDemo: true } } })
    return count
  }
})
