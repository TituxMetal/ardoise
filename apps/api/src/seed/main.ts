import { demoSeedOnBoot } from '~/demo/application'
import { demoSettingsFrom } from '~/demo/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { createApiDeps } from '~/createApp'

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
  const { slate } = outcome
  console.log(
    `Demo dataset seeded: Group "${slate.name}" (${slate.members.length} Members); ` +
      `Expenses: ${slate.expenses.length}, Services: ${slate.services.length}, ` +
      `Paybacks: ${slate.paybacks.length}; invite /invites/${slate.invite.secret}`
  )
} else if (outcome.reason === 'demo-mode-off') {
  console.log('Demo dataset skipped: DEMO_MODE is not true.')
} else {
  console.log('Demo dataset skipped: the user table is not empty.')
}

await prisma.$disconnect()
