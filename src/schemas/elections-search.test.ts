import { describe, expect, it } from 'vitest'
import { ELECTIONS_ANALYTICS_VIEW_ORDER, ELECTIONS_MAP_BALLOTS, ELECTIONS_REFERENDUMS, MAYORALTY_PAIRS, parseElectionsAnalyticsSearch } from './elections-search'

describe('parseElectionsAnalyticsSearch, the Hartă keys', () => {
  it('accepts only ranked Diferențe editions and ignores a malformed JSON year', () => {
    const year = (an: unknown) => parseElectionsAnalyticsSearch({ tip: 'harta', dupa: 'diferente', an }).an
    expect(year({ toString: '2024' })).toBeUndefined()
    expect([2024, '2012', '2004a', '2004b', 2016, '2020'].map(year)).toEqual([2024, 2012, '2004a', '2004b', undefined, undefined])
  })

  it('reads the older elections and a candidate’s place', () => {
    expect(parseElectionsAnalyticsSearch({ tip: 'harta', alegere: 'cj2016', candidat: '3' })).toMatchObject({ alegere: 'cj2016', candidat: 3 })
    expect(parseElectionsAnalyticsSearch({ tip: 'harta', alegere: 'p2025a', candidat: 2 })).toMatchObject({ alegere: 'p2025a', candidat: 2 })
  })

  it('drops a place that is no whole number from 1 to 40', () => {
    for (const candidat of ['0', 'x', '41', '2.5', -1, '']) expect(parseElectionsAnalyticsSearch({ tip: 'harta', candidat }).candidat).toBeUndefined()
  })

  it('returns the candidate key on every view, empty outside Hartă', () => {
    const search = parseElectionsAnalyticsSearch({ tip: 'partide', candidat: '3' })
    expect(search).toHaveProperty('candidat')
    expect(search.candidat).toBeUndefined()
    expect(parseElectionsAnalyticsSearch({})).toHaveProperty('candidat')
  })

  it('lists every election the Putere map switches between, once', () => {
    expect(ELECTIONS_MAP_BALLOTS).toEqual([
      'c2024', 'c2020', 'c2012', 'eu2024', 'eu2019', 'eu2014', 'eu2009', 'eu2007', 'cj2024', 'cj2020', 'cj2016', 'cj2012', 'cj2004', 'lc2024', 'lc2020', 'lc2016', 'lc2012', 'lc2004', 's2024', 's2020', 'm2024', 'm2020', 'm2016', 'm2012', 'm2004b', 'm2004a',
      'p2025b', 'p2025a', 'p2024a', 'p2019b', 'p2019a', 'p2014b', 'p2014a', 'p2000b', 'p2000a',
  'r2019a', 'r2019b', 'r2018', 'r2012', 'r2009a', 'r2009b', 'r2007b', 'r2007a', 'r2003',
    ])
  })
})

describe('parseElectionsAnalyticsSearch, the referendums view', () => {
  it('is the sixth view, with its three sections and its question key', () => {
    expect(ELECTIONS_ANALYTICS_VIEW_ORDER).toEqual(['partide', 'mandate', 'harta', 'prezenta', 'curse', 'referendum'])
    expect(parseElectionsAnalyticsSearch({ tip: 'referendum', dupa: 'harta', referendum: 'r2018' })).toMatchObject({ tip: 'referendum', dupa: 'harta', referendum: 'r2018' })
    expect(parseElectionsAnalyticsSearch({ tip: 'referendum', referendum: 'r2020' }).referendum).toBeUndefined()
    // 1991 is served nationally only: no map, no county turnout, so the address never names it.
    expect(parseElectionsAnalyticsSearch({ tip: 'referendum', dupa: 'prezenta', referendum: 'r1991' }).referendum).toBeUndefined()
    expect(ELECTIONS_REFERENDUMS).toEqual(['r2019a', 'r2019b', 'r2018', 'r2012', 'r2009a', 'r2009b', 'r2007b', 'r2007a', 'r2003', 'r1991'])
  })

  it('drops the question on any other view, the key still returned', () => {
    const elsewhere = parseElectionsAnalyticsSearch({ tip: 'harta', referendum: 'r2018' })
    expect(elsewhere).toHaveProperty('referendum')
    expect(elsewhere.referendum).toBeUndefined()
  })
})

describe('parseElectionsAnalyticsSearch, the Curse year', () => {
  it('keeps a year as the router reads it from the address: a bare number, written back bare', () => {
    expect(parseElectionsAnalyticsSearch({ tip: 'curse', an: 2016 }).an).toBe(2016)
    expect(parseElectionsAnalyticsSearch({ tip: 'curse', an: 2012 }).an).toBe(2012)
    expect(parseElectionsAnalyticsSearch({ tip: 'curse', an: 2003 }).an).toBeUndefined()
  })

  it('reads the Curse year and drops it on unrelated views, every key returned', () => {
    expect(parseElectionsAnalyticsSearch({ tip: 'curse', an: '2012', judet: 'CJ' })).toMatchObject({ tip: 'curse', an: 2012, judet: 'CJ' })
    expect(parseElectionsAnalyticsSearch({ tip: 'curse', an: '2004b' }).an).toBe('2004b')
    expect(parseElectionsAnalyticsSearch({ tip: 'curse', an: '2003' }).an).toBeUndefined()
    const elsewhere = parseElectionsAnalyticsSearch({ tip: 'partide', an: '2012' })
    expect(elsewhere).toHaveProperty('an')
    expect(elsewhere.an).toBeUndefined()
  })
})

it('validates the shared mayoralty pair on Hartă, including links asking for an unavailable comparison', () => {
  const pair = (pereche?: string) => parseElectionsAnalyticsSearch({ tip: 'harta', pereche }).pereche
  // The page applies the default; the search stays as the link wrote it, so a bare link is not redirected.
  expect(pair()).toBeUndefined()
  expect(pair('2004-2012')).toBe('2004-2012')
  expect(pair('2016-2024')).toBe('2016-2024')
  expect(pair('2020-2024')).toBe('2020-2024')
  expect(pair('2016-2020')).toBe('2016-2020')
  expect(pair('2012-2020')).toBe('2012-2020')
  expect(pair('2004-2020')).toBe('2004-2020')
  expect([...MAYORALTY_PAIRS].sort()).toEqual(['2004-2012', '2012-2016', '2016-2020', '2016-2024', '2020-2024'])
  expect(pair('1990-2024')).toBeUndefined()
  expect(parseElectionsAnalyticsSearch({ tip: 'curse', pereche: '2004-2012' }).pereche).toBeUndefined()
})

it('accepts explicit locality modes, keeping bare and unrelated addresses free of defaults', () => {
  expect(parseElectionsAnalyticsSearch({ tip: 'harta', nivel: 'localitati', scrutin: 'r2009b', alegere: 's2020' }))
    .toMatchObject({ nivel: 'localitati', scrutin: 'r2009b', alegere: 's2020' })
  for (const search of [{}, { tip: 'curse', nivel: 'localitati' }, { tip: 'harta', nivel: 'invalid' }]) {
    expect(parseElectionsAnalyticsSearch(search).nivel).toBeUndefined()
  }
})
