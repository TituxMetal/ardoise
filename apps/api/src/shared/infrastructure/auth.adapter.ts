import type { PrismaClient } from '@prisma/client'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { defaultDemoSettings, type DemoSettings } from '~/shared/domain'
import type { Auth, AuthSignIn, AuthSignUp } from '../application'

/**
 * The routes a demo instance takes off the browser: the two doors the published
 * demo password would otherwise open. `disabledPaths` is read by better-auth's
 * HTTP router only, never by a direct `auth.api.*` call, so the browser loses
 * the routes the demo's own server-side sign-in and seed keep using. Paths are
 * relative to `basePath`.
 */
const DEMO_DISABLED_PATHS = ['/change-password', '/sign-up/email']

/**
 * The demo configuration arrives here as a parameter, so the closed credential
 * surface is a matter of arguments and no spec has to mutate the environment.
 * Outside demo mode the options are the ones a normal deployment has always
 * had: `disabledPaths` is empty and every auth route answers.
 */
export const createAuthOptions = (
  prisma: PrismaClient,
  demoSettings: DemoSettings = defaultDemoSettings
) => ({
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  basePath: '/auth',
  secret: process.env.BETTER_AUTH_SECRET ?? 'dev-secret-at-least-32-characters-long!!',
  database: prismaAdapter(prisma, { provider: 'sqlite' }),
  emailAndPassword: {
    enabled: true
  },
  disabledPaths: demoSettings.demoMode ? DEMO_DISABLED_PATHS : [],
  // The origin the browser reaches the web app on stays trusted in every environment:
  // local browsers only talk to the Vite server while BETTER_AUTH_URL points at the API.
  // better-auth appends the baseURL origin itself, so the public origin needs no entry
  // here. The end-to-end suite runs its web server on another port and moves this with it.
  trustedOrigins: [process.env.WEB_ORIGIN ?? 'http://localhost:1337']
})

export const createAuth = (
  prisma: PrismaClient,
  demoSettings: DemoSettings = defaultDemoSettings
): Auth & AuthSignUp & AuthSignIn => {
  const auth = betterAuth(createAuthOptions(prisma, demoSettings))

  return {
    handler: request => auth.handler(request),
    signUp: async ({ email, password, name }) => {
      const { user } = await auth.api.signUpEmail({ body: { email, password, name } })
      return { id: user.id, name: user.name }
    },
    // A server-side call never passes through the router, so `disabledPaths`
    // does not apply here: the demo's own sign-in survives the closed browser
    // surface. `returnHeaders` keeps the whole `Set-Cookie` value — attributes,
    // lifetime and the "do not remember" companion cookie — instead of a token
    // a caller would have to re-sign.
    signIn: async ({ email, password }) => {
      const { headers } = await auth.api.signInEmail({
        body: { email, password, rememberMe: false },
        returnHeaders: true
      })
      return headers.getSetCookie()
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
