import type { UserRepository } from '~/users/domain'
import { demoBalances } from '../domain'
import type { DemoRepository } from '../domain'
import type { DemoStatusDto } from './demoStatus.dto'

export type DemoStatusDeps = {
  users: UserRepository
  demo: DemoRepository
}

/**
 * The panel's answer: every Demo account with the Balance its Demo Groups derive,
 * the demo Groups it links to, and the instant of the last Reset. The instant
 * arrives as an argument — the process holds it in memory beside the Reset's
 * mutex — so this use case has no clock of its own and no state to reset between
 * tests.
 */
export const demoStatus =
  (deps: DemoStatusDeps) =>
  async (lastResetAt: Date | null): Promise<DemoStatusDto> => {
    const [accounts, groups] = await Promise.all([deps.users.listDemo(), deps.demo.readGroups()])
    return {
      accounts: demoBalances(accounts, groups),
      groups: groups.map(group => ({ id: group.id, name: group.name })),
      lastResetAt: lastResetAt === null ? null : lastResetAt.toISOString()
    }
  }
