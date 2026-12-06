/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { createTestApi, type TestApi } from '~/lib/testApi'
import type { DemoClient, DemoStatus } from '../types'
import { DemoReset } from './DemoReset'

afterEach(cleanup)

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
  return <DemoReset lastResetAt={status.lastResetAt} onReset={setStatus} client={client} />
}

describe('DemoReset', () => {
  it('warns, before the button is pressed, that a Reset erases every Demo Group', async () => {
    render(<Harness client={api.demo} />)

    const warning = await screen.findByText(/efface tous les Groupes de démo/)

    expect(warning.textContent).toContain('et sa place dans ce Groupe')
    expect(screen.getByRole('button', { name: 'Réinitialiser la démo' })).toBeTruthy()
  })

  it('says no Reset has run yet, then resets the demo and shows the fresh age', async () => {
    const user = userEvent.setup()
    render(<Harness client={api.demo} />)
    await screen.findByText('Aucune réinitialisation dans cette session')

    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }))

    expect(await screen.findByText(/Dernière réinitialisation : à l’instant/)).toBeTruthy()
  })

  it('says when to retry when a second press arrives before the button’s interval', async () => {
    const user = userEvent.setup()
    render(<Harness client={api.demo} />)
    await screen.findByRole('button', { name: 'Réinitialiser la démo' })
    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }))
    await screen.findByText(/Dernière réinitialisation/)

    await user.click(screen.getByRole('button', { name: 'Réinitialiser la démo' }))

    await waitFor(() => expect(screen.getByText(/La démo vient d’être réinitialisée/)).toBeTruthy())
    expect(screen.getByText(/Réessayez à /)).toBeTruthy()
  })
})
