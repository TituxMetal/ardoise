import type { UserRepository } from '~/users/domain'
import { demoAccounts, type DemoRepository } from '../domain'
import type { DemoStatusDto } from './demoStatus.dto'

export type DemoStatusDeps = {
  users: UserRepository
  demo: DemoRepository
}

/**
 * The panel's answer: every Demo account with the Balance its Demo Groups derive
 * and the Groups it can open, every demo Group the dataset holds, and the instant
 * of the last Reset. The instant
 * arrives as an argument — the process holds it in memory beside the Reset's
 * mutex — so this use case has no clock of its own and no state to reset between
 * tests.
 */
export const demoStatus =
  (deps: DemoStatusDeps) =>
  async (lastResetAt: Date | null): Promise<DemoStatusDto> => {
    const [accounts, groups] = await Promise.all([deps.users.listDemo(), deps.demo.readGroups()])
    return {
      accounts: demoAccounts(accounts, groups),
      groups: groups.map(group => ({ id: group.id, name: group.name })),
      lastResetAt: lastResetAt === null ? null : lastResetAt.toISOString()
    }
  }
