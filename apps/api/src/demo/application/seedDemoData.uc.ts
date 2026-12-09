import { expenseMutation } from '~/expenses/application'
import type { ExpenseRepository } from '~/expenses/domain'
import type { AuthSignUp } from '~/shared/application'
import { demoDayAt, type DemoRepository } from '../domain'
import { joinGroup, type GroupDto, type SlateView } from '~/groups/application'
import {
  groupCreate,
  groupNameFrom,
  memberOf,
  type Group,
  type GroupRepository
} from '~/groups/domain'
import { paybackMutation } from '~/paybacks/application'
import type { PaybackRepository } from '~/paybacks/domain'
import { serviceMutation } from '~/services/application'
import type { ServiceRepository } from '~/services/domain'
import type { UserRepository } from '~/users/domain'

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

export type DemoSeedOutcome = { seeded: false } | { seeded: true; groups: GroupDto[] }

/**
 * The published demo password. It is public by design and `docs/deployment.md`
 * prints it; the Reset re-hashes it on every run rather than storing a hash.
 */
export const DEMO_PASSWORD = 'ardoise-demo'

/**
 * The Invite secret of the Group with the free seat. It is published in
 * `docs/deployment.md` so a visitor can play the Invite flow live.
 */
export const DEMO_INVITE_SECRET = 'ardoise-demo-invite'

export type DemoAccounts = Record<DemoMember, { id: string; name: string }>

/**
 * The accounts the dataset is written for. A Reset restores each one's name and
 * password, so this table is also the published identity list, not only the seed's
 * input. `mina` is deliberately a Member of no Group: she is the identity a visitor
 * takes into the free seat of `Bureau`.
 */
export const demoAccountSpecs = [
  { key: 'lea', email: 'lea@ardoise.test', name: 'Léa' },
  { key: 'bob', email: 'bob@ardoise.test', name: 'Bob' },
  { key: 'camille', email: 'camille@ardoise.test', name: 'Camille' },
  { key: 'nino', email: 'nino@ardoise.test', name: 'Nino' },
  { key: 'mina', email: 'mina@ardoise.test', name: 'Mina' }
] as const

/** The dataset's vocabulary of identities, read off the list that writes them. */
export type DemoMember = (typeof demoAccountSpecs)[number]['key']

/**
 * One entry per key of the list above, and never a partial table: both callers fill the
 * record from the list they iterate, so a sixth account cannot leave a hole to throw at
 * mid-run. The one cast is the seam between a record built key by key and the tuple of
 * keys TypeScript read off that same list; there is no second declaration left to drift.
 */
export const demoAccountsFrom = async (
  write: (account: (typeof demoAccountSpecs)[number]) => Promise<{ id: string; name: string }>
): Promise<DemoAccounts> => {
  const accounts: Record<string, { id: string; name: string }> = {}
  for (const account of demoAccountSpecs) {
    accounts[account.key] = await write(account)
  }
  return accounts as DemoAccounts
}

type DemoExpense = {
  label: string
  amount: number
  payer: DemoMember
  participants: readonly DemoMember[]
  daysBefore: number
}

type DemoService = {
  label: string
  amount: number
  provider: DemoMember
  participants: readonly DemoMember[]
  daysBefore: number
}

type DemoPayback = {
  debtor: DemoMember
  creditor: DemoMember
  amount: number
  daysBefore: number
}

export type DemoGroupSpec = {
  /** Fixed, so a `/groups/<id>` link survives a Reset. Never a UUID, and nothing checks for one. */
  id: string
  name: string
  inviteSecret: string
  /** The creator first: the seat `groupCreate` makes before anyone joins. */
  members: readonly DemoMember[]
  expenses: readonly DemoExpense[]
  services: readonly DemoService[]
  paybacks: readonly DemoPayback[]
}

/**
 * The four Groups, each earning its place by one invariant: the leftover cents of
 * an equal split, a Payback landing exactly at zero, a Service beside an Expense of
 * the same amount, and a free seat. Memberships cross the Groups — Léa, Bob and
 * Camille share three of them and Nino only two — so that a Balance visibly never
 * crosses one.
 *
 * Amounts are whole cents and every Balance the dataset leaves behind derives from
 * the domain rules; nothing here writes a Balance. `daysBefore` is a distance from
 * the moment the dataset is written at, never a calendar date.
 */
