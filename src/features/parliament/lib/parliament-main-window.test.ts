import { describe, expect, it } from 'vitest'
import { parliamentWindowEnd, parliamentWindowStart } from './parliament-main-window'

describe('parliamentWindowStart', () => {
  it('is today in Bucharest minus twelve months, as a day', () => {
    expect(parliamentWindowStart(new Date('2026-12-10T10:00:00Z'))).toBe('2025-12-10')
  })

  it('counts the day in Bucharest, not in UTC', () => {
    // 22:30 UTC on 9 December is already 10 December in Bucharest.
    expect(parliamentWindowStart(new Date('2026-12-09T22:30:00Z'))).toBe('2025-12-10')
  })

  it('falls back to 28 February when the year before has no 29th', () => {
    expect(parliamentWindowStart(new Date('2028-02-29T10:00:00Z'))).toBe('2027-02-28')
  })

  it('ends on the day it was counted back from', () => {
    expect(parliamentWindowEnd(parliamentWindowStart(new Date('2026-12-26T10:00:00Z')))).toBe('2026-12-26')
  })
})
