import { demoSeedNotice, demoSeedOnBoot } from '~/demo/application'
import { demoSettingsFrom } from '~/shared/domain'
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

console.log(demoSeedNotice(outcome))

await prisma.$disconnect()
