import { describe, expect, it } from 'vite-plus/test'
import { demoDayAt } from './demoDay.rule'

describe('demoDayAt', () => {
  it('names the demo moment itself when nothing is subtracted', () => {
    expect(demoDayAt(new Date('2027-03-01T23:30:00.000Z'), 0)).toBe('2027-03-01')
  })

  it('counts whole days back from the demo moment, in UTC', () => {
    expect(demoDayAt(new Date('2027-03-01T23:30:00.000Z'), 2)).toBe('2027-02-27')
  })

  it('crosses a year boundary instead of wrapping', () => {
    expect(demoDayAt(new Date('2027-01-01T08:00:00.000Z'), 3)).toBe('2026-12-29')
  })

  it('keeps the day the moment falls on whatever its time of day', () => {
    expect(demoDayAt(new Date('2027-03-01T00:00:00.000Z'), 1)).toBe('2027-02-28')
    expect(demoDayAt(new Date('2027-03-01T23:59:59.999Z'), 1)).toBe('2027-02-28')
  })
})
