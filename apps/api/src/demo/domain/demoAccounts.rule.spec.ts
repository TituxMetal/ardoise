import { describe, expect, it } from 'vite-plus/test'
import { demoAccounts } from './demoAccounts.rule'
import type { DemoGroup } from './demo.repository'

const group = (overrides: Partial<DemoGroup> = {}): DemoGroup => ({
  id: 'g-demo',
  name: 'Démo Ardoise',
  members: [
    { userId: 'u-lea', name: 'Léa' },
    { userId: 'u-bob', name: 'Bob' }
  ],
  expenses: [],
  services: [],
  paybacks: [],
  ...overrides
})

const accounts = [
  { id: 'u-lea', name: 'Léa' },
  { id: 'u-bob', name: 'Bob' },
  { id: 'u-camille', name: 'Camille' }
]

describe('demoAccounts', () => {
  it('derives each Demo account Balance from the Slate the Demo Groups hold', () => {
    const groups = [
      group({
        expenses: [
          {
            payerId: 'u-lea',
            amount: 1000,
            parts: [
              { userId: 'u-lea', amount: { value: 500 } },
              { userId: 'u-bob', amount: { value: 500 } }
            ]
          }
        ]
      })
    ]

    expect(demoAccounts(accounts, groups)).toEqual([
      { id: 'u-lea', name: 'Léa', balance: 500, groupIds: ['g-demo'] },
      { id: 'u-bob', name: 'Bob', balance: -500, groupIds: ['g-demo'] },
      { id: 'u-camille', name: 'Camille', balance: 0, groupIds: [] }
    ])
  })

  it('sums the Balances a Demo account holds in separate Demo Groups', () => {
    const groups = [
      group({
        expenses: [
          {
            payerId: 'u-lea',
            amount: 1000,
            parts: [{ userId: 'u-bob', amount: { value: 1000 } }]
          }
        ]
      }),
      group({
        id: 'g-other',
        expenses: [
          {
            payerId: 'u-lea',
            amount: 300,
            parts: [{ userId: 'u-bob', amount: { value: 300 } }]
          }
        ]
      })
    ]

    expect(demoAccounts(accounts, groups)).toEqual([
      { id: 'u-lea', name: 'Léa', balance: 1300, groupIds: ['g-demo', 'g-other'] },
      { id: 'u-bob', name: 'Bob', balance: -1300, groupIds: ['g-demo', 'g-other'] },
      { id: 'u-camille', name: 'Camille', balance: 0, groupIds: [] }
    ])
  })

  it('leaves a Demo account that sits in no Demo Group at zero, with no Group to open', () => {
    expect(demoAccounts(accounts, [])).toEqual([
      { id: 'u-lea', name: 'Léa', balance: 0, groupIds: [] },
      { id: 'u-bob', name: 'Bob', balance: 0, groupIds: [] },
      { id: 'u-camille', name: 'Camille', balance: 0, groupIds: [] }
    ])
  })

  it('carries the Groups each Demo account holds a seat in, not every Group', () => {
    const groups = [
      group({ id: 'g-coloc' }),
      group({ id: 'g-bureau', members: [{ userId: 'u-camille', name: 'Camille' }] })
    ]

    expect(demoAccounts(accounts, groups).map(account => [account.id, account.groupIds])).toEqual([
      ['u-lea', ['g-coloc']],
      ['u-bob', ['g-coloc']],
      ['u-camille', ['g-bureau']]
    ])
  })

  it('ignores a Member of a Demo Group who is not a Demo account', () => {
    const groups = [
      group({
        members: [
          { userId: 'u-lea', name: 'Léa' },
          { userId: 'u-real', name: 'Inès' }
        ],
        paybacks: [{ debtorId: 'u-real', creditorId: 'u-lea', amount: 400 }]
      })
    ]

    expect(demoAccounts(accounts, groups)).toEqual([
      { id: 'u-lea', name: 'Léa', balance: -400, groupIds: ['g-demo'] },
      { id: 'u-bob', name: 'Bob', balance: 0, groupIds: [] },
      { id: 'u-camille', name: 'Camille', balance: 0, groupIds: [] }
    ])
  })
})
