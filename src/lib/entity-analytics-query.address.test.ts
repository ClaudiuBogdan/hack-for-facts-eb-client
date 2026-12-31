import { describe, expect, it } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { defaultEntityAnalyticsFilter, entityAnalyticsAddressWithoutUnread, readEntityAnalyticsAddress } from './entity-analytics-query'

/**
 * The address of the two rankings (`/entity-analytics`, `/public-institutions`), as the router's codec gives it. A value
 * the pages cannot read made the server answer 500 (seen on dev, 31 December 2026): it counts as absent.
 */
const read = (query: string) => parseAppSearch(query) as Record<string, unknown>
const filter = (value: unknown) => `filter=${encodeURIComponent(JSON.stringify(value))}`
const DEFAULTS = { view: 'table', sortOrder: 'desc', page: 1, pageSize: 25, filter: defaultEntityAnalyticsFilter, transferFilter: 'all' }

describe('an address with a value the rankings cannot read', () => {
  it.each([
    ['view=zz', 'view'],
    ['page=abc', 'page'],
    ['pageSize=abc', 'pageSize'],
    ['sortOrder=x', 'sortOrder'],
    ['sortBy=1', 'sortBy'],
    ['transferFilter=zz', 'transferFilter'],
    ['treemapDepth=zz', 'treemapDepth'],
    ['view=', 'view'],
    ['page=1&page=2', 'page'],
    ['filter=abc', 'filter'],
    ['filter=null', 'filter'],
    ['filter=%5B%5D', 'filter'],
    ['filter=%7B%22account_category%22%3A', 'filter'],
    [filter({ account_category: 'zz' }), 'filter'],
  ])('%s: the page opens as without it, and the address is to lose %s alone', (query, key) => {
    const search = read(`?${query}&lang=en&unknown=1`)
    expect(search).toHaveProperty(key)
    expect(readEntityAnalyticsAddress(search)).toEqual(DEFAULTS)
    expect(entityAnalyticsAddressWithoutUnread(search)).toEqual({ lang: 'en', unknown: 1 })
  })

  it('keeps every value it can read beside one it cannot', () => {
    const readable = { account_category: 'vn', county_codes: ['CJ'], report_period: { type: 'YEAR', selection: { interval: { start: '2024', end: '2024' } } } }
    const search = read(`?page=abc&sortBy=total_amount&sortOrder=asc&${filter(readable)}`)
    expect(readEntityAnalyticsAddress(search)).toMatchObject({ page: 1, sortBy: 'total_amount', sortOrder: 'asc', filter: readable })
    expect(entityAnalyticsAddressWithoutUnread(search)).toEqual({ sortBy: 'total_amount', sortOrder: 'asc', filter: readable })
  })

  // Half a filter would be another question under the same heading: every institution of a county, without the one condition nobody could read.
  it('drops a filter as a whole, never the one condition it cannot read', () => {
    const search = read(`?${filter({ county_codes: ['CJ'], normalization: 'zz' })}`)
    expect(readEntityAnalyticsAddress(search).filter).toEqual(defaultEntityAnalyticsFilter)
    expect(entityAnalyticsAddressWithoutUnread(search)).toEqual({})
  })
})

describe('an address the rankings can read', () => {
  it.each(['', '?lang=en', '?page=2&pageSize=50', '?page=0', '?view=line-items&treemapPrimary=ec', `?${filter({ account_category: 'vn' })}`])('stays as it is: %s', (query) => {
    expect(entityAnalyticsAddressWithoutUnread(read(query))).toBeNull()
  })

  it('is written back the same', () => {
    const query = stringifyAppSearch({ page: 2, filter: { account_category: 'vn', normalization: 'per_capita' } })
    expect(readEntityAnalyticsAddress(read(query))).toMatchObject({ page: 2, filter: { account_category: 'vn', normalization: 'per_capita' } })
  })
})
