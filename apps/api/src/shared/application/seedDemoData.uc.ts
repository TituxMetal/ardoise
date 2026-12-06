import { expenseMutation } from '~/expenses/application'
import type { ExpenseRepository } from '~/expenses/domain'
import type { DemoRepository } from '~/demo/domain'
import { joinGroup, type GroupDto, type SlateView } from '~/groups/application'
import { groupCreate, groupNameFrom, memberOf, type GroupRepository } from '~/groups/domain'
import { paybackMutation } from '~/paybacks/application'
import type { PaybackRepository } from '~/paybacks/domain'
import { serviceMutation } from '~/services/application'
import type { ServiceRepository } from '~/services/domain'
import type { UserRepository } from '~/users/domain'
import type { AuthSignUp } from './auth.port'

export type DemoSeedDeps = {
  signUp: AuthSignUp['signUp']
  users: UserRepository
  groups: GroupRepository
  expenses: ExpenseRepository
  services: ServiceRepository
  paybacks: PaybackRepository
  view: SlateView
  demo: DemoRepository
}

/**
 * The instant the dataset is written at. Demo days follow it, so a Reset moves
 * them and the demo never looks stale; it is an argument rather than a clock read
 * inside the use cases, so a spec decides what "today" is.
 */
export type DemoMoment = { now: Date }

export type DemoDatasetDeps = DemoSeedDeps & DemoMoment

export type DemoSeedOutcome = { seeded: false } | { seeded: true; slate: GroupDto }

/**
 * The published demo password. It is public by design and `docs/deployment.md`
 * prints it; the Reset re-hashes it on every run rather than storing a hash.
 */
export const DEMO_PASSWORD = 'ardoise-demo'
const DEMO_DAY = '2026-01-01'
const DEMO_GROUP_NAME = 'Démo Ardoise'
const DEMO_INVITE_SECRET = 'ardoise-demo-invite'

export type DemoMember = 'lea' | 'bob'
export type DemoAccounts = Record<DemoMember, { id: string; name: string }>

/**
 * The accounts the dataset is written for. A Reset restores each one's name and
 * password, so this table is also the published identity list, not only the seed's
 * input.
 */
export const demoAccounts: readonly { key: DemoMember; email: string; name: string }[] = [
  { key: 'lea', email: 'lea@ardoise.test', name: 'Léa' },
  { key: 'bob', email: 'bob@ardoise.test', name: 'Bob' }
]

const DEMO_EXPENSES = [
  { label: 'Courses', amount: 3000, payer: 'lea', participants: ['lea', 'bob'] },
  { label: 'Essence', amount: 2000, payer: 'bob', participants: ['lea', 'bob'] }
] as const satisfies readonly {
  label: string
  amount: number
  payer: DemoMember
  participants: readonly DemoMember[]
}[]
const DEMO_SERVICE = {
  label: 'Bricolage',
  amount: 2000,
  provider: 'lea',
  participants: ['lea', 'bob']
} as const
const DEMO_PAYBACK = { debtor: 'bob', creditor: 'lea', amount: 500 } as const

/**
 * Creates one Demo account through better-auth, so the stored password hash is a
 * real one, and marks it as a Demo account: the switch admits only those. The seed
 * and the Reset both start here, which is why a Reset never invents an identity.
 */
export const createDemoAccount = async (
  deps: DemoSeedDeps,
  account: { email: string; name: string }
): Promise<{ id: string; name: string }> => {
  const user = await deps.signUp({
    email: account.email,
    name: account.name,
    password: DEMO_PASSWORD
  })
  await deps.demo.markAccount(user.id)
  return { id: user.id, name: user.name }
}

/** Every missing Demo account, marked demo, keyed as the dataset names them. */
export const createDemoAccounts = async (deps: DemoSeedDeps): Promise<DemoAccounts> => {
  const accounts = {} as DemoAccounts
  for (const account of demoAccounts) {
    accounts[account.key] = await createDemoAccount(deps, account)
  }
  return accounts
}

