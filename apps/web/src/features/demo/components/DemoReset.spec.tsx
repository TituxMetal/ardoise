/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import type { DemoClient, DemoStatus } from '../types'
import { DemoReset } from './DemoReset'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

let api: TestApi
beforeEach(async () => {
  api = await createTestApi({ demoMode: true })
})
afterEach(async () => {
  await api.close()
})

/**
 * The panel owns the status and hands the age down; this wraps the same wiring so
 * the Reset is driven through the real API without re-rendering the whole shell.
 */
const Harness = ({ client }: { client: DemoClient }) => {
  const [status, setStatus] = useState<DemoStatus | null>(null)
  useEffect(() => {
    void client.status().then(setStatus)
  }, [client])
  if (status === null) {
    return null
  }
  return <DemoReset lastResetAt={status.lastResetAt} client={client} />
}

// A press erases the demo Groups, replays the dataset, clears the demo sessions and
// proves the restored password with one real sign-in, so its answer is not a tick of
// the event loop: under a full suite it can take a second or more. The reads below
// wait for it, and this ceiling is what says how long a write may take.
const resetRoundTrip = { timeout: 5000 }

describe('DemoReset', () => {
  it('warns, before the button is pressed, that a Reset erases every Demo Group', async () => {
    render(<Harness client={api.demo} />)

    const warning = await screen.findByText(/efface tous les Groupes de démo/)

    expect(warning.textContent).toContain('et sa place dans ce Groupe')
    expect(screen.getByRole('button', { name: 'Réinitialiser la démo' })).toBeTruthy()
  })

  it('warns, before the button is pressed, that a Reset signs every demo visitor out', async () => {
    render(<Harness client={api.demo} />)

    const warning = await screen.findByText(/efface tous les Groupes de démo/)

    expect(warning.textContent).toContain('ferme aussi toutes les sessions de démo')
    // The presser is a demo visitor too: the sentence must not read as someone else's
    // problem, since their own tab is the one that lands back on the sign-in card.
    expect(warning.textContent).toContain('y compris celle de la personne qui appuie')
  })

  it('reloads the page after a successful Reset, because the session it held is gone', async () => {
    const user = userEvent.setup()
    // A Reset deletes every demo session, the presser's included: reloading is what
    // replaces a shell painted as signed in with the sign-in card.
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    render(<Harness client={api.demo} />)
    await screen.findByText('Aucune réinitialisation dans cette session')

    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }))

    await waitFor(() => expect(reload).toHaveBeenCalled(), resetRoundTrip)
  })

  it('says when to retry when a second press arrives before the button’s interval', async () => {
    const user = userEvent.setup()
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    render(<Harness client={api.demo} />)
    await screen.findByRole('button', { name: 'Réinitialiser la démo' })
    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }))
    await waitFor(() => expect(reload).toHaveBeenCalled(), resetRoundTrip)
    vi.mocked(reload).mockClear()

    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }))

    await waitFor(
      () => expect(screen.getByText(/La démo vient d’être réinitialisée/)).toBeTruthy(),
      resetRoundTrip
    )
    expect(screen.getByText(/Réessayez à /)).toBeTruthy()
    expect(reload).not.toHaveBeenCalled()
  })
})
