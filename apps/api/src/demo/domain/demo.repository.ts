import type { ExpenseForBalance, PaybackForBalance, ServiceForBalance } from '~/shared/domain'

/**
 * A Demo Group with the whole Slate its Balances derive from. Read in one pass
 * so the panel derives once, rather than asking the Slate view per account.
 */
export type DemoGroup = {
  id: string
  name: string
  members: { userId: string; name: string }[]
  expenses: ExpenseForBalance[]
  services: ServiceForBalance[]
  paybacks: PaybackForBalance[]
}

/**
 * The demo's own writes and reads on demo-ness, the flags the feature gates
 * itself with: the switch's allowlist and the Reset's delete set. Nothing here
 * reads a User by name or email — a Demo account is a flag, never a directory.
 */
export type DemoRepository = {
  /** Marks a User as a Demo account: the only identities a visitor may become. */
  markAccount: (userId: string) => Promise<void>
  /** Marks a Group as a Demo Group: every one of them a Reset erases. */
  markGroup: (groupId: string) => Promise<void>
  /** Every Demo Group with its Slate: the only data the panel's Balances use. */
  readGroups: () => Promise<DemoGroup[]>
}
