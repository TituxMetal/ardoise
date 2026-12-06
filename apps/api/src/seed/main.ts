import { seedDemoData } from '~/shared/application'
import { demoSettingsFrom } from '~/demo/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { createApiDeps } from '~/createApp'

// The seed entry point reads the environment the same way the API's does.
const demoSettings = demoSettingsFrom(process.env)
const prisma = createPrismaClient()
const outcome = await seedDemoData({
  ...createApiDeps(prisma, demoSettings),
  signUp: createAuth(prisma, demoSettings).signUp
})

if (outcome.seeded) {
  const { slate } = outcome
  console.log(
    `Demo dataset seeded: Group "${slate.name}" (${slate.members.length} Members); ` +
      `Expenses: ${slate.expenses.length}, Services: ${slate.services.length}, ` +
      `Paybacks: ${slate.paybacks.length}; invite /invites/${slate.invite.secret}`
  )
} else {
  console.log('Demo dataset skipped: the user table is not empty.')
}

await prisma.$disconnect()
