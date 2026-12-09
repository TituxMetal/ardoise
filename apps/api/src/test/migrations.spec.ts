import { describe, expect, it } from 'vite-plus/test'
import { allMigrationsSql, migrationsSql } from './migrations'

describe('allMigrationsSql', () => {
  it('replays the schema of the tables the app uses', () => {
    const sql = allMigrationsSql()

    expect(sql).toContain('CREATE TABLE "user"')
    expect(sql).toContain('RENAME TO "group"')
    expect(sql).toContain('RENAME TO "payback"')
  })

  it('applies a later migration after the table it alters', () => {
    const sql = allMigrationsSql()

    // demo_flags adds a column to "user": replayed out of order it would fail.
    expect(sql.indexOf('CREATE TABLE "user"')).toBeLessThan(
      sql.indexOf('ALTER TABLE "user" ADD COLUMN "isDemo"')
    )
  })
})

describe('migrationsSql', () => {
  it('replays only the named migrations', () => {
    const sql = migrationsSql('20260815130000_session_user')

    expect(sql).toContain('CREATE TABLE "user"')
    expect(sql).not.toContain('isDemo')
  })

  it('keeps the order it was given', () => {
    const sessionThenGroup = migrationsSql(
      '20260815130000_session_user',
      '20260815190000_groupe_membre'
    )

    expect(sessionThenGroup.indexOf('CREATE TABLE "user"')).toBeLessThan(
      sessionThenGroup.indexOf('CREATE TABLE "groupe"')
    )
  })

  it('throws on an unknown migration', () => {
    expect(() => migrationsSql('20990101000000_missing')).toThrow()
  })
})
