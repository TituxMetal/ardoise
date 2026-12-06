import { demoResetIsAllowed, demoResetIsDue, demoResetRetryAt, type DemoSettings } from '../domain'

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
}

/**
 * The lazy Reset. Nothing schedules it: the boot and the button are the same path,
 * and the check runs on every request, in memory, behind a mutex so two concurrent
 * requests cannot reset twice over SQLite.
 *
 * Two instants live here, never on disk. `windowStart` is when the demo's freshness
 * began — the last Reset, or the first request this process served, so a restart
 * seeds an empty table and leaves a populated demo alone. `lastResetAt` is what the
 * panel is told, and stays `null` until a Reset really ran. The button's interval is
 * read against the last Reset only: a restart is not a licence to hammer, and a
 * process that has not reset anything is not holding the demo hostage either.
 */
export const demoResetGate = ({ reset, settings }: DemoResetGateDeps): DemoResetGate => {
  let windowStart: Date | null = null
  let lastResetAt: Date | null = null
  let queue: Promise<unknown> = Promise.resolve()

  // One Reset at a time: the second caller waits, then re-reads the instant it was
  // racing against and finds nothing due. A failed Reset still releases the queue,
  // so the next request retries it rather than wedging the gate shut.
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task, task)
    queue = next.catch(() => undefined)
    return next
  }

  return {
    observe: () =>
      serialize(async () => {
        if (!settings.demoMode) {
          return
        }
        const now = settings.now()
        if (windowStart === null) {
          windowStart = now
          return
        }
        if (!demoResetIsDue(windowStart, now, settings.resetTtlMs)) {
          return
        }
        await reset(now)
        windowStart = now
        lastResetAt = now
      }),
    press: () =>
      serialize(async () => {
        const now = settings.now()
        if (
          lastResetAt !== null &&
          !demoResetIsAllowed(lastResetAt, now, settings.resetMinIntervalMs)
        ) {
          return {
            pressed: false,
            lastResetAt,
            retryAt: demoResetRetryAt(lastResetAt, settings.resetMinIntervalMs)
          }
        }
        await reset(now)
        windowStart = now
        lastResetAt = now
        return { pressed: true, lastResetAt: now }
      }),
    lastResetAt: () => lastResetAt
  }
}
