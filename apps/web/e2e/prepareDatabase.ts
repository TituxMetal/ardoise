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

if (!url.startsWith('file:')) {
  throw new Error(
    `prepareDatabase: DATABASE_URL must name a file: database, got "${url || 'nothing'}".`
  )
}

const databasePath = fileURLToPath(url)

// The reset destroys the database, so nothing may be using it. A running suite answers on
// the API port before its web server even listens, which makes this probe a reliable
// "is another run using this file?" — Playwright guards the web port on its own, before
// it runs this command.
const apiPort = process.env.API_PORT

if (apiPort && (await isPortTaken(Number(apiPort)))) {
  throw new Error(
    `prepareDatabase: the API port ${apiPort} is already in use, so another run may own ${databasePath}; refusing to reset it.`
  )
}

for (const suffix of databaseSuffixes) {
  rmSync(`${databasePath}${suffix}`, { force: true })
}

const client = createClient({ url })
await client.executeMultiple(migrationsSql)
client.close()

console.log(`e2e database ready at ${databasePath}`)
