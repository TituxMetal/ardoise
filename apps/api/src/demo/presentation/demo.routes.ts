import { Hono } from 'hono'
import type { DemoSettings } from '../domain'
import {
  demoStatus,
  type DemoResetGate,
  type DemoStatusDeps,
  type DemoSwitchDeps
} from '../application'
import { createDemoResetRoutes } from './demoReset.routes'
import { createDemoSessionsRoutes } from './demoSessions.routes'

/** What the demo surface reads and writes: the panel's status, the switch and the Reset. */
export type DemoRoutesDeps = DemoStatusDeps & DemoSwitchDeps

/**
 * The demo surface, and the one signal the web reads: outside demo mode every
 * answer here is `404`, which the interface takes to mean "the app as usual".
 * The gate sits on the whole mount rather than on a route, so no handler carries
 * a branch on demo mode. It is closed by config, exactly as the credential
 * surface is, and it is public: the sign-in card hides the registration path
 * before any session exists.
 */
export const createDemoRoutes = (
  deps: DemoRoutesDeps,
  demoSettings: DemoSettings,
  gate: DemoResetGate
) => {
  const status = demoStatus(deps)

  return new Hono<{ Variables: { userId: string; userName: string } }>()
    .use('*', async (c, next) => {
      if (!demoSettings.demoMode) {
        return c.notFound()
      }
      await next()
    })
    .get('/status', async c => {
      // The instant of the last Reset lives in memory beside the Reset's mutex, so
      // the status and the button always agree on how fresh the demo is.
      return c.json(await status(gate.lastResetAt()))
    })
    .route('/', createDemoSessionsRoutes(deps))
    .route('/', createDemoResetRoutes(gate, status))
}
