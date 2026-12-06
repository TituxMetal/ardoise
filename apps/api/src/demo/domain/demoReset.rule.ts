/**
 * The Reset's two clocks, as pure functions: the demo's freshness (how long ago
 * the window started) and the button's own shorter interval. The gate holds the
 * instants in memory; these rules decide what to do with them.
 */

/** How long ago the window started. A clock that steps back yields a negative age. */
export const demoResetAgeMs = (since: Date, now: Date): number => now.getTime() - since.getTime()

/** A demo older than its TTL comes back fresh on the first request that notices. */
export const demoResetIsDue = (since: Date, now: Date, ttlMs: number): boolean =>
  demoResetAgeMs(since, now) >= ttlMs

/** The button is refused until its own interval has elapsed, so hammering cannot empty the demo. */
export const demoResetIsAllowed = (since: Date, now: Date, minIntervalMs: number): boolean =>
  demoResetAgeMs(since, now) >= minIntervalMs

/** The instant the button becomes available again, so the interface can say when to retry. */
export const demoResetRetryAt = (since: Date, minIntervalMs: number): Date =>
  new Date(since.getTime() + minIntervalMs)
