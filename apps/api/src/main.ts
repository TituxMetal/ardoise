import { demoSeedNotice, demoSeedOnBoot } from '~/demo/application'
import { demoSettingsFrom } from '~/shared/domain'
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

console.log(demoSeedNotice(seed))

Bun.serve({
  port,
  fetch: createApp(prisma, auth, demoSettings).fetch
})

console.log(`api listening on http://localhost:${port}`)
