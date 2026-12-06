import { demoSeedOnBoot } from '~/demo/application'
import { demoSettingsFrom } from '~/shared/domain'
import { DEMO_INVITE_SECRET } from '~/shared/application'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { createApiDeps, createApp } from './createApp'

// The one place the demo configuration is read out of the environment:
// everything downstream receives it as a parameter, so no spec has to mutate
// process.env to reach demo mode.
const port = Number(process.env.PORT ?? 3000)
const demoSettings = demoSettingsFrom(process.env)
const prisma = createPrismaClient()
const auth = createAuth(prisma, demoSettings)

// A demo instance seeds itself before the API serves, and only while the user
// table is empty. The container runs the migrations first (`docker/start.sh`),
// so a fresh volume comes up populated with no second variable to remember.
const seed = await demoSeedOnBoot({
  ...createApiDeps(prisma, demoSettings),
  signUp: auth.signUp,
  demoMode: demoSettings.demoMode,
  now: new Date()
})

if (seed.seeded) {
  const { groups } = seed
  const count = (pick: (group: (typeof groups)[number]) => number) =>
    groups.reduce((sum, group) => sum + pick(group), 0)
  console.log(
    `Demo dataset seeded: ${groups.map(group => group.name).join(', ')}; ` +
      `Expenses: ${count(group => group.expenses.length)}, ` +
      `Services: ${count(group => group.services.length)}, ` +
      `Paybacks: ${count(group => group.paybacks.length)}; ` +
      `free seat at /invites/${DEMO_INVITE_SECRET}`
  )
} else if (seed.reason === 'not-empty') {
  console.log('Demo dataset skipped: the user table is not empty.')
}

Bun.serve({
  port,
  fetch: createApp(prisma, auth, demoSettings).fetch
})

console.log(`api listening on http://localhost:${port}`)
