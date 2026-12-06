import { describe, expect, it } from 'vite-plus/test'
import { demoResetIsAllowed, demoResetIsDue, demoResetRetryAt } from './demoReset.rule'

const at = (iso: string) => new Date(iso)
const HOUR = 60 * 60 * 1000
const MINUTE = 60 * 1000

describe('demoResetIsDue', () => {
  it('is not due a moment before the TTL has elapsed', () => {
    const lastResetAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetIsDue(lastResetAt, at('2026-12-07T09:59:59.999Z'), 24 * HOUR)).toBe(false)
  })

  it('is due the moment the TTL has elapsed', () => {
    const lastResetAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetIsDue(lastResetAt, at('2026-12-07T10:00:00.000Z'), 24 * HOUR)).toBe(true)
  })
})

describe('demoResetIsAllowed', () => {
  it('refuses the button a moment before its own interval has elapsed', () => {
    const lastResetAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetIsAllowed(lastResetAt, at('2026-12-06T10:04:59.999Z'), 5 * MINUTE)).toBe(false)
  })

  it('allows the button the moment its own interval has elapsed', () => {
    const lastResetAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetIsAllowed(lastResetAt, at('2026-12-06T10:05:00.000Z'), 5 * MINUTE)).toBe(true)
  })
})

describe('demoResetRetryAt', () => {
  it('names the instant the button becomes available again', () => {
    const lastResetAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetRetryAt(lastResetAt, 5 * MINUTE)).toEqual(at('2026-12-06T10:05:00.000Z'))
  })
})
