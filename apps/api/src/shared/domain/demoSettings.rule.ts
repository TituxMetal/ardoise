/**
 * What a demo instance needs to know, handed to the app and the auth options
 * instead of read deep inside them: the flag, the two Reset intervals, and the
 * clock the demo days are counted from. The API entry point builds it once.
 *
 * It sits in `shared/domain`, not in the demo vocabulary, because several
 * vocabularies read it: the demo mount gates itself on the flag, and the auth
 * adapter closes the credential surface on it. A port they share belongs beside
 * `amount` and `balance`, not inside one of the readers.
 */
export type DemoSettings = {
  /** Whether this instance hands itself to a visitor: the switch, the Reset, the closed doors. */
  demoMode: boolean
  /** A Reset older than this is due; the first request that notices runs it. */
  resetTtlMs: number
  /** The panel button's own shorter interval, so hammering cannot keep the demo empty. */
  resetMinIntervalMs: number
  /** The demo's clock, injected so a test never waits for a day to pass. */
  now: () => Date
}

const HOUR_MS = 60 * 60 * 1000

/** A demo left untouched overnight comes back fresh. */
const RESET_TTL_MS = 24 * HOUR_MS

/** Long enough that hammering the button cannot empty the demo, short enough to retry. */
const RESET_MIN_INTERVAL_MS = 5 * 60 * 1000

/** Off, so an instance that reads no environment is the app it has always been. */
export const defaultDemoSettings: DemoSettings = {
  demoMode: false,
  resetTtlMs: RESET_TTL_MS,
  resetMinIntervalMs: RESET_MIN_INTERVAL_MS,
  now: () => new Date()
}

/** The intervals are configured in whole seconds, as `docs/deployment.md` will state. */
const secondsToMs = (value: string | undefined, fallback: number) => {
  if (value === undefined || !/^\d+$/.test(value)) {
    return fallback
  }
  const seconds = Number(value)
  return seconds > 0 ? seconds * 1000 : fallback
}

/**
 * Turns the environment into the demo settings. Only the API entry point calls
 * it, so no spec has to mutate `process.env` to reach demo mode.
 */
export const demoSettingsFrom = (env: Record<string, string | undefined>): DemoSettings => ({
  demoMode: env.DEMO_MODE === 'true',
  resetTtlMs: secondsToMs(env.DEMO_RESET_TTL, RESET_TTL_MS),
  resetMinIntervalMs: secondsToMs(env.DEMO_RESET_MIN_INTERVAL, RESET_MIN_INTERVAL_MS),
  now: defaultDemoSettings.now
})
