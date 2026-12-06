import { createServer, type Server } from 'node:net'
import { describe, expect, it } from 'vite-plus/test'
import { isPortTaken } from './isPortTaken'

const holdPort = async (): Promise<{ port: number; release: () => Promise<void> }> => {
  const server: Server = createServer()
  await new Promise<void>(resolve => server.listen(0, resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0

  return {
    port,
    release: () =>
      new Promise<void>((resolve, reject) =>
        server.close(error => (error ? reject(error) : resolve()))
      )
  }
}

describe('isPortTaken', () => {
  it('answers true for a port something listens on', async () => {
    const held = await holdPort()

    const taken = await isPortTaken(held.port)
    await held.release()

    expect(taken).toBe(true)
  })

  it('answers false for a port nothing listens on', async () => {
    const held = await holdPort()
    const port = held.port
    await held.release()

    const taken = await isPortTaken(port)

    expect(taken).toBe(false)
  })
})
