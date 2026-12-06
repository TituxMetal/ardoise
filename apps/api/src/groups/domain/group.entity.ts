import type { GroupName } from './groupName.vo'
import type { Member } from './member.entity'

export type Group = {
  id: string
  name: GroupName
  members: Member[]
  inviteSecret: string
  /**
   * Whether this is a Demo Group: a Group a Demo account created. A Reset erases
   * every one of them, with its Slate and its seats. Every creation path has to
   * answer the question, which is why `groupCreate` demands it.
   */
  isDemo: boolean
}

export const groupCreate = (name: GroupName, creator: Member, isDemo: boolean): Group => ({
  id: crypto.randomUUID(),
  name,
  members: [creator],
  inviteSecret: crypto.randomUUID(),
  isDemo
})

export const groupReconstitute = (
  id: string,
  name: GroupName,
  members: Member[],
  inviteSecret: string,
  isDemo: boolean
): Group => ({ id, name, members, inviteSecret, isDemo })

export const groupHasMember = (group: Group, userId: string) =>
  group.members.some(member => member.userId === userId)

export const groupAddMember = (group: Group, member: Member) => {
  if (groupHasMember(group, member.userId)) {
    return
  }
  group.members.push(member)
}
