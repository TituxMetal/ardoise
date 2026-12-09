import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// A spec reads the real schema rather than a subset of it: these helpers replay
// the migration files the branch ships, so no spec can drift from the database
// the app runs on.
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))

const readMigration = (name: string): string =>
  readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8')

/** Every migration the branch ships, applied in Prisma's order (directory name sorted). */
export const allMigrationsSql = (): string =>
  readdirSync(migrationsDir)
    .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
    .sort()
    .map(readMigration)
    .join('\n')

/** The named migrations, in the order given, joined like `allMigrationsSql`. */
export const migrationsSql = (...names: string[]): string => names.map(readMigration).join('\n')
