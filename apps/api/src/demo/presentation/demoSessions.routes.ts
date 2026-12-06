import { Hono } from 'hono'
import { z } from 'zod'
import { validateBody } from '~/shared/presentation'
import { demoSwitch, type DemoSwitchDeps } from '../application'

const switchBody = z.object({
  userId: z.string()
})

/**
 * `POST /demo/sessions`: the identity switch. The body names a Demo account and
 * the answer is that account's session cookie and no body — no second identity
 * header, no token in the payload. Minted by better-auth, relayed whole, so the
 * browser stores the same session every other route already reads.
 *
 * The route carries no branch on demo mode: its mounting parent answers `404` for
 * the whole demo surface when the flag is off.
 */
export const createDemoSessionsRoutes = (deps: DemoSwitchDeps) => {
  const switchIdentity = demoSwitch(deps)

  return new Hono<{ Variables: { userId: string; userName: string } }>().post(
    '/sessions',
    validateBody(switchBody),
    async c => {
      const cookies = await switchIdentity(c.req.valid('json').userId)
      // Appended one by one: a remembered session arrives as a single cookie, a
      // bounded one as two, and a comma-joined `set-cookie` would store neither.
      for (const cookie of cookies) {
        c.header('set-cookie', cookie, { append: true })
      }
      return c.body(null, 204)
    }
  )
}