const DEMO_GROUPS: readonly DemoGroupSpec[] = [
  {
    id: 'demo-1-coloc',
    name: 'Coloc',
    inviteSecret: 'ardoise-demo-coloc',
    members: ['lea', 'bob', 'camille'],
    // 10,00 € among three: 3,34 € for the payer and 3,33 € for each of the others.
    expenses: [
      {
        label: 'Courses',
        amount: 1000,
        payer: 'lea',
        participants: ['lea', 'bob', 'camille'],
        daysBefore: 2
      }
    ],
    services: [],
    paybacks: []
  },
  {
    id: 'demo-2-week-end',
    name: 'Week-end',
    inviteSecret: 'ardoise-demo-week-end',
    members: ['lea', 'bob'],
    expenses: [
      { label: 'Gîte', amount: 6000, payer: 'lea', participants: ['lea', 'bob'], daysBefore: 21 },
      { label: 'Train', amount: 2000, payer: 'lea', participants: ['lea', 'bob'], daysBefore: 21 }
    ],
    services: [
      {
        label: 'Ménage',
        amount: 2000,
        provider: 'bob',
        participants: ['lea', 'bob'],
        daysBefore: 22
      }
    ],
    // 30,00 € is exactly what Bob owes after those three rows: the cap, to the cent.
    paybacks: [{ debtor: 'bob', creditor: 'lea', amount: 3000, daysBefore: 20 }]
  },
  {
    id: 'demo-3-anniversaire',
    name: 'Anniversaire',
    inviteSecret: 'ardoise-demo-anniversaire',
    members: ['lea', 'bob', 'camille'],
    expenses: [
      {
        label: 'Salle',
        amount: 3000,
        payer: 'lea',
        participants: ['lea', 'bob', 'camille'],
        daysBefore: 33
      },
      {
        label: 'Boissons',
        amount: 1200,
        payer: 'camille',
        participants: ['lea', 'bob', 'camille'],
        daysBefore: 32
      }
    ],
    // The same amount as `Salle`, and still a different flow: it credits its provider.
    services: [
      {
        label: 'Gâteau',
        amount: 3000,
        provider: 'bob',
        participants: ['lea', 'bob', 'camille'],
        daysBefore: 33
      }
    ],
    // Two partial Paybacks: Camille pays what she owes in two goes, never at the cap.
    paybacks: [
      { debtor: 'camille', creditor: 'lea', amount: 500, daysBefore: 30 },
      { debtor: 'camille', creditor: 'bob', amount: 300, daysBefore: 29 }
    ]
  },
  {
    id: 'demo-4-bureau',
    name: 'Bureau',
    inviteSecret: DEMO_INVITE_SECRET,
    members: ['camille', 'nino'],
    expenses: [
      {
        label: 'Café',
        amount: 3000,
        payer: 'camille',
        participants: ['camille', 'nino'],
        daysBefore: 9
      },
      {
        label: 'Fournitures',
        amount: 1000,
        payer: 'camille',
        participants: ['camille', 'nino'],
        daysBefore: 8
      }
    ],
    services: [
      {
        label: 'Repassage',
        amount: 2000,
        provider: 'nino',
        participants: ['camille', 'nino'],
        daysBefore: 9
      }
    ],
    // A partial Payback: the Group is settled enough to leave a Balance to read, and
    // Nino still owes the rest, so the free seat opens on a Slate with one rule left
    // to play. The Payback landing exactly at zero is `Week-end`, and only there.
    paybacks: [{ debtor: 'nino', creditor: 'camille', amount: 600, daysBefore: 7 }]
  }
]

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
export const createDemoAccounts = (deps: DemoSeedDeps): Promise<DemoAccounts> =>
  demoAccountsFrom(account => createDemoAccount(deps, account))

/**
 * Writes one Group and its Slate through the application's own use cases, so
 * Expense and Service parts and the Balances derive from the domain rules.
 *
 * `groupCreate` mints a random id and a random Invite secret, and the adapter
 * persists both only when it creates the Group, so the fixed id has to sit on the
 * aggregate before its first save. That is what makes `/groups/<id>` and the Invite
 * link survive a Reset.
 *
 * The published Invite secret is the one write that comes last, after the whole
 * Slate: a Group is joinable by its published link only once it is complete, so the
 * secret cannot outlive a run that dies mid-write, and the dataset's own secret
 * becomes that Group's completion signal.
 */
const writeGroup = async (
  deps: DemoDatasetDeps,
  accounts: DemoAccounts,
  spec: DemoGroupSpec
): Promise<GroupDto> => {
  const [creator, ...others] = spec.members
  if (!creator) {
    throw new Error(`the demo Group ${spec.name} needs a creator`)
  }
  const group: Group = groupCreate(
    groupNameFrom(spec.name),
    memberOf(accounts[creator].id, accounts[creator].name),
    // The dataset belongs to the demo, so every Group it writes is a Demo Group
    // by construction: the Reset's delete set needs no separate mark.
    true
  )
  group.id = spec.id
  // The replay owns its ids: a row another write recreated here between the Reset's
  // delete and this write would otherwise keep a seat the dataset never gave it.
  await deps.groups.erase(spec.id)
  await deps.groups.save(group)

  // The seats are taken through the secret the aggregate minted, since the
  // published one does not exist yet.
  for (const other of others) {
    await joinGroup(deps.groups, deps.view)(
      accounts[other].id,
      accounts[other].name,
      group.inviteSecret
    )
  }

  const createExpense = expenseMutation(deps.expenses, deps.view).create
  const createService = serviceMutation(deps.services, deps.view).create
  const createPayback = paybackMutation(deps.paybacks, deps.view).create

  for (const expense of spec.expenses) {
    await createExpense(accounts[expense.payer].id, group.id, {
      label: expense.label,
      day: demoDayAt(deps.now, expense.daysBefore),
      amount: expense.amount,
      payerId: accounts[expense.payer].id,
      participantIds: expense.participants.map(participant => accounts[participant].id)
    })
  }

  for (const service of spec.services) {
    await createService(accounts[service.provider].id, group.id, {
      label: service.label,
      day: demoDayAt(deps.now, service.daysBefore),
      amount: service.amount,
      providerId: accounts[service.provider].id,
      participantIds: service.participants.map(participant => accounts[participant].id)
    })
  }

  // The Paybacks are written last, each read against the Balances the rows above
  // derived, so the cap rule holds every one inside what the Debtor owes.
  for (const payback of spec.paybacks) {
    await createPayback(accounts[payback.debtor].id, group.id, {
      debtorId: accounts[payback.debtor].id,
      creditorId: accounts[payback.creditor].id,
      amount: payback.amount,
      day: demoDayAt(deps.now, payback.daysBefore)
    })
  }

  await deps.groups.publishInviteSecret(group.id, spec.inviteSecret)

  return await deps.view(accounts[creator].id, group.id)
}

