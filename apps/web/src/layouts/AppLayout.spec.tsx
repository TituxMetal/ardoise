/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { authClient } from '~features/session'
import { AppLayout } from './AppLayout'

vi.mock('~features/session/api', () => ({
  authClient: {
    signOut: vi.fn()
  }
}))

// The panel is the barrel's one export this shell renders, and the spec stubs it;
// `demoClient` is stubbed too, so a surface that grows a demo read here cannot reach
// the network behind a mock that only covers `DemoPanel`.
vi.mock('~features/demo', async importOriginal => ({
  ...(await importOriginal<object>()),
  demoClient: { status: async () => null },
  DemoPanel: ({ session }: { session: { name: string } }) => <p>Panneau démo de {session.name}</p>
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('AppLayout', () => {
  it('renders the public shell with brand and sign-in, no private destinations, signed out', () => {
    render(
      <AppLayout session={null} currentRoute="landing">
        <p>Contenu</p>
      </AppLayout>
    )

    expect(screen.getByRole('link', { name: 'Ardoise' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'À propos' }).getAttribute('href')).toBe('/about')
    expect(screen.getByRole('link', { name: 'Se connecter' }).getAttribute('href')).toBe('/session')
    expect(screen.getByText('Contenu')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Mes Groupes' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Profil' })).toBeNull()
    expect(screen.queryByText('Session ouverte :')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fermer la session' })).toBeNull()
    expect(screen.queryByText(/Panneau démo/)).toBeNull()
  })

  it('wraps the auth card in the public shell for a signed-out visitor on a non-public route', () => {
    render(
      <AppLayout session={null} currentRoute="auth">
        <p>Contenu</p>
      </AppLayout>
    )

    expect(screen.getByRole('link', { name: 'Ardoise' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('link', { name: 'Se connecter' })).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Mes Groupes' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Profil' })).toBeNull()
  })

  it('renders the three first-level destinations at both breakpoints for an open session', () => {
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="groups">
        <p>Contenu</p>
      </AppLayout>
    )

    expect(screen.getByRole('heading', { name: 'Ardoise' })).toBeTruthy()
    expect(screen.getAllByRole('navigation', { name: 'Navigation principale' })).toHaveLength(2)

    const groupsLinks = screen.getAllByRole('link', { name: 'Mes Groupes' })
    expect(groupsLinks).toHaveLength(2)
    expect(groupsLinks.every(link => link.getAttribute('href') === '/')).toBeTruthy()
    expect(groupsLinks.every(link => link.getAttribute('aria-current') === 'page')).toBeTruthy()

    const profileLinks = screen.getAllByRole('link', { name: 'Profil' })
    expect(profileLinks).toHaveLength(2)
    expect(profileLinks.every(link => link.getAttribute('href') === '/profile')).toBeTruthy()
    expect(profileLinks.every(link => link.getAttribute('aria-current') === null)).toBeTruthy()

    const aboutLinks = screen.getAllByRole('link', { name: 'À propos' })
    expect(aboutLinks).toHaveLength(2)
    expect(aboutLinks.every(link => link.getAttribute('href') === '/about')).toBeTruthy()
    expect(aboutLinks.every(link => link.getAttribute('aria-current') === null)).toBeTruthy()

    expect(screen.getAllByText('Session ouverte : Léa')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Fermer la session' })).toHaveLength(2)
  })

  it('mounts the demo panel in the authenticated shell', () => {
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="groups">
        <p>Contenu</p>
      </AppLayout>
    )

    expect(screen.getByText('Panneau démo de Léa')).toBeTruthy()
  })

  it('marks À propos as the current destination on the About page', () => {
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="about">
        <p>Contenu</p>
      </AppLayout>
    )

    const aboutLinks = screen.getAllByRole('link', { name: 'À propos' })
    expect(aboutLinks.every(link => link.getAttribute('aria-current') === 'page')).toBeTruthy()

    const groupsLinks = screen.getAllByRole('link', { name: 'Mes Groupes' })
    expect(groupsLinks.every(link => link.getAttribute('aria-current') === null)).toBeTruthy()

    const profileLinks = screen.getAllByRole('link', { name: 'Profil' })
    expect(profileLinks.every(link => link.getAttribute('aria-current') === null)).toBeTruthy()
  })

  it('marks Profil as the current destination on the Profile page', () => {
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="profile">
        <p>Contenu</p>
      </AppLayout>
    )

    const profileLinks = screen.getAllByRole('link', { name: 'Profil' })
    expect(profileLinks.every(link => link.getAttribute('aria-current') === 'page')).toBeTruthy()

    const groupsLinks = screen.getAllByRole('link', { name: 'Mes Groupes' })
    expect(groupsLinks.every(link => link.getAttribute('aria-current') === null)).toBeTruthy()
  })

  it('keeps Mes Groupes current inside a Group screen', () => {
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="group">
        <p>Contenu</p>
      </AppLayout>
    )

    const groupsLinks = screen.getAllByRole('link', { name: 'Mes Groupes' })
    expect(groupsLinks.every(link => link.getAttribute('aria-current') === 'page')).toBeTruthy()

    const profileLinks = screen.getAllByRole('link', { name: 'Profil' })
    expect(profileLinks.every(link => link.getAttribute('aria-current') === null)).toBeTruthy()
  })

  it('hides the shell on the Invite screen even with an open session', () => {
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="invite">
        <p>Contenu</p>
      </AppLayout>
    )

    expect(screen.getByText('Contenu')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fermer la session' })).toBeNull()
    expect(screen.queryByText(/Panneau démo/)).toBeNull()
  })

  it('closes the session when the Member asks to', async () => {
    const user = userEvent.setup()
    render(
      <AppLayout session={{ id: 'demo-lea', name: 'Léa' }} currentRoute="groups">
        <p>Contenu</p>
      </AppLayout>
    )

    await user.click(screen.getAllByRole('button', { name: 'Fermer la session' })[0])

    expect(authClient.signOut).toHaveBeenCalled()
  })
})
