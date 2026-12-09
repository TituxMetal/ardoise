/** @vitest-environment happy-dom */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { authClient } from '../api'
import { SessionForms } from './SessionForms'

vi.mock('../api', () => ({
  authClient: {
    signUp: { email: vi.fn(async () => ({ data: null, error: null })) },
    signIn: { email: vi.fn(async () => ({ data: null, error: null })) }
  }
}))

// The demo switch is the barrel's other export, so the mocked module keeps it.
vi.mock('~features/demo', async importOriginal => ({
  ...(await importOriginal<object>()),
  demoClient: { status: vi.fn(async () => null) }
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const signUpTab = () => screen.getByRole('tab', { name: 'Inscription' })
const signInTab = () => screen.getByRole('tab', { name: 'Connexion' })
const signUpForm = () =>
  screen.getByRole('heading', { name: 'Créer un compte' }).closest('form') as HTMLFormElement

/** Registration is only offered once `/demo/status` has said this is not a demo. */
const foundRegistration = () => screen.findByRole('tab', { name: 'Inscription' })
const signInForm = () =>
  screen.getByRole('heading', { name: 'Ouvrir une session' }).closest('form') as HTMLFormElement

describe('SessionForms', () => {
  it('offers sign-in only, with no registration path, on a demo instance', async () => {
    const client = {
      status: async () => ({ accounts: [], groups: [], lastResetAt: null }),
      switch: async () => {},
      reset: async () => ({
        refused: false as const,
        status: { accounts: [], groups: [], lastResetAt: null }
      })
    }

    render(<SessionForms client={client} />)

    expect(await screen.findByRole('heading', { name: 'Ouvrir une session' })).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Inscription' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Créer un compte' })).toBeNull()
  })

  it('offers one click per Demo account to a visitor who has not signed in', async () => {
    const switchTo = vi.fn(async () => {})
    const client = {
      status: async () => ({
        accounts: [{ id: 'lea-demo', name: 'Léa', balance: 1000, groupIds: [] }],
        groups: [],
        lastResetAt: null
      }),
      switch: switchTo,
      reset: async () => ({
        refused: false as const,
        status: { accounts: [], groups: [], lastResetAt: null }
      })
    }
    // The switch reloads the page it is on; spying keeps the test off the network.
    const assign = vi.spyOn(window.location, 'assign')
    const user = userEvent.setup()

    render(<SessionForms client={client} />)

    await user.click(await screen.findByRole('button', { name: 'Devenir Léa' }))
    expect(switchTo).toHaveBeenCalledExactlyOnceWith('lea-demo')
    expect(assign).toHaveBeenCalled()
    assign.mockRestore()
  })

  it('shows the sign-up form by default and offers the sign-in tab', async () => {
    render(<SessionForms />)
    await foundRegistration()

    expect(signUpTab().getAttribute('aria-selected')).toBe('true')
    expect(signInTab().getAttribute('aria-selected')).toBe('false')
    expect(screen.getByRole('heading', { name: 'Créer un compte' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Ouvrir une session' })).toBeNull()
  })

  it('switches to the sign-in form when its tab is selected', async () => {
    const user = userEvent.setup()
    render(<SessionForms />)
    await foundRegistration()

    await user.click(signInTab())

    expect(signInTab().getAttribute('aria-selected')).toBe('true')
    expect(signUpTab().getAttribute('aria-selected')).toBe('false')
    expect(screen.getByRole('heading', { name: 'Ouvrir une session' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Créer un compte' })).toBeNull()
  })

  it('offers no registration path while the status route has not answered', () => {
    const client = {
      status: () => new Promise<never>(() => {}),
      switch: async () => {},
      reset: async () => ({
        refused: false as const,
        status: { accounts: [], groups: [], lastResetAt: null }
      })
    }

    render(<SessionForms client={client} />)

    expect(screen.queryByRole('tab', { name: 'Inscription' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Connexion' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Créer un compte' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Ouvrir une session' })).toBeTruthy()
  })

  it('moves focus and selection with the arrow keys and Home/End', async () => {
    const user = userEvent.setup()
    render(<SessionForms />)
    await foundRegistration()

    signUpTab().focus()
    await user.keyboard('{ArrowRight}')
    expect(signInTab().getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(signInTab())
    expect(screen.getByRole('heading', { name: 'Ouvrir une session' })).toBeTruthy()

    await user.keyboard('{ArrowLeft}')
    expect(signUpTab().getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(signUpTab())

    await user.keyboard('{End}')
    expect(signInTab().getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(signInTab())

    await user.keyboard('{Home}')
    expect(signUpTab().getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(signUpTab())
  })

  it('wraps around the tab list with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<SessionForms />)
    await foundRegistration()

    signUpTab().focus()
    await user.keyboard('{ArrowLeft}')
    expect(signInTab().getAttribute('aria-selected')).toBe('true')

    await user.keyboard('{ArrowRight}')
    expect(signUpTab().getAttribute('aria-selected')).toBe('true')
  })

  it('submits the sign-up form to create a User', async () => {
    const user = userEvent.setup()
    render(<SessionForms />)
    await foundRegistration()

    await user.type(within(signUpForm()).getByLabelText('Nom affiché'), 'Léa')
    await user.type(within(signUpForm()).getByLabelText('E-mail'), 'lea@example.com')
    await user.type(within(signUpForm()).getByLabelText('Mot de passe'), 'password1234')
    await user.click(within(signUpForm()).getByRole('button', { name: 'Créer le compte' }))

    expect(authClient.signUp.email).toHaveBeenCalledWith({
      email: 'lea@example.com',
      password: 'password1234',
      name: 'Léa'
    })
  })

  it('submits the sign-in form to open a session', async () => {
    const user = userEvent.setup()
    render(<SessionForms />)
    await foundRegistration()

    await user.click(signInTab())
    await user.type(within(signInForm()).getByLabelText('E-mail'), 'lea@example.com')
    await user.type(within(signInForm()).getByLabelText('Mot de passe'), 'password1234')
    await user.click(within(signInForm()).getByRole('button', { name: 'Ouvrir la session' }))

    expect(authClient.signIn.email).toHaveBeenCalledWith({
      email: 'lea@example.com',
      password: 'password1234'
    })
  })

  it('shows the API error message', async () => {
    vi.mocked(authClient.signUp.email).mockResolvedValue({
      error: { message: 'E-mail déjà utilisé' }
    } as never)
    const user = userEvent.setup()
    render(<SessionForms />)
    await foundRegistration()

    await user.type(within(signUpForm()).getByLabelText('Nom affiché'), 'Léa')
    await user.type(within(signUpForm()).getByLabelText('E-mail'), 'lea@example.com')
    await user.type(within(signUpForm()).getByLabelText('Mot de passe'), 'password1234')
    await user.click(within(signUpForm()).getByRole('button', { name: 'Créer le compte' }))

    expect((await screen.findByRole('alert')).textContent).toBe('E-mail déjà utilisé')
  })
})
