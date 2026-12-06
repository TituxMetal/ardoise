import { createClient } from '@libsql/client'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'
import { prepareE2eDatabase } from './e2eDatabase'

// vitest runs from the repo root
const migrationsDir = join(process.cwd(), 'apps/api/prisma/migrations')

const withTempDatabase = async (run: (url: string) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'ardoise-e2e-'))
  try {
    await run(`file:${join(dir, 'e2e.db')}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const holdPort = async (): Promise<{ port: number; release: () => Promise<void> }> => {
  const server: Server = createServer()
  await new Promise<void>(resolve => server.listen(0, resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0

  return {
    port,
    release: () =>
      new Promise<void>((resolve, reject) =>
        server.close(error => (error ? reject(error) : resolve()))
      )
  }
}

const mails = async (url: string) => {
  const client = createClient({ url })
  const result = await client.execute('select email from user order by email')
  client.close()
  return result.rows.map(row => row.email)
}

describe('prepareE2eDatabase', () => {
  it('replays the migrations into an empty database', async () => {
    await withTempDatabase(async url => {
      await prepareE2eDatabase({ databaseUrl: url, migrationsDir, suitePorts: [] })

      const client = createClient({ url })
      const tables = await client.execute("select name from sqlite_master where type = 'table'")
      client.close()

      expect(tables.rows.map(row => row.name)).toEqual(
        expect.arrayContaining(['user', 'session', 'group', 'expense'])
      )
    })
  })

  it('refuses to reset the database while a suite port answers', async () => {
    await withTempDatabase(async url => {
      const seeded = createClient({ url })
      await seeded.executeMultiple(
        "create table user (email text); insert into user (email) values ('keeper@example.com');"
      )
      seeded.close()
      const held = await holdPort()

      const attempt = prepareE2eDatabase({
        databaseUrl: url,
        migrationsDir,
        suitePorts: [held.port]
      })
      const refusal = await attempt.catch((error: Error) => error)
      await held.release()

      expect(refusal).toBeInstanceOf(Error)
      expect((refusal as Error).message).toContain('another run may own')
      expect(await mails(url)).toEqual(['keeper@example.com'])
    })
  })

  it('refuses a database URL it cannot resolve to one file', async () => {
    const attempt = prepareE2eDatabase({
      databaseUrl: 'file:./prisma/dev.db',
      migrationsDir,
      suitePorts: []
    })

    await expect(attempt).rejects.toThrow('absolute file: URL')
  })
})
