/**
 * The Reset's two clocks, as pure functions: the demo's freshness (how long ago
 * the window started) and the button's own shorter interval. The gate holds the
 * instants in memory; these rules decide what to do with them.
 *
 * Both clocks ask one question — has this much time passed? — so one rule answers
 * it, called with the TTL when the lazy Reset is due and with the button's interval
 * when a press may run again.
 */

/** How long ago the window started. A clock that steps back yields a negative age. */
export const demoResetAgeMs = (since: Date, now: Date): number => now.getTime() - since.getTime()

/** Whether the interval that began at `since` has fully elapsed by `now`. */
export const demoResetElapsed = (since: Date, now: Date, intervalMs: number): boolean =>
  demoResetAgeMs(since, now) >= intervalMs

/** The instant the button becomes available again, so the interface can say when to retry. */
export const demoResetRetryAt = (since: Date, minIntervalMs: number): Date =>
  new Date(since.getTime() + minIntervalMs)
