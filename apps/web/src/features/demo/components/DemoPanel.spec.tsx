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
    expect(within(accounts[0]).getByText('−10,00 €')).toBeTruthy()
    expect(within(accounts[1]).getByText('Léa')).toBeTruthy()
    expect(within(accounts[1]).getByText('+10,00 €')).toBeTruthy()

    const group = within(panel).getByRole('link', { name: 'Démo Ardoise' })
    expect(group.getAttribute('href')).toMatch(/^\/groups\/.+/)
  })

  it('shrinks to its header and opens again when asked', async () => {
    const user = userEvent.setup()
    render(<DemoPanel name="Léa" client={api.demo} />)
    await screen.findByText('Vous êtes Léa')

    await user.click(screen.getByRole('button', { name: 'Réduire la démo' }))

    expect(screen.queryByText('Vous êtes Léa')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Démo Ardoise' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Afficher la démo' }))

    expect(screen.getByText('Vous êtes Léa')).toBeTruthy()
  })

  it('renders nothing on an instance whose demo flag is off', async () => {
    const normalApi = await createTestApi()
    const client = { status: vi.fn(normalApi.demo.status) }

    render(<DemoPanel name="Léa" client={client} />)
    await waitFor(() => expect(client.status).toHaveBeenCalled())

    expect(screen.queryByRole('complementary', { name: 'Démo' })).toBeNull()

    await normalApi.close()
  })
})
