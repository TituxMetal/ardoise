import { describe, expect, it } from 'vite-plus/test'
import { demoResetElapsed, demoResetRetryAt } from './demoReset.rule'

const at = (iso: string) => new Date(iso)
const HOUR = 60 * 60 * 1000
const MINUTE = 60 * 1000

describe('demoResetElapsed', () => {
  it('is not due a moment before the TTL has elapsed', () => {
    const windowStart = at('2026-12-06T10:00:00.000Z')

    expect(demoResetElapsed(windowStart, at('2026-12-07T09:59:59.999Z'), 24 * HOUR)).toBe(false)
  })

  it('is due the moment the TTL has elapsed', () => {
    const windowStart = at('2026-12-06T10:00:00.000Z')

    expect(demoResetElapsed(windowStart, at('2026-12-07T10:00:00.000Z'), 24 * HOUR)).toBe(true)
  })

  it('refuses the button a moment before its own interval has elapsed', () => {
    const lastPressAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetElapsed(lastPressAt, at('2026-12-06T10:04:59.999Z'), 5 * MINUTE)).toBe(false)
  })

  it('allows the button the moment its own interval has elapsed', () => {
    const lastPressAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetElapsed(lastPressAt, at('2026-12-06T10:05:00.000Z'), 5 * MINUTE)).toBe(true)
  })

  it('treats a clock that steps back as not elapsed, whatever the interval', () => {
    const since = at('2026-12-06T10:00:00.000Z')

    expect(demoResetElapsed(since, at('2026-12-06T09:59:00.000Z'), MINUTE)).toBe(false)
  })
})

describe('demoResetRetryAt', () => {
  it('names the instant the button becomes available again', () => {
    const lastPressAt = at('2026-12-06T10:00:00.000Z')

    expect(demoResetRetryAt(lastPressAt, 5 * MINUTE)).toEqual(at('2026-12-06T10:05:00.000Z'))
  })
})
