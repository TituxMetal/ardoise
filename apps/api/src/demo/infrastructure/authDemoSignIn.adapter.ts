import type { Auth } from '~/shared/application'
import type { DemoSignIn } from '../domain'

/**
 * The Reset's closing sign-in, run against the app's own auth handler: the same
 * router a browser reaches. Nothing is minted here, so a password hash written in
 * the wrong format fails at this step, loudly, instead of turning into a demo
 * nobody can enter.
 */
const SIGN_IN_URL = 'http://localhost/auth/sign-in/email'

export const authDemoSignIn =
  (auth: Auth): DemoSignIn =>
  async (email, password) => {
    const response = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
    )
    if (!response.ok) {
      throw new Error(
        `The Reset could not sign a Demo account back in: ${email} answered ${response.status}.`
      )
    }
  }
