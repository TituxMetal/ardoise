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

  it('states the truthful free, invitation-free offer', () => {
    render(<LandingPage client={api.demo} />)

    expect(screen.getByText(/Créer un compte et un premier Groupe est gratuit/)).toBeTruthy()
  })

  it('makes the primary call-to-action lead to registration', () => {
    render(<LandingPage client={api.demo} />)

    const cta = screen.getByRole('link', { name: 'Créer un compte' })
    expect(cta.getAttribute('href')).toBe('/session')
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
