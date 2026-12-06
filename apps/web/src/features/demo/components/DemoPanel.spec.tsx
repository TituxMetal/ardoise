/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import { DemoPanel } from './DemoPanel'

afterEach(cleanup)

let api: TestApi
beforeEach(async () => {
  api = await createTestApi({ demoMode: true })
})
afterEach(async () => {
  await api.close()
})

describe('DemoPanel', () => {
  it('names the current identity, every Demo account with its Balance and the demo Groups', async () => {
    render(<DemoPanel name="Léa" client={api.demo} />)

    const panel = await screen.findByRole('complementary', { name: 'Démo' })
    expect(within(panel).getByText('Vous êtes Léa')).toBeTruthy()

    const accounts = within(panel).getAllByRole('listitem')
    expect(within(accounts[0]).getByText('Bob')).toBeTruthy()
    expect(within(accounts[0]).getByText('−0,33 €')).toBeTruthy()
    expect(within(accounts[2]).getByText('Léa')).toBeTruthy()
    expect(within(accounts[2]).getByText('+7,66 €')).toBeTruthy()

    const groups = within(panel).getAllByRole('link')
    expect(groups.map(group => group.textContent)).toEqual([
      'Coloc',
      'Week-end',
      'Anniversaire',
      'Bureau'
    ])
    expect(groups.map(group => group.getAttribute('href'))).toEqual([
      '/groups/demo-1-coloc',
      '/groups/demo-2-week-end',
      '/groups/demo-3-anniversaire',
      '/groups/demo-4-bureau'
    ])
  })

  it('shrinks to its header and opens again when asked', async () => {
    const user = userEvent.setup()
    render(<DemoPanel name="Léa" client={api.demo} />)
    await screen.findByText('Vous êtes Léa')

    await user.click(screen.getByRole('button', { name: 'Réduire la démo' }))

    expect(screen.queryByText('Vous êtes Léa')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Coloc' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Afficher la démo' }))

    expect(screen.getByText('Vous êtes Léa')).toBeTruthy()
  })

  it('offers one click per Demo account, and the click switches', async () => {
    const user = userEvent.setup()
    const switchTo = vi.fn(api.demo.switch)
    const assign = vi.spyOn(window.location, 'assign')
    window.history.replaceState(null, '', '/groups/g-demo')
    render(<DemoPanel name="Léa" client={{ ...api.demo, switch: switchTo }} />)

    await user.click(await screen.findByRole('button', { name: 'Devenir Bob' }))

    expect(switchTo).toHaveBeenCalledExactlyOnceWith(expect.any(String))
    expect(assign).toHaveBeenCalledWith('/groups/g-demo')
    assign.mockRestore()
    window.history.replaceState(null, '', '/')
  })

  it('renders nothing on an instance whose demo flag is off', async () => {
    const normalApi = await createTestApi()
    const client = {
      status: vi.fn(normalApi.demo.status),
      switch: vi.fn(),
      reset: vi.fn(normalApi.demo.reset)
    }

    render(<DemoPanel name="Léa" client={client} />)
    await waitFor(() => expect(client.status).toHaveBeenCalled())

    expect(screen.queryByRole('complementary', { name: 'Démo' })).toBeNull()

    await normalApi.close()
  })
})
