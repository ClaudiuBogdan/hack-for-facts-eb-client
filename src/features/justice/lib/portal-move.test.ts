import { describe, expect, it } from 'vitest'
import { comparable, DEFAULT_QUESTION } from './analysis-model'
import { JUSTICE_FIRST_WHOLE_YEAR, JUSTICE_REFERENCE_YEAR } from './hub-years'
import { yearBars } from './judicial-model'
import { incompleteYear } from './portal-move'

describe('the years after the courts began to leave the portal', () => {
  it('are incomplete, 2026 the first, and stay so once they are over', () => {
    expect([2025, 2026, 2027].map(incompleteYear)).toEqual([false, true, true])
  })

  it('are never the year the pages open on, nor compared with another', () => {
    expect(incompleteYear(JUSTICE_REFERENCE_YEAR)).toBe(false)
    expect(comparable({ ...DEFAULT_QUESTION, year: 2025 })).toBe(true)
    expect(comparable({ ...DEFAULT_QUESTION, year: 2026 })).toBe(false)
    expect(comparable({ ...DEFAULT_QUESTION, year: 2027 })).toBe(false)
  })

  it('are drawn apart in the charts, 2026 too when 2027 is the last', () => {
    const bars = yearBars(
      [2025, 2026, 2027].map((year) => ({ key: String(year), count: 9 })),
      { from: 2019, lastYear: 2027, firstWholeYear: JUSTICE_FIRST_WHOLE_YEAR },
    )
    expect(bars.map((bar) => bar.incomplete)).toEqual([false, true, true])
  })
})
