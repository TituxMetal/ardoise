import { Hono, type Context } from 'hono'
import type { DemoSettings } from '~/shared/domain'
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
 * The site a request claims to come from, as browsers state it themselves: `same-origin`
 * and `same-site` are the app talking to itself through its own proxy, and an absent
 * header is a client that is not a browser page — the end-to-end suite, `curl`. Anything
 * else is another site, and the demo surface has nothing to offer it.
 */
const ALLOWED_FETCH_SITES = [undefined, 'same-origin', 'same-site']

const isForeignSite = (c: Context): boolean =>
  !ALLOWED_FETCH_SITES.includes(c.req.header('sec-fetch-site'))

/**
 * The demo surface, and the one signal the web reads: outside demo mode every
 * answer here is `404`, which the interface takes to mean "the app as usual".
 * The gate sits on the whole mount rather than on a route, so no handler carries
 * a branch on demo mode. It is closed by config, exactly as the credential
 * surface is, and it is public: the sign-in card hides the registration path
 * before any session exists.
 *
 * Two refusals sit beside that signal. A request another site made is refused `403`
 * before anything else runs: `POST /demo/sessions` mints a session without passing
 * better-auth's CSRF middleware, so the origin is what keeps a third-party page from
 * choosing which identity a visitor's browser stores. And a demo whose last Reset
 * threw answers `503` instead of a dataset nobody can enter — the rest of the API
 * keeps working, since the lazy Reset confines its failure here.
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
      if (isForeignSite(c)) {
        return c.json(
          {
            statusCode: 403,
            code: 'DEMO_FOREIGN_ORIGIN',
            message: 'Cette requête ne vient pas de la démo.'
          },
          403
        )
      }
      if (gate.failure() !== null) {
        return c.json(
          {
            statusCode: 503,
            code: 'DEMO_RESET_FAILED',
            message: 'La démo ne peut pas être restaurée pour le moment.'
          },
          503
        )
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
