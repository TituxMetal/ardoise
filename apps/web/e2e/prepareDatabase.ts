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

const databasePath = url.slice('file:'.length)

for (const suffix of databaseSuffixes) {
  rmSync(`${databasePath}${suffix}`, { force: true })
}

const sqlite = createClient({ url })
await sqlite.executeMultiple(migrationsSql)
sqlite.close()

console.log(`e2e database ready at ${databasePath}`)
