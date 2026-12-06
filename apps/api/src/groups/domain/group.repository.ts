import type { Group } from './group.entity'

export type GroupRepository = {
  /**
   * Creates the Group with the Demo flag it carries, or adds the Members it is
   * missing. Demo-ness is a fact of creation and is never rewritten by a save.
   */
  save: (group: Group) => Promise<void>
  findById: (id: string) => Promise<Group | null>
  findByUserId: (userId: string) => Promise<Group[]>
  findByInviteSecret: (secret: string) => Promise<Group | null>
  /** Renames the Group; the caller checked membership and the domain rule. */
  rename: (id: string, name: string) => Promise<void>
  /** Atomically removes the Member seat, deleting the Group when it empties. */
  leave: (id: string, userId: string) => Promise<void>
  /**
   * Erases every Demo Group and lets the cascade take its Slate and its seats,
   * including the seat of a real User who joined one. A Reset's whole delete set;
   * the caller satisfies Demo-ness by construction, so no id is passed.
   */
  deleteDemo: () => Promise<number>
}
