import type { DemoSettings } from '~/shared/domain'
import { demoResetElapsed, demoResetRetryAt } from '../domain'

export type DemoResetGateDeps = {
  /** Runs the Reset at the instant the gate decided on; the gate never reads a clock of its own. */
  reset: (now: Date) => Promise<void>
  settings: DemoSettings
}

/** What the panel's button did: either it reset the demo, or it says when to try again. */
export type DemoResetPress =
  | { pressed: true; lastResetAt: Date }
  | { pressed: false; lastResetAt: Date; retryAt: Date }

export type DemoResetGate = {
  /** Every API request passes here: runs the Reset when it is due, once. */
  observe: () => Promise<void>
  /** The panel's button, held to its own shorter interval. */
  press: () => Promise<DemoResetPress>
  /** The instant of the last Reset in this process, or `null` before the first. */
  lastResetAt: () => Date | null
  /**
   * Why the last attempt threw, or `null` once an attempt has succeeded. The demo
   * surface reads it to answer `503` instead of serving a dataset nobody can enter,
   * while every other route keeps working.
   */
  failure: () => unknown
}

/**
 * The lazy Reset. Nothing schedules it: the boot and the button are the same path,
 * and the check runs on every request, in memory, behind a mutex so two concurrent
 * requests cannot reset twice over SQLite.
 *
 * Three instants live here, never on disk. `windowStart` is when the demo's freshness
 * began — the last Reset, or the moment this gate was built, so an instance that
 * booted, seeded and then saw no traffic for longer than the TTL resets on the first
 * request rather than serving the stale dataset it booted with. `lastResetAt` is what
 * the panel is told, and stays `null` until a Reset really ran. `lastPressAt` is the
 * button's own clock, and the interval is read against it alone: the interval guards
 * presses, not Resets, so a press that arrives behind the lazy Reset — the request
 * that noticed the stale demo reset it before the route answered — is not refused by
 * the interval that Reset just began. A process that has not reset anything is not
 * holding the demo hostage either.
 *
 * An attempt is recorded before it runs, so an attempt that throws is one failure per
 * TTL rather than one per request: the window moves whether the Reset finished or not,
 * and `failure()` names what went wrong until an attempt succeeds.
 */
export const demoResetGate = ({ reset, settings }: DemoResetGateDeps): DemoResetGate => {
  let windowStart: Date = settings.now()
  let lastResetAt: Date | null = null
  let lastPressAt: Date | null = null
  let failure: unknown = null
  let queue: Promise<unknown> = Promise.resolve()

  // One Reset at a time: the second caller waits, then re-reads the instant it was
  // racing against and finds nothing due. A failed Reset still releases the queue:
  // the window has already moved, so the next request finds nothing due either.
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task, task)
    queue = next.catch(() => undefined)
    return next
  }

  const runReset = async (now: Date): Promise<void> => {
    windowStart = now
    try {
      await reset(now)
      lastResetAt = now
      failure = null
    } catch (error) {
      failure = error
      throw error
    }
  }

  return {
    observe: () =>
      serialize(async () => {
        if (!settings.demoMode) {
          return
        }
        const now = settings.now()
        if (!demoResetElapsed(windowStart, now, settings.resetTtlMs)) {
          return
        }
        await runReset(now)
      }),
    press: () =>
      serialize(async () => {
        const now = settings.now()
        if (
          lastPressAt !== null &&
          !demoResetElapsed(lastPressAt, now, settings.resetMinIntervalMs)
        ) {
          return {
            pressed: false,
            lastResetAt: lastResetAt ?? lastPressAt,
            retryAt: demoResetRetryAt(lastPressAt, settings.resetMinIntervalMs)
          }
        }
        // A press that arrives behind a Reset this very request just ran adopts it: the
        // demo is fresher than the button's own interval, so running the whole thing
        // again would only double the work the visitor waited for.
        if (
          lastResetAt !== null &&
          !demoResetElapsed(lastResetAt, now, settings.resetMinIntervalMs)
        ) {
          return { pressed: true, lastResetAt }
        }
        lastPressAt = now
        await runReset(now)
        return { pressed: true, lastResetAt: now }
      }),
    lastResetAt: () => lastResetAt,
    failure: () => failure
  }
}
