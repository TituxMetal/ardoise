import { describe, expect, it } from 'vite-plus/test'
import { defaultDemoSettings, demoSettingsFrom } from './demoSettings.rule'

const HOUR = 60 * 60 * 1000

describe('defaultDemoSettings', () => {
  it('is off, so an instance without the flag is the app it always was', () => {
    expect(defaultDemoSettings.demoMode).toBe(false)
  })

  it('holds a Reset due a day after the last one and a button held to five minutes', () => {
    expect(defaultDemoSettings.resetTtlMs).toBe(24 * HOUR)
    expect(defaultDemoSettings.resetMinIntervalMs).toBe(5 * 60 * 1000)
  })

  it('reads the current instant when no clock is injected', () => {
    const before = Date.now()

    const now = defaultDemoSettings.now().getTime()

    expect(now).toBeGreaterThanOrEqual(before)
  })
})

describe('demoSettingsFrom', () => {
  it('reads nothing as today, so an empty environment changes no behaviour', () => {
    expect(demoSettingsFrom({})).toEqual({
      demoMode: false,
      resetTtlMs: 24 * HOUR,
      resetMinIntervalMs: 5 * 60 * 1000,
      now: expect.any(Function)
    })
  })

  it('turns demo mode on for DEMO_MODE=true only', () => {
    expect(demoSettingsFrom({ DEMO_MODE: 'true' }).demoMode).toBe(true)
    expect(demoSettingsFrom({ DEMO_MODE: '1' }).demoMode).toBe(false)
    expect(demoSettingsFrom({ DEMO_MODE: 'false' }).demoMode).toBe(false)
  })

  it('reads the two intervals as whole seconds', () => {
    const settings = demoSettingsFrom({ DEMO_RESET_TTL: '3600', DEMO_RESET_MIN_INTERVAL: '30' })

    expect(settings.resetTtlMs).toBe(HOUR)
    expect(settings.resetMinIntervalMs).toBe(30 * 1000)
  })

  it('falls back to the default for an interval that is not a positive whole number', () => {
    for (const value of ['', 'zero', '0', '-60', '1.5']) {
      const settings = demoSettingsFrom({ DEMO_RESET_TTL: value, DEMO_RESET_MIN_INTERVAL: value })

      expect(settings.resetTtlMs).toBe(24 * HOUR)
      expect(settings.resetMinIntervalMs).toBe(5 * 60 * 1000)
    }
  })
})
