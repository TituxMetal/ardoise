/** A Demo account and the Balance its Demo Groups derive, as the panel shows it. */
export type DemoAccountDto = {
  id: string
  name: string
  balance: number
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
