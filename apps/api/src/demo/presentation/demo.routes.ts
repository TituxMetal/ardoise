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

/** The host an absolute `Origin` header names, or `null` when it does not parse. */
const hostOf = (origin: string): string | null => {
  try {
    return new URL(origin).host
  } catch {
    return null
  }
}

/**
 * Two signals, because browsers do not all send the same one. `Sec-Fetch-Site` is the
 * cheap one and the accurate one, but an older browser or a stripped header answers
 * nothing; `Origin` is what a cross-site `POST` always carries, and comparing its host to
 * the one the browser asked for catches a page of another site in those browsers too.
 * That host arrives as `x-forwarded-host`, set by the web server that proxies `/api`, and
 * falls back to `Host` in a deployment that talks to the API directly. A request with
 * neither header is not a page: the end-to-end suite and `curl` reach it unchanged.
 */
const isForeignSite = (c: Context): boolean => {
  if (!ALLOWED_FETCH_SITES.includes(c.req.header('sec-fetch-site'))) {
    return true
  }
  const origin = c.req.header('origin')
  if (origin === undefined) {
    return false
  }
  // The host the browser asked for. The web server proxies `/api`, so `Host` is the
  // API's own name by the time it arrives; `x-forwarded-host` is the public one.
  const host = c.req.header('x-forwarded-host') ?? c.req.header('host') ?? new URL(c.req.url).host
  return hostOf(origin) !== host
}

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
 * threw answers `503` on the two routes that would hand out its dataset — the rest of
 * the API keeps working, since the lazy Reset confines its failure here, and the
 * Reset's own route stays open so the button can try again once the cause is gone.
 */
export const createDemoRoutes = (
  deps: DemoRoutesDeps,
  demoSettings: DemoSettings,
  gate: DemoResetGate
) => {
  const status = demoStatus(deps)

  const refuseWhenBroken = async (
    c: Context,
    next: () => Promise<void>
  ): Promise<Response | void> => {
    if (gate.failure() === null) {
      return next()
    }
    return c.json(
      {
        statusCode: 503,
        code: 'DEMO_RESET_FAILED',
        message: 'La démo ne peut pas être restaurée pour le moment.'
      },
      503
    )
  }

  return new Hono<{ Variables: { userId: string; userName: string } }>()
    .use('*', async (c, next) => {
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
      if (!demoSettings.demoMode) {
        return c.notFound()
      }
      await next()
    })
    .use('/status', refuseWhenBroken)
    .use('/sessions', refuseWhenBroken)
    .get('/status', async c => {
      // The instant of the last Reset lives in memory beside the Reset's mutex, so
      // the status and the button always agree on how fresh the demo is.
      return c.json(await status(gate.lastResetAt()))
    })
    .route('/', createDemoSessionsRoutes(deps))
    .route('/', createDemoResetRoutes(gate, status))
}
