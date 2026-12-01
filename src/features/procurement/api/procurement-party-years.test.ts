import { describe, expect, it } from 'vitest'
import { partyYearFields, partyYearsOf } from './procurement-party-years'

describe('partyYearFields', () => {
  it('reads one side’s distinct parties per year since 2019, through SEAP’s cutoff', () => {
    expect(partyYearFields({ alias: 'firmsByYear', scope: { authorityCui: '4364446' }, measure: 'distinctSuppliers', latest: 2025, partThrough: '2026-10' })).toEqual([
      {
        alias: 'firmsByYear',
        kind: 'series',
        scope: { authorityCui: '4364446', grain: 'direct_acquisition', from: '2019-01', to: '2026-10' },
        args: 'bucket: year, measure: distinctSuppliers',
      },
    ])
    // No cutoff: complete years only, since a distinct count cannot be cut after the read.
    expect(partyYearFields({ alias: 'buyersByYear', scope: { supplierCui: '9813902' }, measure: 'distinctAuthorities', latest: 2025, partThrough: null })[0]?.scope).toEqual({
      supplierCui: '9813902',
      grain: 'direct_acquisition',
      from: '2019-01',
      to: '2025-12',
    })
  })
})

describe('partyYearsOf', () => {
  it('maps the years the series names, oldest first, a year with no figure left out', () => {
    const raw = { firmsByYear: [{ points: [{ bucket: '2020', value: '61' }, { bucket: '2019', value: '50' }, { bucket: '2021', value: null }] }] }
    expect(partyYearsOf(raw, 'firmsByYear')).toEqual([
      { year: 2019, count: 50 },
      { year: 2020, count: 61 },
    ])
  })

  it('is null for no answer or a malformed one: the chart is left out, the profile whole', () => {
    expect(partyYearsOf(null, 'firmsByYear')).toBeNull()
    expect(partyYearsOf({ firmsByYear: 'nonsense' }, 'firmsByYear')).toBeNull()
    expect(partyYearsOf({}, 'firmsByYear')).toEqual([])
  })
})
