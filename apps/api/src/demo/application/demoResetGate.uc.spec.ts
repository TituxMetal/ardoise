import { describe, expect, it, vi } from 'vite-plus/test'
import type { DemoSettings } from '~/shared/domain'
import { demoResetGate, type DemoResetGateDeps } from './demoResetGate.uc'

const HOUR = 60 * 60 * 1000
const MINUTE = 60 * 1000

const createGate = (start: string, overrides: Partial<DemoSettings> = {}) => {
  const clock = { now: new Date(start) }
  const reset = vi.fn<(now: Date) => Promise<void>>(async () => {})
  const settings: DemoSettings = {
    demoMode: true,
    resetTtlMs: 24 * HOUR,
    resetMinIntervalMs: 5 * MINUTE,
    now: () => clock.now,
    ...overrides
  }
  const deps: DemoResetGateDeps = { reset, settings }
  const advance = (ms: number) => {
    clock.now = new Date(clock.now.getTime() + ms)
  }
  return { gate: demoResetGate(deps), reset, clock, advance }
}

describe('demoResetGate', () => {
  it('starts the freshness window when it is built, not when the first request arrives', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')

    advance(24 * HOUR - 1)
    await gate.observe()
    expect(reset).not.toHaveBeenCalled()

    advance(1)
    await gate.observe()
    expect(reset).toHaveBeenCalledTimes(1)
    expect(gate.lastResetAt()).toEqual(new Date('2026-12-07T10:00:00.000Z'))
  })

  it('resets on the first request after a demo left untouched past its TTL, so it never looks abandoned', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')

    // The instance booted and seeded, then nobody came for longer than the window.
    advance(24 * HOUR + 1)
    await gate.observe()

    expect(reset).toHaveBeenCalledTimes(1)
    expect(gate.lastResetAt()).toEqual(new Date('2026-12-07T10:00:00.001Z'))
  })

  it('holds no Reset instant until one has run', async () => {
    const { gate, advance } = createGate('2026-12-06T10:00:00.000Z')

    await gate.observe()
    advance(23 * HOUR)
    await gate.observe()

    expect(gate.lastResetAt()).toBeNull()
  })

  it('resets once when two requests notice at the same time', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')
    await gate.observe()
    advance(24 * HOUR)

    await Promise.all([gate.observe(), gate.observe()])

    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('refuses the button inside its own interval and names the instant to retry', async () => {
    const { gate, reset } = createGate('2026-12-06T10:00:00.000Z')

    const first = await gate.press()
    const second = await gate.press()

    expect(first).toEqual({ pressed: true, lastResetAt: new Date('2026-12-06T10:00:00.000Z') })
    expect(second).toEqual({
      pressed: false,
      lastResetAt: new Date('2026-12-06T10:00:00.000Z'),
      retryAt: new Date('2026-12-06T10:05:00.000Z')
    })
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('lets the button reset again once its interval has elapsed', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')
    await gate.press()

    advance(5 * MINUTE)
    const second = await gate.press()

    expect(second).toEqual({ pressed: true, lastResetAt: new Date('2026-12-06T10:05:00.000Z') })
    expect(reset).toHaveBeenCalledTimes(2)
  })

  it('adopts the lazy Reset it arrived behind instead of running a second one', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')
    await gate.observe()
    advance(24 * HOUR)

    // The middleware runs first on the press's own request: it is this request that
    // notices the demo is stale. One click is one Reset, so the button reports the
    // dataset that Reset just wrote rather than deleting and replaying it again.
    await gate.observe()
    const press = await gate.press()

    expect(press).toEqual({ pressed: true, lastResetAt: new Date('2026-12-07T10:00:00.000Z') })
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('adopts a Reset that ran inside the button interval rather than resetting again', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')
    await gate.observe()
    advance(24 * HOUR)
    await gate.observe()

    const press = await gate.press()
    const second = await gate.press()

    // Nothing to repair: both presses find a dataset fresher than the interval, and
    // neither carries a Reset of its own.
    expect(press).toEqual({ pressed: true, lastResetAt: new Date('2026-12-07T10:00:00.000Z') })
    expect(second).toEqual(press)
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('records the attempt before running it, so a failed Reset is retried once per TTL', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')
    reset.mockRejectedValueOnce(new Error('a real User already holds a demo address'))
    advance(24 * HOUR)

    await expect(gate.observe()).rejects.toThrow('a real User already holds a demo address')
    advance(1)
    await expect(gate.observe()).resolves.toBeUndefined()
    advance(1000)
    await expect(gate.observe()).resolves.toBeUndefined()

    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('names the failure of the last attempt until one succeeds', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z')
    reset.mockRejectedValueOnce(new Error('the password no longer signs in'))
    advance(24 * HOUR)

    await expect(gate.observe()).rejects.toThrow('the password no longer signs in')
    expect(gate.failure()).toEqual(new Error('the password no longer signs in'))

    advance(24 * HOUR)
    await gate.observe()

    expect(gate.failure()).toBeNull()
    expect(gate.lastResetAt()).toEqual(new Date('2026-12-08T10:00:00.000Z'))
  })

  it('records a press before running it, so a broken Reset is not hammered', async () => {
    const { gate, reset } = createGate('2026-12-06T10:00:00.000Z')
    reset.mockRejectedValueOnce(new Error('the demo cannot be restored'))

    await expect(gate.press()).rejects.toThrow('the demo cannot be restored')
    const second = await gate.press()

    expect(second).toEqual({
      pressed: false,
      lastResetAt: new Date('2026-12-06T10:00:00.000Z'),
      retryAt: new Date('2026-12-06T10:05:00.000Z')
    })
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('does nothing at all on an instance whose flag is off', async () => {
    const { gate, reset, advance } = createGate('2026-12-06T10:00:00.000Z', { demoMode: false })

    await gate.observe()
    advance(48 * HOUR)
    await gate.observe()

    expect(reset).not.toHaveBeenCalled()
    expect(gate.lastResetAt()).toBeNull()
  })
})
