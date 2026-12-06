import { createApp } from './createApp'
import { demoSettingsFrom } from '~/demo/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'

// The one place the environment is read: everything downstream receives what it
// needs as a parameter, so no spec has to mutate process.env to test demo mode.
const port = Number(process.env.PORT ?? 3000)
const demoSettings = demoSettingsFrom(process.env)
const prisma = createPrismaClient()

Bun.serve({
  port,
  fetch: createApp(prisma, createAuth(prisma, demoSettings), demoSettings).fetch
})

console.log(`api listening on http://localhost:${port}`)
