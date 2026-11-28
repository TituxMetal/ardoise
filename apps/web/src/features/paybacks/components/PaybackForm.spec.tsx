/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { applyGroup } from '~features/groups'
import { createTestApi, testUsers, type TestApi } from '~/lib/testApi'
import type { PaybacksClient } from '../types'
import { PaybackForm } from './PaybackForm'

afterEach(cleanup)
afterEach(async () => {
  await api.close()
})

let api: TestApi
beforeEach(async () => {
  api = await createTestApi()
})

const openForm = async () => {
  const client = api.groups(testUsers.lea)
  const group = await client.create('Potes de Bob')
  await api.groups(testUsers.bob).join(group.invite.secret)
  await api.expenses(testUsers.lea).create(group.id, {
    label: 'Pizza',
    day: '2026-08-15',
    amount: 100,
    payerId: 'lea'
  })
  applyGroup(await client.get(group.id))
  return { client, group }
}

const openWithTwoCreditors = async () => {
  const client = api.groups(testUsers.lea)
  const group = await client.create('Potes de Bob')
  await api.groups(testUsers.bob).join(group.invite.secret)
  await api.groups(testUsers.camille).join(group.invite.secret)
  const joined = await client.get(group.id)
  // Léa pays Bob's dinner: Bob owes her 1,00 €.
  await api.expenses(testUsers.lea).create(joined.id, {
    label: 'Pizza',
    day: '2026-08-15',
    amount: 200,
    payerId: 'lea',
    participantIds: ['lea', 'bob']
  })
  // Camille covers a round for Bob: Bob owes her 0,30 €.
  await api.expenses(testUsers.camille).create(joined.id, {
    label: 'Cafés',
    day: '2026-08-16',
    amount: 60,
    payerId: 'camille',
    participantIds: ['camille', 'bob']
  })
  applyGroup(await client.get(group.id))
  return { client, group }
}

const spyClient = (
  real: PaybacksClient
): PaybacksClient & { create: ReturnType<typeof vi.fn> } => ({
  create: vi.fn(async (groupId: string, input: Parameters<PaybacksClient['create']>[1]) =>
    real.create(groupId, input)
  ),
  update: vi.fn(
    async (groupId: string, id: string, input: Parameters<PaybacksClient['update']>[2]) =>
      real.update(groupId, id, input)
  ),
  delete: vi.fn(async (groupId: string, id: string) => real.delete(groupId, id))
})

describe('PaybackForm', () => {
  it('defaults to the debtor with a negative Balance and submits the Amount in cents', async () => {
    const { client, group } = await openForm()
    const spy = spyClient(api.paybacks(testUsers.lea))
    render(<PaybackForm client={spy} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    expect(within(form).getByText('Plafond 0,50 €')).toBeTruthy()
    fireEvent.change(within(form).getByLabelText('Jour'), { target: { value: '2026-08-31' } })
    await user.type(within(form).getByLabelText('Montant'), '0,20')
    await user.click(screen.getByRole('button', { name: 'Constater le Règlement' }))

    await waitFor(() => {
      expect(spy.create).toHaveBeenCalledWith(group.id, {
        debtorId: 'bob',
        creditorId: 'lea',
        amount: 20,
        day: '2026-08-31'
      })
    })
    const next = await client.get(group.id)
    expect(next.paybacks).toHaveLength(1)
  })

  it('shows the API message when the creation fails', async () => {
    await openForm()
    const client: PaybacksClient = {
      create: async () => {
        throw new Error('Groupe introuvable')
      },
      update: async () => {
        throw new Error('Groupe introuvable')
      },
      delete: async () => {
        throw new Error('Groupe introuvable')
      }
    }
    render(<PaybackForm client={client} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    fireEvent.change(within(form).getByLabelText('Jour'), { target: { value: '2026-08-31' } })
    await user.type(within(form).getByLabelText('Montant'), '0,20')
    await user.click(screen.getByRole('button', { name: 'Constater le Règlement' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Groupe introuvable')
  })

  it('rejects an invalid Amount with a French message without calling the API', async () => {
    await openForm()
    const spy = spyClient(api.paybacks(testUsers.lea))
    render(<PaybackForm client={spy} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    fireEvent.change(within(form).getByLabelText('Jour'), { target: { value: '2026-08-31' } })
    await user.click(screen.getByRole('button', { name: 'Constater le Règlement' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Montant > 0 requis')
    expect(spy.create).not.toHaveBeenCalled()
  })

  it('rejects a missing day with a French message without calling the API', async () => {
    await openForm()
    const spy = spyClient(api.paybacks(testUsers.lea))
    render(<PaybackForm client={spy} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    await user.type(within(form).getByLabelText('Montant'), '0,20')
    await user.click(screen.getByRole('button', { name: 'Constater le Règlement' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Jour requis')
    expect(spy.create).not.toHaveBeenCalled()
  })

  it('rejects an Amount above the cap with the French message without calling the API', async () => {
    await openForm()
    const spy = spyClient(api.paybacks(testUsers.lea))
    render(<PaybackForm client={spy} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    await user.type(within(form).getByLabelText('Jour'), '2026-08-31')
    await user.type(within(form).getByLabelText('Montant'), '0,60')
    await user.click(screen.getByRole('button', { name: 'Constater le Règlement' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Montant au-dessus du plafond')
    expect(spy.create).not.toHaveBeenCalled()
  })

  it('rejects an Amount that a selection change makes over-cap without calling the API', async () => {
    await openWithTwoCreditors()
    const spy = spyClient(api.paybacks(testUsers.lea))
    render(<PaybackForm client={spy} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    // Default pair Bob → Léa caps at the 1,00 € Bob owes her.
    expect(within(form).getByText('Plafond 1,00 €')).toBeTruthy()
    await user.type(within(form).getByLabelText('Jour'), '2026-08-31')
    await user.type(within(form).getByLabelText('Montant'), '0,60')
    // Switching the creditor to Camille shrinks the cap to her 0,30 € credit.
    await user.selectOptions(within(form).getByLabelText('Créancier'), 'camille')
    expect(within(form).getByText('Plafond 0,30 €')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Constater le Règlement' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Montant au-dessus du plafond')
    expect(spy.create).not.toHaveBeenCalled()
  })

  it('lets Annuler discard the draft and report the close', async () => {
    await openForm()
    const onCancel = vi.fn()
    render(<PaybackForm client={api.paybacks(testUsers.lea)} onCancel={onCancel} />)

    const user = userEvent.setup()
    const form = screen.getByRole('form', { name: 'Constater un Règlement' })
    fireEvent.change(within(form).getByLabelText('Jour'), { target: { value: '2026-08-31' } })
    await user.type(within(form).getByLabelText('Montant'), '0,20')
    await user.click(screen.getByRole('button', { name: 'Annuler' }))

    expect(onCancel).toHaveBeenCalled()
    expect((within(form).getByLabelText('Montant') as HTMLInputElement).value).toBe('')
    expect((within(form).getByLabelText('Jour') as HTMLInputElement).value).toBe('')
  })
})
