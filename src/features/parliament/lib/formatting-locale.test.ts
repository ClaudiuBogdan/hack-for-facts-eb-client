import { describe, expect, it } from 'vitest'
import { formatSeatSharePercent, formatSyncDate, formatVoteDayLong } from './formatting'

/** The main page is read in English with `lang=en`; every other caller keeps the Romanian default. */
describe('the formatters the main page reads, by language', () => {
  it('prints a vote day in Romanian by default and in English on request', () => {
    expect(formatVoteDayLong('2026-12-03T10:00:00+02:00')).toBe('3 decembrie 2026')
    expect(formatVoteDayLong('2026-12-03T10:00:00+02:00', 'en')).toBe('3 December 2026')
  })

  it('prints the load time in Bucharest time in either language', () => {
    expect(formatSyncDate('2026-12-08T06:00:00Z')).toMatch(/^8 decembrie 2026.*08:00$/u)
    const english = formatSyncDate('2026-12-08T06:00:00Z', 'en')
    expect(english).toMatch(/^8 December 2026.*08:00$/u)
    expect(english).not.toMatch(/decembrie/u)
  })

  it('writes a share’s decimal mark the language’s way', () => {
    expect(formatSeatSharePercent(1, 200)).toBe('0,5%')
    expect(formatSeatSharePercent(1, 200, 'en')).toBe('0.5%')
  })
})
