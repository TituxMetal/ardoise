import type { Context, Next } from 'hono'
import type { DemoResetGate } from '../application'

/**
 * The lazy Reset, run on every API request before any route answers: the first
 * request that notices the demo is older than its TTL resets it, once, behind the
 * gate's mutex. There is no scheduler and no branch on demo mode — an instance with
 * the flag off holds a gate that does nothing.
 *
 * A Reset that throws fails the request through the error filter instead of letting
 * the demo serve a dataset nobody can enter.
 */
export const lazyDemoReset =
  (gate: DemoResetGate) =>
  async (_c: Context, next: Next): Promise<void> => {
    await gate.observe()
    await next()
  }
