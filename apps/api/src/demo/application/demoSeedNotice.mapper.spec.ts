import { describe, expect, it } from 'vite-plus/test'
import type { GroupDto } from '~/groups/application'
import { demoSeedNotice } from './demoSeedNotice.mapper'

const groupWith = (name: string, expenses: number, services: number, paybacks: number) =>
  ({
    name,
    expenses: Array.from({ length: expenses }, () => ({})),
    services: Array.from({ length: services }, () => ({})),
    paybacks: Array.from({ length: paybacks }, () => ({}))
  }) as GroupDto

describe('demoSeedNotice', () => {
  it('names the Groups it wrote, what they hold, and where the free seat is', () => {
    const notice = demoSeedNotice({
      seeded: true,
      groups: [groupWith('Coloc', 1, 0, 0), groupWith('Bureau', 2, 1, 1)]
    })

    expect(notice).toBe(
      'Demo dataset seeded: Coloc, Bureau; Expenses: 3, Services: 1, Paybacks: 1; ' +
        'free seat at /invites/ardoise-demo-invite'
    )
  })

  it('says the flag kept it away', () => {
    expect(demoSeedNotice({ seeded: false, reason: 'demo-mode-off' })).toBe(
      'Demo dataset skipped: DEMO_MODE is not true.'
    )
  })

  it('says a populated user table kept it away', () => {
    expect(demoSeedNotice({ seeded: false, reason: 'not-empty' })).toBe(
      'Demo dataset skipped: the user table is not empty.'
    )
  })
})
