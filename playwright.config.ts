import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

// The suite owns its ports and its database: a developer's `vp dev`, on :1337 and :3000
// with `dev.db`, keeps running beside it. Tests must never write into real state.
const webPort = 1338
const apiPort = 3001
const webOrigin = `http://localhost:${webPort}`
const databaseUrl = `file:${fileURLToPath(new URL('apps/api/prisma/e2e.db', import.meta.url))}`

export default defineConfig({
  testDir: 'apps/web/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: webOrigin,
    trace: 'on-first-retry'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // The database is prepared first, in the same shell: it exists before the API opens it,
    // and a clean clone needs no step of its own. Nothing holds the file at that point.
    command: `bun e2e/prepareDatabase.ts && vp dev --port ${webPort}`,
    cwd: 'apps/web',
    // Readiness is this process's own banner, not an HTTP answer on the port. A `url` check
    // is satisfied by *any* server that came up there first: a second suite starting while
    // this one boots would adopt the first one's server, API and database and pass against
    // them. Only our own stdout can prove the server is ours, and if it dies first,
    // Playwright fails instead of waiting out the timeout.
    wait: { stdout: new RegExp(`http://localhost:${webPort}/`) },
    // Never a server the suite did not start: reuse would put the run back on `dev.db`.
    reuseExistingServer: false,
    // `env` replaces the environment, so `process.env` rides along: without PATH and the
    // rest the server cannot start. A variable set here beats `apps/api/.env`, which is
    // what keeps `DATABASE_URL` off the developer's `dev.db`.
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      API_PORT: String(apiPort),
      BETTER_AUTH_URL: `http://localhost:${apiPort}`,
      WEB_ORIGIN: webOrigin
    },
    timeout: 120_000
  }
})
