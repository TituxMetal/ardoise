import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'
import {
  apiPort,
  demoApiPort,
  demoWebOrigin,
  demoWebPort,
  webOrigin,
  webPort
} from './apps/web/e2e/suite'

const databaseUrl = `file:${fileURLToPath(new URL('apps/api/prisma/e2e.db', import.meta.url))}`
const demoDatabaseUrl = `file:${fileURLToPath(
  new URL('apps/api/prisma/e2e-demo.db', import.meta.url)
)}`

// The suite owns its ports and its databases: a developer's `vp dev`, on :1337 and
// :3000 with `dev.db`, keeps running beside it. Tests must never write into real state.
//
// Two instances run side by side, each with its own web server, API and database file:
// - :1338 / :3001, `DEMO_MODE` off — the journeys that register their own account;
// - :1339 / :3002, `DEMO_MODE` on — the demo journey, which signs in through the panel
//   and could not register even if it wanted to.
const server = (options: {
  webPort: number
  apiPort: number
  origin: string
  databaseUrl: string
  demoMode?: boolean
}) => ({
  // The database is prepared first, in the same shell: it exists before the API opens
  // it, and a clean clone needs no step of its own. Nothing holds the file at that point.
  command: `bun e2e/prepareDatabase.ts && vp dev --port ${options.webPort}`,
  cwd: 'apps/web',
  // Readiness is this process's own banner, not an HTTP answer on the port. A `url`
  // check is satisfied by *any* server that came up there first: a second suite
  // starting while this one boots would adopt the first one's server, API and
  // database and pass against them. Only our own stdout can prove the server is ours,
  // and if it dies first, Playwright fails instead of waiting out the timeout.
  wait: { stdout: new RegExp(`http://localhost:${options.webPort}/`) },
  // Never a server the suite did not start: reuse would put the run back on `dev.db`.
  reuseExistingServer: false,
  // `env` replaces the environment, so `process.env` rides along: without PATH and the
  // rest the server cannot start. A variable set here beats `apps/api/.env`, which is
  // what keeps `DATABASE_URL` off the developer's `dev.db`.
  //
  // The spread is not enough for the demo's own variables, though: it carries whatever
  // the shell that ran the suite happens to export. `DEMO_MODE=true` in a developer's
  // profile would turn the "normal" server into a demo instance, close registration
  // there and fail every journey that registers an account. So every demo variable is
  // stated here for both servers, and none of them is inherited. The intervals are the
  // API's defaults, restated because this file cannot import them without dragging the
  // API's aliases into Playwright's loader.
  env: {
    ...process.env,
    DATABASE_URL: options.databaseUrl,
    // This suite migrates its own database in `e2e/prepareDatabase.ts`, before the
    // server boots: saying so is what lets the dev server keep its own migration step
    // for everybody else instead of guessing from an exported `DATABASE_URL`.
    ARDOISE_DATABASE_READY: 'true',
    API_PORT: String(options.apiPort),
    BETTER_AUTH_URL: `http://localhost:${options.apiPort}`,
    WEB_ORIGIN: options.origin,
    DEMO_MODE: options.demoMode ? 'true' : 'false',
    DEMO_RESET_TTL: '86400',
    // One second on the demo instance, so a Playwright retry can press the Reset again:
    // the default five minutes would answer the second press with a 409 and fail the
    // retry for the wrong reason.
    DEMO_RESET_MIN_INTERVAL: options.demoMode ? '1' : '300'
  },
  timeout: 120_000
})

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
  webServer: [
    server({ webPort, apiPort, origin: webOrigin, databaseUrl }),
    server({
      webPort: demoWebPort,
      apiPort: demoApiPort,
      origin: demoWebOrigin,
      databaseUrl: demoDatabaseUrl,
      demoMode: true
    })
  ]
})