/**
 * Writes the demo dataset over Demo accounts that already exist, through the
 * application's own use cases, so Expense and Service parts and the Balances
 * derive from the domain rules instead of being hand-written. The seed calls it
 * after creating the accounts; the Reset calls it after restoring them.
 */
export const writeDemoDataset = async (
  deps: DemoDatasetDeps,
  accounts: DemoAccounts
): Promise<GroupDto> => {
  const memberIds: Record<DemoMember, string> = {
    lea: accounts.lea.id,
    bob: accounts.bob.id
  }

  // groupCreate mints a random Invite secret, so the fixed one has to sit on the
  // aggregate before its first save: the adapter persists a secret only when it
  // creates the Group. The second Member then joins through the joinGroup use
  // case against that same secret.
  const group = groupCreate(
    groupNameFrom(DEMO_GROUP_NAME),
    memberOf(accounts.lea.id, accounts.lea.name)
  )
  group.inviteSecret = DEMO_INVITE_SECRET
  await deps.groups.save(group)
  await deps.demo.markGroup(group.id)

  await joinGroup(deps.groups, deps.view)(accounts.bob.id, accounts.bob.name, DEMO_INVITE_SECRET)

  const createExpense = expenseMutation(deps.expenses, deps.view).create
  const createService = serviceMutation(deps.services, deps.view).create
  const createPayback = paybackMutation(deps.paybacks, deps.view).create

  for (const expense of DEMO_EXPENSES) {
    await createExpense(memberIds[expense.payer], group.id, {
      label: expense.label,
      day: DEMO_DAY,
      amount: expense.amount,
      payerId: memberIds[expense.payer],
      participantIds: expense.participants.map(participant => memberIds[participant])
    })
  }

  await createService(memberIds[DEMO_SERVICE.provider], group.id, {
    label: DEMO_SERVICE.label,
    day: DEMO_DAY,
    amount: DEMO_SERVICE.amount,
    providerId: memberIds[DEMO_SERVICE.provider],
    participantIds: DEMO_SERVICE.participants.map(participant => memberIds[participant])
  })

  // The Payback is read against the Balances the writes above derived, so the
  // cap rule holds it inside what the Debtor owes and the Creditor is owed.
  await createPayback(memberIds[DEMO_PAYBACK.debtor], group.id, {
    debtorId: memberIds[DEMO_PAYBACK.debtor],
    creditorId: memberIds[DEMO_PAYBACK.creditor],
    amount: DEMO_PAYBACK.amount,
    day: DEMO_DAY
  })

  return await deps.view(accounts.lea.id, group.id)
}

/**
 * Seeds the demo dataset through the application's own use cases over the Prisma
 * adapters. Inert beside real data: it seeds only an empty user table, and the
 * second call on a seeded database changes nothing.
 *
 * A run is not atomic, so a boot that dies partway leaves half a dataset behind.
 * The user table is then no longer empty, which would make every later boot skip
 * silently and serve a permanently half-seeded stack: an existing demo Group is
 * read as a finished run, and a demo account without that Group refuses to start
 * instead of reporting success.
 */
export const seedDemoData = async (deps: DemoDatasetDeps): Promise<DemoSeedOutcome> => {
  if ((await deps.users.count()) > 0) {
    if (await deps.groups.findByInviteSecret(DEMO_INVITE_SECRET)) {
      return { seeded: false }
    }
    if (await deps.users.hasEmail('lea@ardoise.test')) {
      throw new Error(
        'The demo dataset is half-seeded: lea@ardoise.test exists without the ' +
          'Démo Ardoise Group. Reset the volume (see docs/deployment.md, ' +
          '"Remove the demo dataset") and boot again.'
      )
    }
    return { seeded: false }
  }

  return { seeded: true, slate: await writeDemoDataset(deps, await createDemoAccounts(deps)) }
}
