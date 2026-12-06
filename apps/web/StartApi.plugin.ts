import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite-plus'
import { isPortTaken } from './portCheck'

// `bun --watch` stays alive when `Bun.serve` fails to bind (it prints `EADDRINUSE` and
// waits for a file change), so a failed bind is invisible from the outside and the proxy
// would quietly talk to whatever owns the port — including the suite writing into a
// database it did not create. Two guards cover it: the probe answers the common case at
// once, and the dev server does not listen until the API it started says it is listening.
const readinessTimeoutMs = 15_000

// The line `apps/api/src/main.ts` prints once `Bun.serve` returned. Waiting for it is the
// only proof the port is ours: a probe cannot tell one process from another.
const readyLine = (port: string) => `listening on http://localhost:${port}`

const whenApiReady = (child: ChildProcess, port: string) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`start-api: the API was not listening on port ${port} in time.`)),
      readinessTimeoutMs
    )

    child.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes(readyLine(port))) {
        clearTimeout(timer)
        resolve()
      }
    })
    child.once('exit', code => {
      clearTimeout(timer)
      reject(new Error(`start-api: the API exited with code ${code} before it was listening.`))
    })
  })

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
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PORT: port }
      })
      child.stdout?.on('data', (chunk: Buffer) => process.stdout.write(chunk))
      child.stderr?.on('data', (chunk: Buffer) => process.stderr.write(chunk))

      const stop = () => {
        child?.kill()
        child = undefined
      }

      try {
        await whenApiReady(child, port)
      } catch (error) {
        stop()
        throw error
      }

      server.httpServer?.once('close', stop)
      process.once('exit', stop)
    }
  }
}
