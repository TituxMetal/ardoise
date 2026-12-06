import { spawn, type ChildProcess } from 'node:child_process'
import { createConnection } from 'node:net'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite-plus'

// `bun --watch` keeps running when `Bun.serve` fails to bind, so a port already taken by
// another process would leave the proxy talking to it — and the suite writing into a
// database it did not create. The port is checked before the spawn instead.
const isPortTaken = (port: number) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ port, host: 'localhost' })
    const settle = (taken: boolean) => {
      socket.destroy()
      resolve(taken)
    }

    socket.once('connect', () => settle(true))
    socket.once('error', () => settle(false))
    socket.setTimeout(1000, () => settle(false))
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
