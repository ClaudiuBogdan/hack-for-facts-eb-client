import { describe, expect, it } from 'vitest'
import { DIRECT_COMPARABLE_FROM, SEAP_WHOLE_YEAR, holdsOldPortal } from './direct-years'

describe('direct purchases from 2018 (owner, 25 December 2026)', () => {
  it('starts them in 2018', () => {
    expect(DIRECT_COMPARABLE_FROM).toBe(2018)
  })

  it('knows a span that holds January to March 2018, in months or in years', () => {
    expect(holdsOldPortal('2018', '2018')).toBe(true)
    expect(holdsOldPortal('2018-01', '2026-12')).toBe(true)
    expect(holdsOldPortal('2018-03', '2018-03')).toBe(true)
    expect(holdsOldPortal('2018-01', '2018')).toBe(true)
    expect(holdsOldPortal('2017-01', '2018-01')).toBe(true)
    expect(holdsOldPortal('2018-04', '2018-12')).toBe(false)
    expect(holdsOldPortal('2019', '2019')).toBe(false)
    expect(holdsOldPortal('2016', '2017')).toBe(false)
  })
})

describe('the last whole year of SEAP data (PROC-009)', () => {
  it('is not forgotten: on the real clock, at most one year behind the calendar’s last year', () => {
    expect(new Date().getFullYear() - 1 - SEAP_WHOLE_YEAR).toBeLessThanOrEqual(1)
  })
})
