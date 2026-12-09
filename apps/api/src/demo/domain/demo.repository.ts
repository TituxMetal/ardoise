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
 * The demo's own read: the Demo Groups with the Slate their Balances derive from.
 *
 * The accounts are not read here. `listDemo`, `findDemoById` and `isDemoAccount`
 * live on `UserRepository`, because demo-ness is a column of `user` and the switch's
 * allowlist is one more reading of that table — never a directory, and never a read
 * by name or email. A Group's demo-ness is not written here either: it is a fact of
 * its creation, carried by the aggregate and saved with it.
 */
export type DemoRepository = {
  /** Marks a User as a Demo account: the only identities a visitor may become. */
  markAccount: (userId: string) => Promise<void>
  /** Every Demo Group with its Slate: the only data the panel's Balances use. */
  readGroups: () => Promise<DemoGroup[]>
}
