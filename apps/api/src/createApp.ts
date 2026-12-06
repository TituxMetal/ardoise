import type { PrismaClient } from '@prisma/client'
import { Hono } from 'hono'
import type { Auth, AuthSignIn, AuthSignUp } from '~/shared/application'
import { demoResetGate, resetDemoData } from '~/demo/application'
import {
  authDemoSignIn,
  prismaDemoAdapter,
  prismaDemoCredentialsAdapter
} from '~/demo/infrastructure'
import { createDemoRoutes, lazyDemoReset } from '~/demo/presentation'
import { prismaExpenseAdapter } from '~/expenses/infrastructure'
import { createExpensesRoutes } from '~/expenses/presentation'
import { prismaGroupAdapter } from '~/groups/infrastructure'
import {
  createGroupsRoutes,
  createInvitePreviewRoutes,
  createInvitesRoutes
} from '~/groups/presentation'
import { prismaServiceAdapter } from '~/services/infrastructure'
import { createServicesRoutes } from '~/services/presentation'
import { prismaPaybackAdapter } from '~/paybacks/infrastructure'
import { createPaybacksRoutes } from '~/paybacks/presentation'
import { prismaUserAdapter } from '~/users/infrastructure'
import { createUsersRoutes } from '~/users/presentation'
import { defaultDemoSettings, type DemoSettings } from '~/shared/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { mapException, requireSession } from '~/shared/presentation'
import { getSlate } from '~/groups/application'

/**
 * The adapters and the Slate view the HTTP app and the demo seed both compose. The
 * demo settings are not among them: the app and the auth options take them as their
 * own argument, and nothing here reads them.
 */
export const createApiDeps = (prisma: PrismaClient) => {
  const groups = prismaGroupAdapter(prisma)
  const expenses = prismaExpenseAdapter(prisma)
  const services = prismaServiceAdapter(prisma)
  const paybacks = prismaPaybackAdapter(prisma)
  const users = prismaUserAdapter(prisma)
  const demo = prismaDemoAdapter(prisma)
  return {
    groups,
    expenses,
    services,
    paybacks,
    users,
    view: getSlate(groups, expenses, services, paybacks),
    demo
  }
}

/**
 * The whole app from its parameters. Demo mode, the Reset intervals and the
 * clock arrive here and in `createAuthOptions` rather than being read from the
 * environment deep inside, so testing demo mode is a matter of arguments: the
 * entry point composes `createAuth(prisma, demoSettings)` and passes it here.
 */
export const createApp = (
  prisma: PrismaClient = createPrismaClient(),
  auth: Auth & AuthSignIn & AuthSignUp = createAuth(prisma),
  demoSettings: DemoSettings = defaultDemoSettings
) => {
  const { groups, expenses, services, paybacks, users, view, demo } = createApiDeps(prisma)

  // The Reset's one gate: every request passes through it, the boot seeded with the
  // same dataset writer, and the panel presses the same path.
  const resetGate = demoResetGate({
    settings: demoSettings,
    reset: resetDemoData({
      groups,
      expenses,
      services,
      paybacks,
      users,
      view,
      demo,
      signUp: auth.signUp,
      credentials: prismaDemoCredentialsAdapter(prisma),
      signIn: authDemoSignIn(auth)
    })
  })

  return new Hono<{ Variables: { userId: string; userName: string } }>()
    .onError(mapException)
    .use('*', lazyDemoReset(resetGate))
    .get('/ping', c => c.body(null, 200))
    .on(['POST', 'GET'], '/auth/*', c => auth.handler(c.req.raw))
    .route('/invites', createInvitePreviewRoutes(groups))
    .use('/groups/*', requireSession(auth))
    .use('/groups', requireSession(auth))
    .use('/invites/*', requireSession(auth))
    .use('/users/*', requireSession(auth))
    .route('/groups', createGroupsRoutes(groups, view, users.isDemoAccount))
    .route('/groups', createExpensesRoutes(expenses, view))
    .route('/groups', createServicesRoutes(services, view))
    .route('/groups', createPaybacksRoutes(paybacks, view))
    .route('/invites', createInvitesRoutes(groups, view))
    .route('/demo', createDemoRoutes({ users, demo, signIn: auth.signIn }, demoSettings, resetGate))
    .route('/users', createUsersRoutes(users))
}
export type AppType = ReturnType<typeof createApp>
