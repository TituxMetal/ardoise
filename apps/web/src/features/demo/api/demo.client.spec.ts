import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'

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

    expect(status?.accounts.map(account => account.name)).toEqual(['Bob', 'Léa'])
    expect(status?.groups.map(group => group.name)).toEqual(['Démo Ardoise'])
    expect(status?.lastResetAt).toBeNull()

    await demoApi.close()
  })
})
