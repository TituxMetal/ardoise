import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vite-plus/test'
import { mapException } from '~/shared/presentation'
import type { DemoResetGate } from '../application'
import { lazyDemoReset } from './demoReset.middleware'

const createGate = (observe: DemoResetGate['observe']): DemoResetGate => ({
  observe,
  press: async () => ({ pressed: true, lastResetAt: new Date() }),
  lastResetAt: () => null,
  failure: () => null
})

const createApp = (gate: DemoResetGate) => {
  const order: string[] = []
  const app = new Hono()
  app.onError(mapException)
  app.use('*', lazyDemoReset(gate))
  app.get('/ping', c => {
    order.push('route')
    return c.text('pong')
  })
  return { app, order }
}

describe('lazyDemoReset', () => {
  it('runs the gate before the route answers', async () => {
    const { app, order } = createApp(createGate(async () => void order.push('gate')))

    await app.request('/ping')

    expect(order).toEqual(['gate', 'route'])
  })

  it('answers the route anyway when the Reset throws, so one failing demo is not the whole API', async () => {
    const { app, order } = createApp(
      createGate(async () => {
        throw new Error('the demo password no longer signs in')
      })
    )

    const response = await app.request('/ping')

    expect(response.status).toBe(200)
    expect(order).toEqual(['route'])
  })

  it('answers a route whose gate found nothing due', async () => {
    const observe = vi.fn(async () => {})
    const { app } = createApp(createGate(observe))

    const response = await app.request('/ping')

    expect(observe).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(200)
  })
})
