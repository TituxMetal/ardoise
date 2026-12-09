import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps } from '~/createApp'
import { createGroup, joinGroup, type GroupDto } from '~/groups/application'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { allMigrationsSql } from '~/shared/test'
import { seedDemoData } from './seedDemoData.uc'

const NOW = new Date('2027-03-01T10:00:00.000Z')

const createTestSeed = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-seed-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
  sqlite.close()

  const prisma = createPrismaClient(url)
  const deps = {
    ...createApiDeps(prisma),
    signUp: createAuth(prisma).signUp,
    now: NOW
  }
  return { prisma, deps }
}

type TestSeed = Awaited<ReturnType<typeof createTestSeed>>
type Prisma = TestSeed['prisma']

const groupNamed = (groups: GroupDto[], name: string): GroupDto => {
  const found = groups.find(group => group.name === name)
  if (!found) {
    throw new Error(`no seeded Group named ${name}`)
  }
  return found
}

const nameOf = (group: GroupDto, userId: string) =>
  group.members.find(member => member.userId === userId)?.name ?? ''

const balancesNamed = (group: GroupDto) =>
  Object.fromEntries(group.balances.map(balance => [balance.name, balance.amount]))

const idOf = async (prisma: Prisma, email: string) =>
  (await prisma.user.findFirstOrThrow({ where: { email } })).id

