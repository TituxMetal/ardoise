import { balancesOf } from '~/shared/domain'
import type { DemoGroup } from './demo.repository'

/** A Demo account as the panel names it, before any Balance is derived. */
export type DemoAccount = { id: string; name: string }

/**
 * A Demo account as the panel shows it: the Balance its Demo Groups add up to,
 * and the Demo Groups it holds a seat in. The seats travel with the Balance
 * because the panel offers one link per Group, and a link a visitor cannot open
 * is a page that answers "Groupe introuvable".
 */
export type DemoAccountStatus = {
  id: string
  name: string
  balance: number
  groupIds: string[]
}

/**
 * The derived Balance of every Demo account, and the Demo Groups each one can
 * open. Each Demo Group's Slate is read against the shared `balancesOf` rule — a
 * Balance never crosses a Group — and the per-group results are summed here, so
 * the panel's numbers are the domain's and never a list of amounts typed in.
 */
export const demoAccounts = (accounts: DemoAccount[], groups: DemoGroup[]): DemoAccountStatus[] => {
  const totals = new Map<string, number>()
  const seats = new Map<string, string[]>()
  for (const group of groups) {
    for (const member of group.members) {
      seats.set(member.userId, [...(seats.get(member.userId) ?? []), group.id])
    }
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
    balance: totals.get(account.id) ?? 0,
    groupIds: seats.get(account.id) ?? []
  }))
}
