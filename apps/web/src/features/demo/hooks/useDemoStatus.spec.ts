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

    expect(result.current.read.kind).toBe('demo')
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

  it('holds the answer apart from the silence while the read is in flight', async () => {
    // A status route that has not answered yet: the instance may be a demo whose
    // registration is closed, so nothing is advertised until it says so.
    const inFlight = vi.fn(() => new Promise<null>(() => {}))
    const client = { status: inFlight, switch: api.demo.switch, reset: api.demo.reset }

    const { result } = renderHook(() => useDemoStatus(client))

    expect(result.current.read).toEqual({ kind: 'pending' })
    expect(result.current.status).toBeNull()
    expect(result.current.registrationOpen).toBe(false)
  })

  it('keeps a confirmed 404 apart from a read that never answered', async () => {
    const notDemo = {
      status: vi.fn(async () => null),
      switch: api.demo.switch,
      reset: api.demo.reset
    }
    const unreachable = {
      status: vi.fn(async () => {
        throw new Error('réseau indisponible')
      }),
      switch: api.demo.switch,
      reset: api.demo.reset
    }

    const confirmed = renderHook(() => useDemoStatus(notDemo))
    await waitFor(() => expect(confirmed.result.current.read.kind).toBe('not-demo'))
    const failed = renderHook(() => useDemoStatus(unreachable))
    await waitFor(() => expect(failed.result.current.read.kind).toBe('failed'))

    expect(confirmed.result.current.status).toBeNull()
    expect(failed.result.current.status).toBeNull()
    expect(confirmed.result.current.registrationOpen).toBe(true)
    expect(failed.result.current.registrationOpen).toBe(true)
  })

  it('never opens the registration path on a demo instance', async () => {
    const { result } = renderHook(() => useDemoStatus(api.demo))

    await waitFor(() => expect(result.current.read.kind).toBe('demo'))

    expect(result.current.registrationOpen).toBe(false)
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