/**
 * Writes the demo dataset over Demo accounts that already exist, and answers each
 * Group's Slate read as its creator. The seed calls it after creating the accounts;
 * the Reset calls it after restoring them, which is why the dataset a Reset leaves
 * behind is exactly the one a fresh volume shows.
 */
export const writeDemoDataset = async (
  deps: DemoDatasetDeps,
  accounts: DemoAccounts
): Promise<GroupDto[]> => {
  const groups: GroupDto[] = []
  for (const spec of DEMO_GROUPS) {
    groups.push(await writeGroup(deps, accounts, spec))
  }
  return groups
}

/**
 * Whether the dataset this module defines is already on disk. `writeGroup` publishes
 * each Group's Invite secret after that Group's last row, so a Group's own secret is
 * how that Group says it is whole. Two absences look alike and are not:
 *
 * - a Group row for one of the dataset's ids **without** its published secret was
 *   interrupted mid-write: the secret is the last write, so the row survived a run
 *   that died inside it;
 * - no Group row at all is a Group a visitor removed. Leaving the last seat deletes
 *   the Group through the normal route, and its fixed secret goes with it. Reading
 *   that as an interrupted seed would take the instance down on the next boot, with
 *   the Reset that repairs it unreachable — the exact permanence this feature
 *   exists to remove. So the row, not the secret, decides whether a Group is there
 *   to be finished.
 *
 * It is deliberately not a row count. A visitor may delete the Expenses, Services
 * and Paybacks of a Demo Group — the demo is meant to be cheap to vandalise — and a
 * count would call the instance half-seeded on its next boot. A Group a Demo account
 * creates through the API has a random id and a random secret, so it never matches
 * one of the dataset's ids and is never mistaken for one either.
 */
const datasetIsWritten = async (deps: DemoSeedDeps): Promise<boolean> => {
  for (const spec of DEMO_GROUPS) {
    if (!(await deps.groups.findById(spec.id))) {
      // Deleted by a visitor: nothing is left to be half-written, and the Reset
      // writes it back.
      continue
    }
    if (!(await deps.groups.findByInviteSecret(spec.inviteSecret))) {
      return false
    }
  }
  return true
}

/**
 * Seeds the demo dataset through the application's own use cases over the Prisma
 * adapters. Inert beside real data: it seeds only an empty user table, and the
 * second call on a seeded database changes nothing.
 *
 * A run is not atomic, so a boot that dies partway leaves half a dataset behind.
 * The user table is then no longer empty, which would make every later boot skip
 * silently and serve a permanently half-seeded stack. `datasetIsWritten` is what
 * tells the two apart: a run that stopped before its last Group throws instead of
 * reporting success, and points the operator at the runbook.
 *
 * The mark of a run that began is a Demo account — a row this feature owns — and
 * never a published email: a real User who happens to have registered
 * `lea@ardoise.test` on a normal instance is not evidence of a half-seed, and booting
 * must not fail over it.
 *
 * The empty-table condition explains the asymmetry with the Reset rather than a rule
 * the Reset forgot: a boot fires with nobody in front of the screen, so it has nobody
 * to ask before minting published-password accounts on a volume that already holds
 * Users, while a Reset is a gesture by someone who read the demo panel's
 * blast-radius sentence. Same flag, same accounts; the difference is consent.
 */
export const seedDemoData = async (deps: DemoDatasetDeps): Promise<DemoSeedOutcome> => {
  if ((await deps.users.count()) > 0) {
    // A boot has nobody to ask; only the Reset, pressed on purpose, creates accounts here.
    if (await datasetIsWritten(deps)) {
      return { seeded: false }
    }
    if ((await deps.users.listDemo()).length > 0) {
      throw new Error(
        `The demo dataset is half-seeded: a Demo account exists without the demo Groups. ` +
          'Delete the demo accounts or the volume, then boot again ' +
          '(see docs/deployment.md, "Turn the demo off").'
      )
    }
    return { seeded: false }
  }

  return { seeded: true, groups: await writeDemoDataset(deps, await createDemoAccounts(deps)) }
}
