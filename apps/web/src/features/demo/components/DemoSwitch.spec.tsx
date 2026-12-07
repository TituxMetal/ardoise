/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import type { DemoClient, DemoStatus } from '../types'
import { DemoSwitch } from './DemoSwitch'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

let api: TestApi
beforeEach(async () => {
  api = await createTestApi({ demoMode: true })
})
afterEach(async () => {
  await api.close()
})

const accountsOf = async (client: DemoClient): Promise<DemoStatus['accounts']> =>
  (await client.status())?.accounts ?? []

describe('DemoSwitch', () => {
  it('offers one click per Demo account, each with its derived Balance', async () => {
    render(<DemoSwitch accounts={await accountsOf(api.demo)} client={api.demo} />)

    const bob = screen.getByRole('button', { name: 'Devenir Bob' })
    expect(within(bob.closest('li') as HTMLElement).getByText('−0,33 €')).toBeTruthy()
    const lea = screen.getByRole('button', { name: 'Devenir Léa' })
    expect(within(lea.closest('li') as HTMLElement).getByText('+7,66 €')).toBeTruthy()
  })

  it('switches to the account clicked, through the API', async () => {
    const accounts = await accountsOf(api.demo)
    const switchTo = vi.fn(api.demo.switch)
    const user = userEvent.setup()
    render(<DemoSwitch accounts={accounts} client={{ ...api.demo, switch: switchTo }} />)

    await user.click(screen.getByRole('button', { name: 'Devenir Bob' }))

    expect(switchTo).toHaveBeenCalledWith(accounts.find(account => account.name === 'Bob')?.id)
  })

  it('stays on the exact page, query string included', async () => {
    window.history.replaceState(null, '', '/groups/g-demo?onglet=depenses')
    // Spying keeps the document from being fetched: what is asserted is the URL
    // the switch asks the browser for, not that a test page loaded.
    const assign = vi.spyOn(window.location, 'assign')
    const user = userEvent.setup()
    render(<DemoSwitch accounts={await accountsOf(api.demo)} client={api.demo} />)

    await user.click(screen.getByRole('button', { name: 'Devenir Léa' }))

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/groups/g-demo?onglet=depenses'))
  })

  it('says the switch failed, in French, and stays put', async () => {
    const refusing: DemoClient = {
      status: api.demo.status,
      switch: () => Promise.reject(new Error('Introuvable')),
      reset: api.demo.reset
    }
    const assign = vi.spyOn(window.location, 'assign')
    const user = userEvent.setup()
    render(<DemoSwitch accounts={await accountsOf(api.demo)} client={refusing} />)

    await user.click(screen.getByRole('button', { name: 'Devenir Bob' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Introuvable')
    expect(assign).not.toHaveBeenCalled()
  })

  it('says the dataset was never seeded instead of offering nothing to click', () => {
    render(<DemoSwitch accounts={[]} client={api.demo} />)

    expect(screen.getByText(/Aucun compte de démonstration sur cette instance/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Devenir/ })).toBeNull()
  })
})
