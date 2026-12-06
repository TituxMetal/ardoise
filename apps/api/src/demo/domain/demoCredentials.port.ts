/**
 * The Reset's hand on better-auth's own tables, which no domain repository
 * exposes. It is the only place that knows the password hash format, and the
 * only one that deletes a session; two capacities, never a directory.
 */
export type DemoCredentials = {
  /**
   * Rewrites a Demo account's password hash with a freshly hashed published
   * password. A hash written in the wrong format is not rejected on write, so the
   * Reset signs in for real afterwards to prove this one works.
   */
  restorePassword: (userId: string, password: string) => Promise<void>
  /** Deletes the sessions of Demo accounts only: a real User stays signed in. */
  deleteDemoSessions: () => Promise<number>
}

/**
 * One real server-side sign-in, the Reset's last step. It goes through the same
 * auth surface a browser does, so a password nobody can use fails here instead of
 * serving a demo nobody can enter.
 */
export type DemoSignIn = (email: string, password: string) => Promise<void>
