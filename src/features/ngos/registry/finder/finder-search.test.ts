import { describe, expect, it } from 'vitest'
import { NGO_REGISTRY_SUMMARY } from '@/features/ngos/hub/registry-summary'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { questions } from '../model'
import { holdsFinderKeys, withoutFinderKeys } from './finder-access'
import { asFinderQuery, EMPTY_FILTERS, EMPTY_FINDER, filtersOf, finderAddress, finderCuiOf, finderFilterOf, localityOf, type FinderQuery } from './finder-search'
import { relationsOf, type Relation } from './own-list/own-list'

const { counties } = NGO_REGISTRY_SUMMARY
const RELATIONS = relationsOf({ id: 'one', edition: null, groups: [{ id: 'labc', label: 'Membru', codes: ['12345678'] }, { id: 'ldef', label: 'Partener', codes: [] }] })
const [, PARTNER, NONE] = RELATIONS as [Relation, Relation, Relation]
const FULL: FinderQuery = {
  ...EMPTY_FINDER,
  status: 'registered',
  county: 'CLUJ',
  q: 'verde',
  cui: '12345678',
  neighbours: true,
  locality: 'Turda',
  income: '100k-1m',
  trend: 'rising',
  activity: ['active', 'probably_active'],
  relation: [PARTNER, NONE],
  hideGroups: true,
}

describe('the advanced filters in the address', () => {
  it('come back as they were written, the code without quotes', () => {
    const written = stringifyAppSearch(finderAddress({ lang: 'en', page: 3, by: 'judet' }, FULL))
    expect(written).toContain('cui=12345678&')
    expect(written).toContain('lang=en')
    expect(written).not.toContain('page=')
    // The list's labels stay out of the address.
    expect(written).toContain('relation=ldef%2Cone-none')
    expect(written).not.toContain('Partener')
    const search = parseAppSearch(written)
    expect(filtersOf(search, 'CLUJ', RELATIONS)).toEqual({
      filters: { cui: '12345678', neighbours: true, locality: 'Turda', income: '100k-1m', trend: 'rising', activity: ['active', 'probably_active'], relation: [PARTNER, NONE], hideGroups: true },
      unused: false,
    })
    expect(holdsFinderKeys(search)).toBe(true)
    expect(withoutFinderKeys(search)).toEqual({ lang: 'en', by: 'judet', q: 'verde', county: 'CLUJ', status: 'Inregistrat' })
    // Clearing the filters clears the address of them, and of nothing else.
    expect(finderAddress(search, EMPTY_FINDER)).toEqual({ lang: 'en', by: 'judet' })
  })

  it.each([
    ['a code with too many digits', { cui: Number('1'.repeat(11)) }],
    ['a code that is none', { cui: 'abc' }],
    ['a band outside the list', { income: 'any' }],
    ['a trend outside the list', { trend: 'up' }],
    ['a level outside the list', { activity: 'asleep' }],
    ['digits for a locality', { locality: `Turda ${'2'.repeat(13)}` }],
    ['neighbours without a county', { neighbours: 'yes' }],
    ['a label of another list', { relation: 'lxyz' }],
    ['another word for the groups', { groups: 'shown' }],
  ])('drops %s and says that something was not used', (_case, search) => {
    expect(filtersOf(search, null, RELATIONS)).toEqual({ filters: EMPTY_FILTERS, unused: true })
  })

  it('keeps the levels it knows and says that another was not used', () => {
    expect(filtersOf({ activity: 'active,asleep' }, null, RELATIONS)).toEqual({ filters: { ...EMPTY_FILTERS, activity: ['active'] }, unused: true })
    expect(filtersOf({ utm_source: 'x' }, null, RELATIONS)).toEqual({ filters: EMPTY_FILTERS, unused: false })
  })

  it('reads no relation without a list, and says so', () => {
    expect(filtersOf({ relation: 'ldef,none' }, null, [])).toEqual({ filters: EMPTY_FILTERS, unused: true })
    expect(filtersOf({ relation: 'ldef,lxyz' }, null, RELATIONS)).toEqual({ filters: { ...EMPTY_FILTERS, relation: [PARTNER] }, unused: true })
  })

  it('reads a fiscal code of 2 to 10 digits, with or without RO, and a locality by its letters', () => {
    expect([' RO12345678 ', '0012', '1', '01', '1'.repeat(10), '1'.repeat(11), `0${'1'.repeat(10)}`, 'RO', null].map(finderCuiOf)).toEqual(['12345678', '12', null, null, '1'.repeat(10), null, null, null, null])
    expect(['  Cluj-Napoca ', 'Sectorul 3', '23 August', '300', 'Str. 12345', '', 4].map(localityOf)).toEqual(['Cluj-Napoca', 'Sectorul 3', '23 August', null, null, null, null])
  })
})

describe('the question', () => {
  it('goes to the API with the county’s code, two bounds for a band, and only what is set', () => {
    expect(finderFilterOf(FULL, counties)).toEqual({
      name: { contains: 'verde' },
      cui: { eq: '12345678' },
      countyCode: { eq: 'CJ' },
      locality: { contains: 'Turda' },
      status: { eq: 'Inregistrat' },
      income: { gte: '100000', lte: '999999.99' },
      incomeTrend: { eq: 'rising' },
      activity: { in: ['active', 'probably_active'] },
      relation: { in: ['group_2', 'none'] },
    })
    expect(finderFilterOf(EMPTY_FINDER, counties)).toEqual({})
    expect(finderFilterOf({ ...EMPTY_FINDER, income: 'zero' }, counties)).toEqual({ income: { gte: '0', lte: '0' } })
  })

  it('keeps the filters through a plain change, drops the neighbours with their county, and starts afresh on a ready question', () => {
    expect(asFinderQuery({ ...FULL, category: 'foundation' })).toEqual({ ...FULL, category: 'foundation' })
    expect(asFinderQuery({ ...FULL, county: null }).neighbours).toBe(false)
    const ready = questions()[1]!.query
    expect(asFinderQuery(ready)).toEqual({ ...EMPTY_FINDER, ...ready })
  })
})
