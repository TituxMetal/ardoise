export type SessionUser = {
  id: string
  name: string
}

export type SignUpInput = {
  email: string
  password: string
  name: string
}

export type Auth = {
  handler: (request: Request) => Promise<Response>
  getSessionUser: (headers: Headers) => Promise<SessionUser | null>
}

/**
 * better-auth's own sign-up, a separate capacity so the session readers — the
 * middleware, the web test harness — never have to carry account creation.
 */
export type AuthSignUp = {
  /** Creates a User through better-auth, so the stored password hash is real. */
  signUp: (input: SignUpInput) => Promise<SessionUser>
}

export type SignInInput = {
  email: string
  password: string
}

/**
 * better-auth's own sign-in, run on the server. A third capacity beside `Auth`
 * and `AuthSignUp` rather than a wider `Auth`: the demo switch needs a real
 * session cookie, and widening the port every route reads would hand the power
 * to mint one to everything that only ever wanted to read a session.
 */
export type AuthSignIn = {
  /**
   * Signs a User in without remembering them and returns the raw `Set-Cookie`
   * values, attributes included. Relaying only a name and a value would drop
   * `HttpOnly`, `SameSite` and the lifetime the sign-in decided.
   */
  signIn: (input: SignInInput) => Promise<string[]>
}
