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

/** The session a Demo account opens, as the panel receives it from the shell. */
const sessionOf = async (name: string) => {
  const account = (await api.demo.status())?.accounts.find(account => account.name === name)
  if (!account) {
    throw new Error(`No Demo account named ${name}`)
  }
  return { id: account.id, name: account.name }
}

describe('DemoPanel', () => {
  it('names the current identity, every Demo account with its Balance and the Groups it can open', async () => {
    render(<DemoPanel session={await sessionOf('Léa')} client={api.demo} />)

    const panel = await screen.findByRole('complementary', { name: 'Démo' })
    expect(within(panel).getByText('Vous êtes Léa')).toBeTruthy()

    const accounts = within(panel).getAllByRole('listitem')
    expect(within(accounts[0]).getByText('Bob')).toBeTruthy()
    expect(within(accounts[0]).getByText('−0,33 €')).toBeTruthy()
    expect(within(accounts[2]).getByText('Léa')).toBeTruthy()
    expect(within(accounts[2]).getByText('+7,66 €')).toBeTruthy()

    // Bureau belongs to Camille and Nino: Léa holds no seat there, so the panel
    // does not offer a door that would answer "Groupe introuvable".
    const groups = within(panel).getAllByRole('link')
    expect(groups.map(group => group.textContent)).toEqual(['Coloc', 'Week-end', 'Anniversaire'])
    expect(groups.map(group => group.getAttribute('href'))).toEqual([
      '/groups/demo-1-coloc',
      '/groups/demo-2-week-end',
      '/groups/demo-3-anniversaire'
    ])
  })

  it('links the Groups of the identity the shell names, not another Member’s', async () => {
    render(<DemoPanel session={await sessionOf('Camille')} client={api.demo} />)

    const panel = await screen.findByRole('complementary', { name: 'Démo' })
    const groups = within(panel).getAllByRole('link')

    expect(groups.map(group => group.textContent)).toEqual(['Coloc', 'Anniversaire', 'Bureau'])
  })

  it('links no Group to a session that is no Demo account', async () => {
    render(<DemoPanel session={{ id: 'lea', name: 'Léa' }} client={api.demo} />)

    const panel = await screen.findByRole('complementary', { name: 'Démo' })

    expect(within(panel).getByText('Vous êtes Léa')).toBeTruthy()
    expect(within(panel).queryByRole('link')).toBeNull()
  })

  it('shrinks to its header and opens again when asked', async () => {
    const user = userEvent.setup()
    render(<DemoPanel session={await sessionOf('Léa')} client={api.demo} />)
    await screen.findByText('Vous êtes Léa')

    await user.click(screen.getByRole('button', { name: 'Réduire la démo' }))

    expect(screen.queryByText('Vous êtes Léa')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Coloc' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Afficher la démo' }))

    expect(screen.getByText('Vous êtes Léa')).toBeTruthy()
  })

  it('offers one click per Demo account, and the click switches without leaving the page', async () => {
    const user = userEvent.setup()
    const switchTo = vi.fn(api.demo.switch)
    const assign = vi.spyOn(window.location, 'assign')
    // A page carrying a query string: the pathname and the search both have to survive
    // the switch, or a filtered Slate comes back unfiltered.
    window.history.replaceState(null, '', '/groups/demo-1-coloc?onglet=depenses')
    render(
      <DemoPanel session={await sessionOf('Léa')} client={{ ...api.demo, switch: switchTo }} />
    )

    await user.click(await screen.findByRole('button', { name: 'Devenir Bob' }))

    expect(switchTo).toHaveBeenCalledExactlyOnceWith(expect.any(String))
    expect(assign).toHaveBeenCalledWith('/groups/demo-1-coloc?onglet=depenses')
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

    render(<DemoPanel session={{ id: 'lea-demo', name: 'Léa' }} client={client} />)
    await waitFor(() => expect(client.status).toHaveBeenCalled())

    expect(screen.queryByRole('complementary', { name: 'Démo' })).toBeNull()

    await normalApi.close()
  })
})