describe('seedDemoData', () => {
  it('seeds five Demo accounts and the four Groups that show the rules, in order', async () => {
    const { prisma, deps } = await createTestSeed()

    const outcome = await seedDemoData(deps)

    expect(outcome.seeded).toBe(true)
    if (!outcome.seeded) {
      return
    }
    expect(outcome.groups.map(group => [group.id, group.name, group.members.length])).toEqual([
      ['demo-1-coloc', 'Coloc', 3],
      ['demo-2-week-end', 'Week-end', 2],
      ['demo-3-anniversaire', 'Anniversaire', 3],
      ['demo-4-bureau', 'Bureau', 2]
    ])
    expect(outcome.groups.map(group => group.invite.secret)).toEqual([
      'ardoise-demo-coloc',
      'ardoise-demo-week-end',
      'ardoise-demo-anniversaire',
      'ardoise-demo-invite'
    ])
    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } })
    expect(users.map(user => [user.email, user.name, user.isDemo])).toEqual([
      ['bob@ardoise.test', 'Bob', true],
      ['camille@ardoise.test', 'Camille', true],
      ['lea@ardoise.test', 'Léa', true],
      ['mina@ardoise.test', 'Mina', true],
      ['nino@ardoise.test', 'Nino', true]
    ])
  })

  it('splits 10,00 € into 3,34 / 3,33 / 3,33, and leaves the leftover cent visible', async () => {
    const { deps } = await createTestSeed()
    const outcome = await seedDemoData(deps)
    if (!outcome.seeded) {
      throw new Error('expected the seed to run')
    }

    const coloc = groupNamed(outcome.groups, 'Coloc')
    const courses = coloc.expenses[0]

    expect(coloc.members.map(member => member.name).sort()).toEqual(['Bob', 'Camille', 'Léa'])
    expect([courses?.label, courses?.amount]).toEqual(['Courses', 1000])
    expect(
      Object.fromEntries(
        (courses?.parts ?? []).map(part => [nameOf(coloc, part.userId), part.amount])
      )
    ).toEqual({ Bob: 333, Camille: 333, Léa: 334 })
    expect(balancesNamed(coloc)).toEqual({ Bob: -333, Camille: -333, Léa: 666 })
  })

  it('caps the Payback that lands exactly at zero, and settles the Group', async () => {
    const { deps } = await createTestSeed()
    const outcome = await seedDemoData(deps)
    if (!outcome.seeded) {
      throw new Error('expected the seed to run')
    }

    const weekend = groupNamed(outcome.groups, 'Week-end')

    expect(weekend.paybacks.map(payback => payback.amount)).toEqual([3000])
    expect(balancesNamed(weekend)).toEqual({ Bob: 0, Léa: 0 })
  })

  it('settles exactly one Group at zero, so the cap is shown once and partial Paybacks elsewhere', async () => {
    const { deps } = await createTestSeed()
    const outcome = await seedDemoData(deps)
    if (!outcome.seeded) {
      throw new Error('expected the seed to run')
    }

    const settled = outcome.groups
      .filter(group => group.balances.every(balance => balance.amount === 0))
      .map(group => group.name)
    const bureau = groupNamed(outcome.groups, 'Bureau')

    expect(settled).toEqual(['Week-end'])
    expect(outcome.groups.flatMap(group => group.paybacks)).toHaveLength(4)
    expect(
      bureau.paybacks.map(payback => [nameOf(bureau, payback.debtorId), payback.amount])
    ).toEqual([['Nino', 600]])
    expect(balancesNamed(bureau)).toEqual({ Camille: 400, Nino: -400 })
  })

  it('sets a Service beside an Expense of the same amount, and derives both', async () => {
    const { deps } = await createTestSeed()
    const outcome = await seedDemoData(deps)
    if (!outcome.seeded) {
      throw new Error('expected the seed to run')
    }

    const anniversary = groupNamed(outcome.groups, 'Anniversaire')
    const salle = anniversary.expenses.find(expense => expense.label === 'Salle')
    const cake = anniversary.services.find(service => service.label === 'Gâteau')

    expect([salle?.amount, cake?.amount]).toEqual([3000, 3000])
    expect(salle?.participantIds.sort()).toEqual(cake?.participantIds.sort())
    expect(
      anniversary.paybacks.map(payback => [nameOf(anniversary, payback.debtorId), payback.amount])
    ).toEqual([
      ['Camille', 500],
      ['Camille', 300]
    ])
    expect(balancesNamed(anniversary)).toEqual({ Bob: 300, Camille: -400, Léa: 100 })
  })

  it('leaves one free seat a Demo account that is not yet a Member can take', async () => {
    const { prisma, deps } = await createTestSeed()
    const outcome = await seedDemoData(deps)
    if (!outcome.seeded) {
      throw new Error('expected the seed to run')
    }
    const bureau = groupNamed(outcome.groups, 'Bureau')
    const minaId = await idOf(prisma, 'mina@ardoise.test')

    expect(bureau.members.map(member => member.name)).toEqual(['Camille', 'Nino'])
    expect(bureau.members.map(member => member.userId)).not.toContain(minaId)
    expect(bureau.invite.secret).toBe('ardoise-demo-invite')

    const joined = await joinGroup(deps.groups, deps.view)(minaId, 'Mina', 'ardoise-demo-invite')

    expect(joined.members.map(member => member.name).sort()).toEqual(['Camille', 'Mina', 'Nino'])
  })

  it('dates every seeded row from the moment it is handed, never from a clock inside', async () => {
    const { deps } = await createTestSeed()
    const outcome = await seedDemoData(deps)
    if (!outcome.seeded) {
      throw new Error('expected the seed to run')
    }
    const rows = outcome.groups.flatMap(group => [
      ...group.expenses,
      ...group.services,
      ...group.paybacks
    ])

    expect(rows.map(row => row.day)).toEqual([
      // Coloc: the leftover cents, a couple of days ago.
      '2027-02-27',
      // Week-end: an old trip, settled after it.
      '2027-02-08',
      '2027-02-08',
      '2027-02-07',
      '2027-02-09',
      // Anniversaire: the pair and the two Paybacks that followed it.
      '2027-01-27',
      '2027-01-28',
      '2027-01-27',
      '2027-01-30',
      '2027-01-31',
      // Bureau: the Group still in progress.
      '2027-02-20',
      '2027-02-21',
      '2027-02-20',
      '2027-02-22'
    ])
  })

  it('seeds nothing a second time and leaves the seeded data alone', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)

    const outcome = await seedDemoData(deps)

    expect(outcome).toEqual({ seeded: false })
    expect(await prisma.user.count()).toBe(5)
    expect(await prisma.group.count()).toBe(4)
    expect(await prisma.expense.count()).toBe(7)
    expect(await prisma.service.count()).toBe(3)
    expect(await prisma.payback.count()).toBe(4)
  })

  it('marks every Group it writes as demo', async () => {
    const { prisma, deps } = await createTestSeed()

    await seedDemoData(deps)

    const groups = await prisma.group.findMany({ orderBy: { id: 'asc' } })
    expect(groups.map(group => [group.name, group.isDemo])).toEqual([
      ['Coloc', true],
      ['Week-end', true],
      ['Anniversaire', true],
      ['Bureau', true]
    ])
  })

  it('seeds nothing beside a real User', async () => {
    const { prisma, deps } = await createTestSeed()
    await prisma.user.create({
      data: { id: 'real', name: 'Camille', email: 'camille@example.com' }
    })

    const outcome = await seedDemoData(deps)

    expect(outcome).toEqual({ seeded: false })
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.group.count()).toBe(0)
  })

  it('boots when the accounts are there and every Demo Group was deleted', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)
    // The worst a visitor can do: delete all four Groups. The accounts it does not
    // own survive, so the user table stays non-empty and no Group row is left to be
    // finished. Reading that as an interrupted seed would refuse every later boot,
    // and the Reset is the only door out of it — so the boot wins, and the Reset
    // writes the four Groups back.
    await prisma.group.deleteMany({})

    const outcome = await seedDemoData(deps)

    expect(outcome).toEqual({ seeded: false })
    expect(await prisma.user.count()).toBe(5)
    expect(await prisma.group.count()).toBe(0)
  })

  it('reads a run that died inside its last Group as half-seeded, not as done', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)
    // A boot killed inside the last Group: its row exists, its Slate and its
    // published Invite secret do not. The row it shares with a finished run is
    // why the row could not be the completion signal.
    await prisma.payback.deleteMany({ where: { groupId: 'demo-4-bureau' } })
    await prisma.expense.deleteMany({ where: { groupId: 'demo-4-bureau' } })
    await prisma.service.deleteMany({ where: { groupId: 'demo-4-bureau' } })
    await prisma.group.update({
      where: { id: 'demo-4-bureau' },
      data: { inviteSecret: 'minted-by-groupCreate' }
    })

    await expect(seedDemoData(deps)).rejects.toThrow(
      /half-seeded: a Demo account exists without the demo Groups/
    )
  })

  it('boots as usual when a real User happens to hold a demo address', async () => {
    const { prisma, deps } = await createTestSeed()
    // A normal instance where somebody registered the published demo address: their
    // row is not a Demo account, so it says nothing about a half-written run, and the
    // boot must neither seed beside them nor refuse to start.
    await prisma.user.create({
      data: { id: 'real-lea', email: 'lea@ardoise.test', name: 'Léa' }
    })

    const outcome = await seedDemoData(deps)

    expect(outcome).toEqual({ seeded: false })
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.group.count()).toBe(0)
  })

  it('boots as complete when a visitor has deleted a whole Demo Group', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)
    // The last seat leaving deletes the Group, and its fixed Invite secret with it.
    // A boot that read that absence as an interrupted seed would take the instance
    // down, with the Reset that repairs it unreachable.
    await prisma.group.delete({ where: { id: 'demo-4-bureau' } })

    const outcome = await seedDemoData(deps)

    expect(outcome).toEqual({ seeded: false })
    expect(await prisma.group.count()).toBe(3)
  })

  it('never mistakes a Group a visitor created for one of the dataset', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)
    await prisma.group.delete({ where: { id: 'demo-4-bureau' } })
    // A Demo account may open Groups of its own: a random id and a random secret,
    // neither of which the dataset knows about.
    const minaId = await idOf(prisma, 'mina@ardoise.test')
    const created = await createGroup(deps.groups, deps.view, async () => true)(
      minaId,
      'Mina',
      'Bricolage'
    )
    // The probe must still read the dataset as written.
    const outcome = await seedDemoData(deps)

    expect(created.id).not.toBe('demo-4-bureau')
    expect(outcome).toEqual({ seeded: false })
  })

  it('reads a Group row that never got its published secret as half-written', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)
    // A Group row without its published secret: the secret is the last write, so
    // the run died inside that Group whatever its Slate looks like.
    await prisma.group.update({
      where: { id: 'demo-1-coloc' },
      data: { inviteSecret: 'minted-by-groupCreate' }
    })

    await expect(seedDemoData(deps)).rejects.toThrow(
      /half-seeded: a Demo account exists without the demo Groups/
    )
  })

  it('still calls a dataset complete when a visitor has since emptied one of its Groups', async () => {
    const { prisma, deps } = await createTestSeed()
    await seedDemoData(deps)
    // The demo invites vandalism: a visitor may delete what a Demo Group holds.
    // That is not a half-written run, and a boot must not refuse to start over it.
    await prisma.expense.deleteMany({ where: { groupId: 'demo-4-bureau' } })
    await prisma.payback.deleteMany({ where: { groupId: 'demo-4-bureau' } })

    const outcome = await seedDemoData(deps)

    expect(outcome).toEqual({ seeded: false })
    expect(await prisma.group.count()).toBe(4)
  })
})
