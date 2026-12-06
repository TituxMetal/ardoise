export type UserRepository = {
  /** Renames a User and propagates the name to every Member seat they sit in. */
  rename: (userId: string, name: string) => Promise<void>
  /** How many Users exist; the demo seed reads it to stay inert beside real data. */
  count: () => Promise<number>
  /** Whether a User holds this email; the demo seed reads it to detect a half-run. */
  hasEmail: (email: string) => Promise<boolean>
  /**
   * The demo's allowlist, and the only way to read several Users at once: a flag,
   * never a directory, and nothing under `/users` exposes it. The email rides along
   * because the Reset matches a Demo account to the identity it restores; it is not
   * a search key and nobody searches by it.
   */
  listDemo: () => Promise<DemoAccountLookup[]>
  /**
   * One Demo account, resolved for the identity switch. A User who is not a Demo
   * account answers `null` exactly as an id that does not exist, so the caller
   * cannot tell the two apart.
   */
  findDemoById: (userId: string) => Promise<DemoAccountLookup | null>
  /**
   * Whether a User is a Demo account, asked by Group creation: a Group a Demo
   * account created is a Demo Group, and a Reset erases every one of them. A
   * boolean, not the lookup above: nothing here reads the identity.
   */
  isDemoAccount: (userId: string) => Promise<boolean>
}

/**
 * A Demo account as the demo's reads need it, named once because two capacities
 * answer it: its id is what the switch is asked for, its name is what the panel
 * shows, and its email is what better-auth signs in with. The email is never a
 * search key, and it never leaves the server.
 */
export type DemoAccountLookup = {
  id: string
  name: string
  email: string
}
