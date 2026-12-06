// Creates the end-to-end database from the migration SQL, so a clean clone needs no
// manual step: the suite's web server command runs this before it boots the API.
//
// It runs *before* `playwright test` and not in a `globalSetup` on purpose: Playwright
// starts its web server before any global setup, so a reset there would pull the database
// out from under an API that already holds it open.

import { fileURLToPath } from 'node:url'
import { prepareE2eDatabase } from '../src/lib/e2eDatabase'

const databaseUrl = process.env.DATABASE_URL ?? ''
const webOrigin = process.env.WEB_ORIGIN
const apiPort = process.env.API_PORT

// Both are required: a missing one would skip the refusal silently.
if (!webOrigin || !apiPort) {
  throw new Error('prepareDatabase: WEB_ORIGIN and API_PORT are required; run `vp run test:e2e`.')
}

const databasePath = await prepareE2eDatabase({
  databaseUrl,
  migrationsDir: fileURLToPath(new URL('../../api/prisma/migrations', import.meta.url)),
  suitePorts: [Number(new URL(webOrigin).port), Number(apiPort)]
})

console.log(`e2e database ready at ${databasePath}`)
