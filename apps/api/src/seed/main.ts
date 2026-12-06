import { demoSeedOnBoot } from '~/demo/application'
import { demoSettingsFrom } from '~/shared/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { createApiDeps } from '~/createApp'
import { DEMO_INVITE_SECRET } from '~/shared/application'

// The seed entry point reads the environment the same way the API's does, so it
// runs under the same flag and the same "empty user table" rule as the boot.
const demoSettings = demoSettingsFrom(process.env)
const prisma = createPrismaClient()
const auth = createAuth(prisma, demoSettings)
const outcome = await demoSeedOnBoot({
  ...createApiDeps(prisma, demoSettings),
  signUp: auth.signUp,
  demoMode: demoSettings.demoMode,
  now: new Date()
})

if (outcome.seeded) {
  const { groups } = outcome
  const count = (pick: (group: (typeof groups)[number]) => number) =>
    groups.reduce((sum, group) => sum + pick(group), 0)
  console.log(
    `Demo dataset seeded: ${groups.map(group => group.name).join(', ')}; ` +
      `Expenses: ${count(group => group.expenses.length)}, ` +
      `Services: ${count(group => group.services.length)}, ` +
      `Paybacks: ${count(group => group.paybacks.length)}; ` +
      `free seat at /invites/${DEMO_INVITE_SECRET}`
  )
} else if (outcome.reason === 'demo-mode-off') {
  console.log('Demo dataset skipped: DEMO_MODE is not true.')
} else {
  console.log('Demo dataset skipped: the user table is not empty.')
}

await prisma.$disconnect()
