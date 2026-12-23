import { describe, expect, it } from 'vitest'

import { droppedSearchKeys } from '@/lib/route-contract'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import { groupSearchSchema, readGroupView, type GroupView } from './group-search'

const DEFAULTS: GroupView = {
  name: null,
  year: DEFAULT_SELECTED_YEAR,
  periodType: 'YEAR',
  quarter: 'Q1',
  month: '01',
  reportType: 'PRINCIPAL_AGGREGATED',
  measure: 'total',
  mapKey: 'expenses',
  excludeTransfers: false,
}

const view = (search: Record<string, unknown>): GroupView => readGroupView(groupSearchSchema.parse(search))

describe('groupSearchSchema', () => {
  it('reads ?month=10, which the router hands over as a number', () => {
    expect(groupSearchSchema.parse({ month: 10 }).month).toBe('10')
  })

  it.each([
    ['year', { year: 'abc' }],
    ['year', { year: 2024.5 }],
    ['report_type', { report_type: 'x' }],
    ['normalization', { normalization: 'percent_gdp' }],
    ['map', { map: 'nope' }],
    ['transferFilter', { transferFilter: 'x' }],
    ['transferFilter', { transferFilter: 'all' }],
  ])('drops a %s it cannot read without throwing', (_key, search) => {
    expect(() => groupSearchSchema.parse(search)).not.toThrow()
    expect(view(search)).toEqual(DEFAULTS)
  })

  it('reads a name that is not text as no name', () => {
    expect(view({ name: true }).name).toBeNull()
    expect(view({ name: { a: 1 } }).name).toBeNull()
    expect(view({ name: ['x'] }).name).toBeNull()
  })

  it.each([
    ['2024', '2024'],
    ['2e3', '2e3'],
    ['1.50', '1.50'],
    ['true', 'true'],
    ['%222024%22', '2024'],
  ])('reads the address’s ?name=%s as the name %s', (written, name) => {
    expect(view(parseAppSearch(`?name=${written}`)).name).toBe(name)
  })

  // The server redirects when the validated search is written to another address than the one it read.
  it.each(['2e3', '1.50', '2024', 'true'])('writes ?name=%s to the address it was read from', (written) => {
    const read = parseAppSearch(`?name=${written}`)
    expect(stringifyAppSearch(groupSearchSchema.parse(read))).toBe(stringifyAppSearch(read))
  })

  it('keeps a good key beside a bad one', () => {
    const search = { year: 'abc', report_type: 'DETAILED' }
    expect(view(search).reportType).toBe('DETAILED')
    // The router validates through the standard interface.
    const result = groupSearchSchema['~standard'].validate(search)
    if (result instanceof Promise || result.issues) throw new Error('The search did not validate.')
    expect(result.value).toMatchObject({ year: undefined, report_type: 'DETAILED' })
  })

  it.each([
    ['report_type', { report_type: 'SECONDARY_AGGREGATED' }],
    ['report_type', { report_type: 'COMMITMENT_DETAILED' }],
    ['normalization', { normalization: 'percent_gdp' }],
    ['normalization', { normalization: 'per_capita_euro' }],
    ['year', { year: 2024.5 }],
    ['transferFilter', { transferFilter: 'transfers-only' }],
  ])('drops a %s the page does not read, and the route sees it dropped', (key, search) => {
    const parsed = groupSearchSchema.parse(search)
    expect(parsed[key as keyof typeof parsed]).toBeUndefined()
    expect(droppedSearchKeys(groupSearchSchema, search, parsed)).toEqual([key])
  })

  it('reports no dropped key for values the page reads', () => {
    const search = { report_type: 'DETAILED', normalization: 'per_capita', year: 2024 }
    expect(droppedSearchKeys(groupSearchSchema, search, groupSearchSchema.parse(search))).toEqual([])
  })

  it('gives the defaults for an empty search', () => {
    expect(view({})).toEqual(DEFAULTS)
  })
})

describe('readGroupView', () => {
  it('reads every key the page uses', () => {
    expect(
      view({ name: '  Zona   Cluj ', year: 2024, period: 'MONTH', month: '03', quarter: 'Q3', report_type: 'DETAILED', normalization: 'per_capita', map: 'income' }),
    ).toEqual({ name: 'Zona Cluj', year: 2024, periodType: 'MONTH', quarter: 'Q3', month: '03', reportType: 'DETAILED', measure: 'per_capita', mapKey: 'income', excludeTransfers: false })
  })

  it('reads transfers as included without the key, and left out with ?transferFilter=no-transfers', () => {
    expect(view({}).excludeTransfers).toBe(false)
    expect(view({ transferFilter: 'no-transfers' }).excludeTransfers).toBe(true)
  })

  it('shows the default report kind for one the group does not read', () => {
    expect(view({ report_type: 'SECONDARY_AGGREGATED' }).reportType).toBe('PRINCIPAL_AGGREGATED')
  })
})
