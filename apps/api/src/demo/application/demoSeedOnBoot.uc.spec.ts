import { createClient } from '@libsql/client'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { createApiDeps } from '~/createApp'
import { defaultDemoSettings } from '~/shared/domain'
import { createAuth, createPrismaClient } from '~/shared/infrastructure'
import { allMigrationsSql } from '~/test/migrations'
import { demoSeedOnBoot, type DemoSeedOnBootDeps } from './demoSeedOnBoot.uc'

// The seed composes the auth adapter the boot composes, demo mode included: its
// closed HTTP doors must not close the account creation the seed runs itself.
const createTestBoot = async (demoMode: boolean) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-boot-'))
  const url = `file:${join(dir, 'test.db')}`
  const sqlite = createClient({ url })
  await sqlite.executeMultiple(allMigrationsSql())
  sqlite.close()

  const prisma = createPrismaClient(url)
  const demoSettings = { ...defaultDemoSettings, demoMode }
  const deps: DemoSeedOnBootDeps = {
    ...createApiDeps(prisma),
    signUp: createAuth(prisma, demoSettings).signUp,
    demoMode,
    now: new Date('2026-12-06T10:00:00.000Z')
  }
  return { prisma, deps }
}

describe('demoSeedOnBoot', () => {
  it('writes nothing on an instance whose flag is off', async () => {
    const { prisma, deps } = await createTestBoot(false)

    const outcome = await demoSeedOnBoot(deps)

    expect(outcome).toEqual({ seeded: false, reason: 'demo-mode-off' })
    expect(await prisma.user.count()).toBe(0)
  })

  it('seeds the demo dataset on a demo instance with an empty user table', async () => {
    const { prisma, deps } = await createTestBoot(true)

    const outcome = await demoSeedOnBoot(deps)

    expect(outcome.seeded).toBe(true)
    expect(await prisma.user.count()).toBe(5)
    expect(
      (await prisma.group.findMany({ orderBy: { id: 'asc' }, select: { id: true } })).map(
        group => group.id
      )
    ).toEqual(['demo-1-coloc', 'demo-2-week-end', 'demo-3-anniversaire', 'demo-4-bureau'])
    expect(
      (await prisma.group.findFirstOrThrow({ where: { id: 'demo-4-bureau' } })).inviteSecret
    ).toBe('ardoise-demo-invite')
  })

  it('leaves a populated instance alone, demo mode or not', async () => {
    const { prisma, deps } = await createTestBoot(true)
    await prisma.user.create({
      data: { id: 'real', name: 'Camille', email: 'camille@example.com' }
    })

    const outcome = await demoSeedOnBoot(deps)

    expect(outcome).toEqual({ seeded: false, reason: 'not-empty' })
    expect(await prisma.user.count()).toBe(1)
  })

  it('seeds only once, so a redeploy keeps the demo a visitor left', async () => {
    const { prisma, deps } = await createTestBoot(true)
    await demoSeedOnBoot(deps)

    const second = await demoSeedOnBoot(deps)

    expect(second).toEqual({ seeded: false, reason: 'not-empty' })
    expect(await prisma.user.count()).toBe(5)
  })
})
