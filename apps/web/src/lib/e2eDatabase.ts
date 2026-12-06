import { createClient } from '@libsql/client'
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isPortTaken } from './isPortTaken'

// SQLite keeps its rollback journal and its write-ahead log beside the database: removing
// the file alone would leave a log that outlives the schema it belongs to.
const databaseSuffixes = ['', '-journal', '-wal', '-shm']

const migrationsSql = (migrationsDir: string) =>
  readdirSync(migrationsDir)
    .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
    .sort()
    .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
    .join('\n')

// An absolute file URL only: `file:./prisma/dev.db` is resolved by libSQL against the cwd
// and by `fileURLToPath` against the root, so this module would delete one file and
// migrate another — `dev.db` among them.
const pathOf = (databaseUrl: string) => {
  if (!databaseUrl.startsWith('file:/')) {
    throw new Error(`DATABASE_URL must be an absolute file: URL, got "${databaseUrl || 'nothing'}"`)
  }

  return fileURLToPath(databaseUrl)
}

export type E2eDatabaseInput = {
  databaseUrl: string
  /** `prisma/migrations`, given by the caller: no path here may depend on the cwd. */
  migrationsDir: string
  /** The ports the suite runs on: something answering there means another run is live. */
  suitePorts: number[]
}

/**
 * Recreates the end-to-end database from the migration SQL, so every run starts from the
 * same empty schema. Refuses while a suite port answers, because the file it is about to
 * delete is then one another run may be using.
 */
export const prepareE2eDatabase = async ({
  databaseUrl,
  migrationsDir,
  suitePorts
}: E2eDatabaseInput) => {
  const databasePath = pathOf(databaseUrl)

  for (const port of suitePorts) {
    if (await isPortTaken(port)) {
      throw new Error(
        `port ${port} is already in use, so another run may own ${databasePath}; refusing to reset it`
      )
    }
  }

  for (const suffix of databaseSuffixes) {
    rmSync(`${databasePath}${suffix}`, { force: true })
  }

  const client = createClient({ url: databaseUrl })
  await client.executeMultiple(migrationsSql(migrationsDir))
  client.close()

  return databasePath
}
