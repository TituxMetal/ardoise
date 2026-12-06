/** @vitest-environment happy-dom */
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import { useDemoStatus } from './useDemoStatus'

let api: TestApi
beforeEach(async () => {
  api = await createTestApi({ demoMode: true })
})
afterEach(async () => {
  await api.close()
})

describe('useDemoStatus', () => {
  it('reads the Demo accounts and the demo Groups through the API', async () => {
    const { result } = renderHook(() => useDemoStatus(api.demo))

    await waitFor(() => expect(result.current.status).not.toBeNull())

    expect(result.current.status?.accounts.map(account => account.name)).toEqual([
      'Bob',
      'Camille',
      'Léa',
      'Mina',
      'Nino'
    ])
    expect(result.current.status?.groups.map(group => group.name)).toEqual([
      'Coloc',
      'Week-end',
      'Anniversaire',
      'Bureau'
    ])
  })

  it('answers null on an instance whose status route answers 404', async () => {
    const normalApi = await createTestApi()
    const client = {
      status: vi.fn(normalApi.demo.status),
      switch: normalApi.demo.switch,
      reset: normalApi.demo.reset
    }

    const { result } = renderHook(() => useDemoStatus(client))

    await waitFor(() => expect(client.status).toHaveBeenCalled())
    expect(result.current.status).toBeNull()

    await normalApi.close()
  })

  it('holds the status a Reset hands it, so a surface can show the new age', async () => {
    const { result } = renderHook(() => useDemoStatus(api.demo))
    await waitFor(() => expect(result.current.status).not.toBeNull())

    act(() => {
      result.current.replace({ accounts: [], groups: [], lastResetAt: null })
    })

    expect(result.current.status).toEqual({ accounts: [], groups: [], lastResetAt: null })
  })
})
