import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { amountFromCents, dayReconstitute } from '~/shared/domain'
import { paybackReconstitute } from '../domain'
import { createPrismaClient } from '~/shared/infrastructure'
import { allMigrationsSql } from '~/shared/test'
import { prismaPaybackAdapter } from './prismaPayback.adapter'

const createTestDb = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-payback-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
  sqlite.close()
  return createPrismaClient(url)
}

const payback = paybackReconstitute(
  'p1',
  'g1',
  'u-bob',
  'u-lea',
  dayReconstitute('2026-08-31'),
  amountFromCents(500)
)

describe('prismaPaybackAdapter', () => {
  it('saves a Payback and reads it back', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaPaybackAdapter(prisma)

    await adapter.save(payback)

    expect(await adapter.findById('p1')).toEqual(payback)
  })

  it('returns null for an unknown Payback', async () => {
    const prisma = await createTestDb()
    const adapter = prismaPaybackAdapter(prisma)

    const found = await adapter.findById('missing')

    expect(found).toBeNull()
  })

  it('lists the Paybacks of a Group', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaPaybackAdapter(prisma)
    const second = paybackReconstitute(
      'p2',
      'g1',
      'u-camille',
      'u-lea',
      dayReconstitute('2026-08-31'),
      amountFromCents(300)
    )

    await adapter.save(payback)
    await adapter.save(second)

    expect(await adapter.findByGroupId('g1')).toEqual([payback, second])
  })

  it('lists no Payback for a Group without one', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaPaybackAdapter(prisma)

    const found = await adapter.findByGroupId('g1')

    expect(found).toEqual([])
  })

  it('deletes a Payback', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaPaybackAdapter(prisma)
    await adapter.save(payback)

    await adapter.delete('p1')

    expect(await adapter.findById('p1')).toBeNull()
  })
  it('updates a Payback', async () => {
    const prisma = await createTestDb()
    await prisma.group.create({
      data: { id: 'g1', name: 'Potes de Bob', inviteSecret: 'secret-1' }
    })
    const adapter = prismaPaybackAdapter(prisma)
    await adapter.save(payback)
    const edited = paybackReconstitute(
      'p1',
      'g1',
      'u-lea',
      'u-bob',
      dayReconstitute('2026-08-31'),
      amountFromCents(400)
    )

    await adapter.update(edited)

    expect(await adapter.findById('p1')).toEqual(edited)
  })
})
