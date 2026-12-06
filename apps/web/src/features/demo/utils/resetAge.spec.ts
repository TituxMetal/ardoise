import { describe, expect, it } from 'vite-plus/test'
import { resetAge } from './resetAge'

const NOW = new Date('2026-12-06T10:00:00.000Z')

describe('resetAge', () => {
  it('says nothing when no Reset has run in this process', () => {
    expect(resetAge(null, NOW)).toBeNull()
  })

  it('reads a fresh Reset as just now', () => {
    expect(resetAge('2026-12-06T09:59:30.000Z', NOW)).toBe('à l’instant')
  })

  it('counts minutes, then hours, then days', () => {
    expect(resetAge('2026-12-06T09:57:00.000Z', NOW)).toBe('il y a 3 min')
    expect(resetAge('2026-12-06T07:00:00.000Z', NOW)).toBe('il y a 3 h')
    expect(resetAge('2026-12-04T10:00:00.000Z', NOW)).toBe('il y a 2 j')
  })
})
