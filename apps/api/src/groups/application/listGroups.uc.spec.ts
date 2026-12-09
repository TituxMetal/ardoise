import { describe, expect, it } from 'vite-plus/test'
import {
  type Group,
  groupReconstitute,
  groupNameReconstitute,
  memberOf,
  type GroupRepository
} from '../domain'
import { listGroups } from './listGroups.uc'

const potes = groupReconstitute(
  'g1',
  groupNameReconstitute('Potes de Bob'),
  [memberOf('u-lea', 'Léa')],
  'secret',
  false
)
const coworkers = groupReconstitute(
  'g2',
  groupNameReconstitute('Collègues'),
  [memberOf('u-lea', 'Léa')],
  'secret',
  false
)

const repository = (groups: Group[]): GroupRepository => ({
  save: async () => undefined,
  findById: async () => groups[0] ?? null,
  findByUserId: async () => groups,
  findByInviteSecret: async () => groups[0] ?? null,
  rename: async () => undefined,
  leave: async () => undefined,
  publishInviteSecret: async () => undefined,
  erase: async () => undefined,
  deleteDemo: async () => 0
})

describe('listGroups', () => {
  it('lists the Groups of a User with their names', async () => {
    const groups = listGroups(repository([potes, coworkers]))

    const listed = await groups('u-lea')

    expect(listed).toEqual([
      { id: 'g1', name: 'Potes de Bob' },
      { id: 'g2', name: 'Collègues' }
    ])
  })

  it('returns no Group for a User who sits in none', async () => {
    const groups = listGroups(repository([]))

    const listed = await groups('u-lea')

    expect(listed).toEqual([])
  })
})
