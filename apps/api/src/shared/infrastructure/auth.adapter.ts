import type { PrismaClient } from '@prisma/client'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { defaultDemoSettings, type DemoSettings } from '~/demo/domain'
import type { Auth, AuthSignUp } from '../application'

/**
 * `_demoSettings` is where the demo's own auth surface arrives, carried ahead of
 * its reader: the next slice turns it into the `disabledPaths` that close the
 * credential routes a demo instance publishes, leaving the server's own sign-in
 * working. Underscored because this slice changes no auth behaviour.
 */
export const createAuthOptions = (
  prisma: PrismaClient,
  _demoSettings: DemoSettings = defaultDemoSettings
) => ({
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  basePath: '/auth',
  secret: process.env.BETTER_AUTH_SECRET ?? 'dev-secret-at-least-32-characters-long!!',
  database: prismaAdapter(prisma, { provider: 'sqlite' }),
  emailAndPassword: {
    enabled: true
  },
  // The origin the browser reaches the web app on stays trusted in every environment:
  // local browsers only talk to the Vite server while BETTER_AUTH_URL points at the API.
  // better-auth appends the baseURL origin itself, so the public origin needs no entry
  // here. The end-to-end suite runs its web server on another port and moves this with it.
  trustedOrigins: [process.env.WEB_ORIGIN ?? 'http://localhost:1337']
})

export const createAuth = (
  prisma: PrismaClient,
  _demoSettings: DemoSettings = defaultDemoSettings
): Auth & AuthSignUp => {
  const auth = betterAuth(createAuthOptions(prisma, _demoSettings))

  return {
    handler: request => auth.handler(request),
    signUp: async ({ email, password, name }) => {
      const { user } = await auth.api.signUpEmail({ body: { email, password, name } })
      return { id: user.id, name: user.name }
    },
    getSessionUser: async headers => {
      const session = await auth.api.getSession({ headers })
      if (!session) {
        return null
      }
      return { id: session.user.id, name: session.user.name }
    }
  }
}
