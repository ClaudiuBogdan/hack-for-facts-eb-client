import { describe, expect, it } from 'vitest'
import { lastQuarterOf, longDay, monthTitle, weekdayAndDay } from './stenograme-dates'

describe('the Stenograme list dates', () => {
  it("prints a day as the API gives it, in the page language, with no shift for the reader's clock", () => {
    expect(monthTitle('2026-11-25', 'ro')).toBe('Noiembrie 2026')
    expect(monthTitle('2026-11', 'en')).toBe('November 2026')
    expect(weekdayAndDay('2026-11-25', 'ro')).toBe('miercuri 25')
    expect(longDay('2026-01-01', 'ro')).toBe('1 ianuarie 2026')
  })

  it('takes the last three months of a past year up to its last day (92 days with both ends)', () => {
    expect(lastQuarterOf(2025, new Date('2026-12-09T10:00:00Z'))).toEqual({ from: '2025-10-01', to: '2025-12-31' })
  })

  it('stops the current year at today, and never leaves the year', () => {
    expect(lastQuarterOf(2026, new Date('2026-12-09T10:00:00Z'))).toEqual({ from: '2026-09-09', to: '2026-12-09' })
    expect(lastQuarterOf(2026, new Date('2026-02-10T10:00:00Z'))).toEqual({ from: '2026-01-01', to: '2026-02-10' })
  })
})
