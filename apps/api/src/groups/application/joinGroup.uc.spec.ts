import { describe, expect, it } from 'vite-plus/test'
import type { GroupDto } from './group.dto'
import {
  groupReconstitute,
  type Group,
  groupNameReconstitute,
  type GroupRepository,
  memberOf
} from '../domain'
import { joinGroup } from './joinGroup.uc'

const potes = () =>
  groupReconstitute(
    'g1',
    groupNameReconstitute('Potes de Bob'),
    [memberOf('u1', 'Léa')],
    'secret',
    false
  )

const slate = (): GroupDto => ({
  id: 'g1',
  name: 'Potes de Bob',
  selfMemberId: 'u1',
  members: [{ userId: 'u1', name: 'Léa' }],
  invite: { secret: 'secret' },
  expenses: [],
  services: [],
  paybacks: [],
  balances: [{ userId: 'u1', name: 'Léa', amount: 0 }]
})

const repository = (saved: Group[], found: Group | null): GroupRepository => ({
  save: async group => {
    saved.push(group)
  },
  findById: async () => found,
  findByUserId: async () => (found ? [found] : []),
  findByInviteSecret: async () => found,
  rename: async () => undefined,
  leave: async () => undefined,
  publishInviteSecret: async () => undefined,
  erase: async () => undefined,
  deleteDemo: async () => 0
})

describe('joinGroup', () => {
  it('adds the User to the Group and returns the slate', async () => {
    const saved: Group[] = []
    const viewCalls: [string, string][] = []
    const joins = joinGroup(repository(saved, potes()), async (userId, groupId) => {
      viewCalls.push([userId, groupId])
      return slate()
    })

    const result = await joins('u2', 'Bob', 'secret')

    expect(saved[0]?.members).toEqual([memberOf('u1', 'Léa'), memberOf('u2', 'Bob')])
    expect(viewCalls).toEqual([['u2', 'g1']])
    expect(result).toEqual(slate())
  })

  it('leaves a single Member when the User already sits in the Group', async () => {
    const saved: Group[] = []
    const joins = joinGroup(repository(saved, potes()), async () => slate())

    const result = await joins('u1', 'Léa', 'secret')

    expect(saved[0]?.members).toEqual([memberOf('u1', 'Léa')])
    expect(result).toEqual(slate())
  })

  it('refuses an unknown Invite secret without saving', async () => {
    const saved: Group[] = []
    const joins = joinGroup(repository(saved, null), async () => slate())

    const join = joins('u2', 'Bob', 'inconnu')

    await expect(join).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Invitation introuvable'
    })
    expect(saved).toEqual([])
  })
})
