import { describe, expect, it } from 'vite-plus/test'
import type { DemoRepository } from '../domain'
import { demoStatus } from './demoStatus.uc'

const demo = (groups: Awaited<ReturnType<DemoRepository['readGroups']>>): DemoRepository => ({
  markAccount: async () => {},
  readGroups: async () => groups
})

const users = {
  rename: async () => {},
  count: async () => 2,
  hasEmail: async () => false,
  listDemo: async () => [
    { id: 'u-lea', name: 'Léa', email: 'lea@ardoise.test' },
    { id: 'u-camille', name: 'Camille', email: 'camille@example.com' }
  ],
  findDemoById: async () => null,
  isDemoAccount: async () => false
}

const oneGroup = [
  {
    id: 'g-demo',
    name: 'Démo Ardoise',
    members: [{ userId: 'u-lea', name: 'Léa' }],
    expenses: [
      {
        payerId: 'u-lea',
        amount: 600,
        parts: [{ userId: 'u-lea', amount: { value: 200 } }]
      }
    ],
    services: [],
    paybacks: []
  }
]

describe('demoStatus', () => {
  it('answers the Demo accounts with their derived Balances and the Groups they can open', async () => {
    const status = demoStatus({ users, demo: demo(oneGroup) })

    expect(await status(null)).toEqual({
      accounts: [
        { id: 'u-lea', name: 'Léa', balance: 400, groupIds: ['g-demo'] },
        { id: 'u-camille', name: 'Camille', balance: 0, groupIds: [] }
      ],
      groups: [{ id: 'g-demo', name: 'Démo Ardoise' }],
      lastResetAt: null
    })
  })

  it('answers the last Reset as an ISO instant when the process holds one', async () => {
    const status = demoStatus({ users, demo: demo(oneGroup) })

    const body = await status(new Date('2026-12-06T10:00:00.000Z'))

    expect(body.lastResetAt).toBe('2026-12-06T10:00:00.000Z')
  })
})
