import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite-plus'

/**
 * Brings the database the API is about to use up to the schema this branch ships.
 *
 * A branch that adds a migration would otherwise hand the API a database missing a
 * column, and the first query would fail deep inside Prisma's internals: a wall of
 * stack instead of "apply the migration". The API runs its migrations in `apps/api`,
 * so the command runs there too and Bun reads the same `apps/api/.env` the API will —
 * whichever file `DATABASE_URL` names gets prepared.
 *
 * Skipped when `DATABASE_URL` is already in this process's environment: that is a
 * caller pointing the server at a database it owns, like the end-to-end suite, which
 * replays the migration SQL itself and knows nothing of Prisma's own bookkeeping.
 */
const prepareDatabase = (apiRoot: string) => {
  if (process.env.DATABASE_URL) {
    return
  }
  try {
    execFileSync('bun', ['node_modules/.bin/prisma', 'migrate', 'deploy'], {
      cwd: apiRoot,
      stdio: 'inherit'
    })
  } catch {
    throw new Error(
      `Could not bring the development database up to date. Run \`cd apps/api && bunx prisma migrate deploy\` and read the error above.`
    )
  }
}

/** Boots the API beside the dev server, on the port the proxy forwards `/api` to. */
export const startApi = (port: string): Plugin => {
  let child: ChildProcess | undefined

  return {
    name: 'start-api',
    apply: 'serve',
    configureServer(server) {
      const apiRoot = fileURLToPath(new URL('../api', import.meta.url))
      prepareDatabase(apiRoot)
      child = spawn('bun', ['--watch', 'src/main.ts'], {
        cwd: apiRoot,
        stdio: 'inherit',
        env: { ...process.env, PORT: port }
      })

      const stop = () => {
        child?.kill()
        child = undefined
      }

      server.httpServer?.once('close', stop)
      process.once('exit', stop)
    }
  }
}
