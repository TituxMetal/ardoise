import { Hono } from 'hono'
import type { DemoSettings } from '../domain'
import { demoStatus, type DemoStatusDeps } from '../application'

/**
 * The demo surface, and the one signal the web reads: outside demo mode every
 * answer here is `404`, which the interface takes to mean "the app as usual".
 * The gate sits on the whole mount rather than on a route, so no handler carries
 * a branch on demo mode. It is closed by config, exactly as the credential
 * surface is, and it is public: the sign-in card hides the registration path
 * before any session exists.
 */
export const createDemoRoutes = (deps: DemoStatusDeps, demoSettings: DemoSettings) => {
  const status = demoStatus(deps)

  return new Hono<{ Variables: { userId: string; userName: string } }>()
    .use('*', async (c, next) => {
      if (!demoSettings.demoMode) {
        return c.notFound()
      }
      await next()
    })
    .get('/status', async c => {
      // The Reset holds the instant in memory; until that slice lands there has
      // been no Reset in this process, and the contract answers `null`.
      return c.json(await status(null))
    })
}
