import type { Context, Next } from 'hono'
import type { DemoResetGate } from '../application'

/**
 * The lazy Reset, run on every API request before any route answers: the first
 * request that notices the demo is older than its TTL resets it, once, behind the
 * gate's mutex. There is no scheduler and no branch on demo mode — an instance with
 * the flag off holds a gate that does nothing.
 *
 * A Reset that throws is caught here rather than answered to whoever happened to be
 * asking, because this middleware sits on every route: a visitor's Group page, the
 * sign-in card and the healthcheck have no business failing because the demo could
 * not be restored. The gate keeps the reason, so the demo surface alone answers
 * `503` until an attempt succeeds.
 */
export const lazyDemoReset =
  (gate: DemoResetGate) =>
  async (_c: Context, next: Next): Promise<void> => {
    try {
      await gate.observe()
    } catch {
      // The gate recorded it: only `/demo/*` pays for a demo that cannot be reset.
    }
    await next()
  }
