import { describe, expect, it } from 'vitest'
import { ELECTIONS_MAP_BALLOTS, parseElectionsAnalyticsSearch } from './elections-search'

describe('parseElectionsAnalyticsSearch, the Hartă keys', () => {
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
      'c2024', 'c2020', 'c2012', 'eu2024', 'eu2019', 'eu2014', 'eu2009', 'eu2007', 'cj2024', 'cj2020', 'cj2016', 'cj2012', 'cj2004', 'lc2024',
      'p2025b', 'p2025a', 'p2024a', 'p2019b', 'p2019a', 'p2014b', 'p2014a', 'p2000b',
    ])
  })
})
