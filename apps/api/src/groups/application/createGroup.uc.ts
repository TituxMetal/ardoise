import type { SlateView } from './getSlate.uc'
import { groupCreate, groupNameFrom, type GroupRepository, memberOf } from '../domain'

/**
 * A Group a Demo account created is a Demo Group, and a Reset erases every one of
 * them — with its Slate and the seats real Users took in it. The rule sits here,
 * where the Group is made, rather than in the route: the flag is on the aggregate
 * before its first save, so no window exists in which a Demo account's Group is a
 * Group no Reset can see.
 */
export const createGroup =
  (groups: GroupRepository, view: SlateView, isDemoAccount: (userId: string) => Promise<boolean>) =>
  async (userId: string, userName: string, name: string) => {
    const group = groupCreate(
      groupNameFrom(name),
      memberOf(userId, userName),
      await isDemoAccount(userId)
    )
    await groups.save(group)
    return view(userId, group.id)
  }
