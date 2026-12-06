/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import { LandingPage } from './LandingPage'

afterEach(cleanup)

let api: TestApi
beforeEach(async () => {
  api = await createTestApi()
})
afterEach(async () => {
  await api.close()
})

describe('LandingPage', () => {
  it('pitches the shared slate in French', () => {
    render(<LandingPage client={api.demo} />)

    expect(
      screen.getByRole('heading', { name: 'Une ardoise partagée pour les comptes d’un Groupe' })
    ).toBeTruthy()
    expect(screen.getByText(/Ardoise en déduit le Solde de chaque membre/)).toBeTruthy()
  })

  it('states the truthful free, invitation-free offer', async () => {
    render(<LandingPage client={api.demo} />)

    expect(await screen.findByText(/Créer un compte et un premier Groupe est gratuit/)).toBeTruthy()
  })

  it('makes the primary call-to-action lead to registration', async () => {
    render(<LandingPage client={api.demo} />)

    const cta = await screen.findByRole('link', { name: 'Créer un compte' })
    expect(cta.getAttribute('href')).toBe('/session')
  })

  it('offers no registration path while the status route has not answered', async () => {
    // A demo instance answers this route late, and its registration is closed on the
    // server: until the answer is in, the page must not invite a visitor to register.
    const client = {
      status: () => new Promise<never>(() => {}),
      switch: async () => {},
      reset: async () => ({
        refused: false as const,
        status: { accounts: [], groups: [], lastResetAt: null }
      })
    }

    render(<LandingPage client={client} />)

    expect(screen.queryByRole('link', { name: 'Créer un compte' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Entrer dans la démo' })).toBeNull()
    expect(screen.queryByText(/Créer un compte et un premier Groupe est gratuit/)).toBeNull()
    expect(await screen.findByRole('link', { name: 'À propos' })).toBeTruthy()
  })

  it('gives the visitor a path to the About page', () => {
    render(<LandingPage client={api.demo} />)

    expect(screen.getByRole('link', { name: 'À propos' }).getAttribute('href')).toBe('/about')
  })

  it('advertises sign-in only on a demo instance', async () => {
    const demoApi = await createTestApi({ demoMode: true })

    render(<LandingPage client={demoApi.demo} />)

    expect(
      (await screen.findByRole('link', { name: 'Entrer dans la démo' })).getAttribute('href')
    ).toBe('/session')
    expect(screen.queryByRole('link', { name: 'Créer un compte' })).toBeNull()
    expect(screen.queryByText(/Créer un compte et un premier Groupe est gratuit/)).toBeNull()
    expect(screen.getByText(/l’inscription est fermée/)).toBeTruthy()

    await demoApi.close()
  })
})
