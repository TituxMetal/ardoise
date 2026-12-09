/**
 * A Demo account, the Balance its Demo Groups derive, and the Demo Groups it holds
 * a seat in. The panel links only those: becoming this account from a Group page it
 * cannot open would land on "Groupe introuvable".
 */
export type DemoAccountDto = {
  id: string
  name: string
  balance: number
  groupIds: string[]
}

/** A Demo Group the panel links to; the id is stable across a Reset. */
export type DemoGroupDto = {
  id: string
  name: string
}

/**
 * The panel's whole answer, and the one signal the web reads to know whether
 * this is a demo instance at all. `lastResetAt` is an ISO instant, or `null`
 * while no Reset has run in this process: the Reset slice fills it in without
 * changing any other field.
 */
export type DemoStatusDto = {
  accounts: DemoAccountDto[]
  groups: DemoGroupDto[]
  lastResetAt: string | null
}
