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
 * The demo's own reads and writes on demo-ness, the flags the feature gates
 * itself with: the switch's allowlist and the Reset's read set. Nothing here reads
 * a User by name or email — a Demo account is a flag, never a directory. A Group's
 * demo-ness is not written here: it is a fact of its creation, carried by the
 * aggregate and saved with it.
 */
export type DemoRepository = {
  /** Marks a User as a Demo account: the only identities a visitor may become. */
  markAccount: (userId: string) => Promise<void>
  /** Every Demo Group with its Slate: the only data the panel's Balances use. */
  readGroups: () => Promise<DemoGroup[]>
}
