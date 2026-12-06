import { balancesOf } from '~/shared/domain'
import type { DemoGroup } from './demo.repository'

/** A Demo account as the panel names it, before any Balance is derived. */
export type DemoAccount = { id: string; name: string }

/** A Demo account with the Balance its Demo Groups add up to. */
export type DemoAccountBalance = { id: string; name: string; balance: number }

/**
 * The derived Balance of every Demo account. Each Demo Group's Slate is read
 * against the shared `balancesOf` rule — a Balance never crosses a Group — and
 * the per-group results are summed here, so the panel's numbers are the domain's
 * and never a list of amounts typed in.
 */
export const demoBalances = (
  accounts: DemoAccount[],
  groups: DemoGroup[]
): DemoAccountBalance[] => {
  const totals = new Map<string, number>()
  for (const group of groups) {
    for (const balance of balancesOf(
      group.members,
      group.expenses,
      group.services,
      group.paybacks
    )) {
      totals.set(balance.userId, (totals.get(balance.userId) ?? 0) + balance.amount)
    }
  }
  return accounts.map(account => ({
    id: account.id,
    name: account.name,
    balance: totals.get(account.id) ?? 0
  }))
}
