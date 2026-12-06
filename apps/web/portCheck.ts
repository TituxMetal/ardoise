import { createConnection } from 'node:net'

/**
 * True when something already accepts connections on the port, reached the way the proxy
 * reaches it. The answer ages: callers own what they do with the gap that follows.
 */
export const isPortTaken = (port: number) =>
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
