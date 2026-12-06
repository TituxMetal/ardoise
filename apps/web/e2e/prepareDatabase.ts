// Creates the end-to-end database from the migration SQL, so a clean clone needs no
// manual step: the suite's web server command runs this before it boots the API. It
// starts from an empty file every time, which is what makes two runs in a row behave the
// same.
//
// It runs *before* `playwright test` and not in a `globalSetup` on purpose: Playwright
// starts its web server before any global setup, so a reset there would pull the database
// out from under an API that already holds it open.

import { createClient } from '@libsql/client'
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isPortTaken } from '../portCheck'

const migrationsDir = fileURLToPath(new URL('../../api/prisma/migrations', import.meta.url))

// SQLite keeps its rollback journal and its write-ahead log beside the database: removing
// the file alone would leave a log that outlives the schema it belongs to.
const databaseSuffixes = ['', '-journal', '-wal', '-shm']

const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')

const url = process.env.DATABASE_URL ?? ''

// An absolute file URL only: `file:./prisma/dev.db` would be resolved by libSQL against
// the cwd and by `fileURLToPath` against the root, so this script would delete one file
// and migrate another. Refusing relative DSNs is what keeps that apart.
if (!url.startsWith('file:/')) {
  throw new Error(
    `prepareDatabase: DATABASE_URL must be an absolute file: URL, got "${url || 'nothing'}".`
  )
}

const databasePath = fileURLToPath(url)

// The reset destroys the database, so nothing may be using it. A suite that is up answers
// on both its ports, and one that is still booting answers on the API port before its web
// server listens — so checking both is what asks "is another run on this file?". Both are
// required for the same reason: a missing one would skip the guard silently.
const webOrigin = process.env.WEB_ORIGIN
const apiPort = process.env.API_PORT

if (!webOrigin || !apiPort) {
  throw new Error(
    'prepareDatabase: WEB_ORIGIN and API_PORT are required; run this via `vp run test:e2e`.'
  )
}

for (const port of [new URL(webOrigin).port, apiPort]) {
  if (await isPortTaken(Number(port))) {
    throw new Error(
      `prepareDatabase: port ${port} is already in use, so another run may own ${databasePath}; refusing to reset it.`
    )
  }
}

for (const suffix of databaseSuffixes) {
  rmSync(`${databasePath}${suffix}`, { force: true })
}

const client = createClient({ url })
await client.executeMultiple(migrationsSql)
client.close()

console.log(`e2e database ready at ${databasePath}`)
