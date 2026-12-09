import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import { createDemoClient, demoUnavailable } from './demo.client'

let api: TestApi
beforeEach(async () => {
  api = await createTestApi()
})
afterEach(async () => {
  await api.close()
})

describe('demoClient', () => {
  it('answers null on an instance whose demo flag is off', async () => {
    expect(await api.demo.status()).toBeNull()
  })

  it('answers the Demo accounts and the demo Groups on a demo instance', async () => {
    const demoApi = await createTestApi({ demoMode: true })

    const status = await demoApi.demo.status()

    expect(status?.accounts.map(account => [account.name, account.balance])).toEqual([
      ['Bob', -33],
      ['Camille', -333],
      ['Léa', 766],
      ['Mina', 0],
      ['Nino', -400]
    ])
    expect(status?.groups.map(group => group.id)).toEqual([
      'demo-1-coloc',
      'demo-2-week-end',
      'demo-3-anniversaire',
      'demo-4-bureau'
    ])
    expect(status?.lastResetAt).toBeNull()

    await demoApi.close()
  })

  it('keeps a demo whose Reset threw apart from an instance that is not a demo', async () => {
    const unavailable = createDemoClient({
      baseUrl: '',
      fetch: async () =>
        new Response(JSON.stringify({ statusCode: 503, code: 'DEMO_RESET_FAILED' }), {
          status: 503
        })
    })

    const error = await unavailable.status().then(
      () => null,
      (cause: unknown) => cause
    )

    expect(error).not.toBeNull()
    expect(demoUnavailable(error)).toBe(true)
  })

  it('switches to a Demo account and rejects an id the demo does not allow', async () => {
    const demoApi = await createTestApi({ demoMode: true })
    const status = await demoApi.demo.status()
    const bob = status?.accounts.find(account => account.name === 'Bob')

    await expect(demoApi.demo.switch(bob?.id ?? '')).resolves.toBeUndefined()
    await expect(demoApi.demo.switch('no-such-user')).rejects.toThrow('Introuvable')

    await demoApi.close()
  })
})
