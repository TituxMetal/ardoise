import type { AuthSignIn } from '~/shared/application'
import { DEMO_PASSWORD } from '~/shared/application'
import { notFound } from '~/shared/domain'
import type { UserRepository } from '~/users/domain'

export type DemoSwitchDeps = {
  users: UserRepository
  signIn: AuthSignIn['signIn']
}

/**
 * The identity switch: resolve the target through the demo allowlist, then have
 * the server sign in on the visitor's behalf with the published demo password
 * and hand back the cookie better-auth minted.
 *
 * The refusal is the whole door. A User who is not a Demo account is refused by
 * the same `notFound` an id that does not exist reaches, so the answer carries no
 * information about who is in the database: the allowlist is a flag, never a
 * lookup. Nothing here mints a session — the cookie comes from better-auth, so
 * every route downstream keeps reading one identity, from one session.
 */
export const demoSwitch =
  (deps: DemoSwitchDeps) =>
  async (userId: string): Promise<string[]> => {
    const account = await deps.users.findDemoById(userId)
    if (account === null) {
      throw notFound()
    }
    return deps.signIn({ email: account.email, password: DEMO_PASSWORD })
  }
