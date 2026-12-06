import { describe, expect, it } from 'vite-plus/test'
import { demoBalances } from './demoBalances.rule'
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

describe('demoBalances', () => {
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

    expect(demoBalances(accounts, groups)).toEqual([
      { id: 'u-lea', name: 'Léa', balance: 500 },
      { id: 'u-bob', name: 'Bob', balance: -500 },
      { id: 'u-camille', name: 'Camille', balance: 0 }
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

    expect(demoBalances(accounts, groups)).toEqual([
      { id: 'u-lea', name: 'Léa', balance: 1300 },
      { id: 'u-bob', name: 'Bob', balance: -1300 },
      { id: 'u-camille', name: 'Camille', balance: 0 }
    ])
  })

  it('leaves a Demo account that sits in no Demo Group at zero', () => {
    expect(demoBalances(accounts, [])).toEqual([
      { id: 'u-lea', name: 'Léa', balance: 0 },
      { id: 'u-bob', name: 'Bob', balance: 0 },
      { id: 'u-camille', name: 'Camille', balance: 0 }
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

    expect(demoBalances(accounts, groups)).toEqual([
      { id: 'u-lea', name: 'Léa', balance: -400 },
      { id: 'u-bob', name: 'Bob', balance: 0 },
      { id: 'u-camille', name: 'Camille', balance: 0 }
    ])
  })
})
