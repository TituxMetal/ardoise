/**
 * The demo's own writes on demo-ness, the two flags the feature gates itself
 * with: the switch's allowlist and the Reset's delete set. Nothing here reads a
 * User by name or email — a Demo account is a flag, never a directory.
 */
export type DemoRepository = {
  /** Marks a User as a Demo account: the only identities a visitor may become. */
  markAccount: (userId: string) => Promise<void>
  /** Marks a Group as a Demo Group: every one of them a Reset erases. */
  markGroup: (groupId: string) => Promise<void>
}
