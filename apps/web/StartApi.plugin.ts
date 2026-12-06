import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite-plus'
import { isPortTaken } from './portCheck'

// `bun --watch` stays alive when `Bun.serve` fails to bind (it prints `EADDRINUSE` and
// waits for a file change), so a failed bind is invisible from the outside and the proxy
// would quietly talk to whatever owns the port — the suite writing into a database it did
// not create. The port is claimed before the spawn instead.
//
// The gap between the probe and Bun's bind is not closed: only a process racing us into
// that window can slip through, and no test can produce it. Watching for the API's ready
// line would close it and cost more than it is worth here.
/** Boots the API beside the dev server, on the port the proxy forwards `/api` to. */
export const startApi = (port: string): Plugin => {
  let child: ChildProcess | undefined

  return {
    name: 'start-api',
    apply: 'serve',
    async configureServer(server) {
      if (await isPortTaken(Number(port))) {
        throw new Error(
          `start-api: port ${port} is already in use by another process; stop it and start again.`
        )
      }

      const apiRoot = fileURLToPath(new URL('../api', import.meta.url))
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
