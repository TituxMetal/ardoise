import { describe, expect, it } from 'vite-plus/test'
import type { GroupDto } from './group.dto'
import { type Group, GROUP_NAME_REQUIRED, type GroupRepository, memberOf } from '../domain'
import { createGroup } from './createGroup.uc'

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

const repository = (saved: Group[] = []): GroupRepository => ({
  save: async group => {
    saved.push(group)
  },
  findById: async () => saved[0] ?? null,
  findByUserId: async () => saved,
  findByInviteSecret: async () => saved[0] ?? null,
  rename: async () => undefined,
  leave: async () => undefined,
  publishInviteSecret: async () => undefined,
  erase: async () => undefined,
  deleteDemo: async () => 0
})

const notADemoAccount = async () => false

const viewOf = () => async () => slate()

describe('createGroup', () => {
  it('saves the Group with the creator as first Member and returns the slate', async () => {
    const saved: Group[] = []
    const viewCalls: [string, string][] = []
    const groups = createGroup(
      repository(saved),
      async (userId, groupId) => {
        viewCalls.push([userId, groupId])
        return slate()
      },
      notADemoAccount
    )

    const result = await groups('u1', 'Léa', '  Potes de Bob  ')

    expect(saved).toHaveLength(1)
    expect(saved[0]?.name.value).toBe('Potes de Bob')
    expect(saved[0]?.members).toEqual([memberOf('u1', 'Léa')])
    expect(saved[0]?.isDemo).toBe(false)
    expect(viewCalls).toEqual([['u1', saved[0]!.id]])
    expect(result).toEqual(slate())
  })

  it('saves the Group of a Demo account as a Demo Group, which a Reset erases', async () => {
    const saved: Group[] = []
    const demoAccounts = ['u-demo']
    const groups = createGroup(repository(saved), viewOf(), async userId =>
      demoAccounts.includes(userId)
    )

    await groups('u-demo', 'Léa', 'Potes de Bob')
    await groups('u1', 'Bob', 'Collègues')

    expect(saved.map(group => group.isDemo)).toEqual([true, false])
  })

  it('refuses a blank name without saving or asking whether the creator is a Demo account', async () => {
    const saved: Group[] = []
    const demoReads: string[] = []
    const groups = createGroup(repository(saved), viewOf(), async userId => {
      demoReads.push(userId)
      return false
    })

    const create = groups('u1', 'Léa', '   ')

    await expect(create).rejects.toMatchObject({
      code: 'INVALID_DATA',
      message: GROUP_NAME_REQUIRED
    })
    expect(saved).toEqual([])
    expect(demoReads).toEqual([])
  })
})
