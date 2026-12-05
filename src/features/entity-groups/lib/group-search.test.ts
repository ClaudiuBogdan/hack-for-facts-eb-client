import { describe, expect, it } from 'vitest'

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
}

const view = (search: Record<string, unknown>): GroupView => readGroupView(groupSearchSchema.parse(search))

describe('groupSearchSchema', () => {
  it('reads ?month=10, which the router hands over as a number', () => {
    expect(groupSearchSchema.parse({ month: 10 }).month).toBe('10')
  })

  it.each([
    ['year', { year: 'abc' }],
    ['report_type', { report_type: 'x' }],
    ['normalization', { normalization: 'percent_gdp' }],
    ['map', { map: 'nope' }],
  ])('drops a %s it cannot use without throwing', (_key, search) => {
    expect(() => groupSearchSchema.parse(search)).not.toThrow()
    expect(view(search)).toEqual(DEFAULTS)
  })

  it('reads a name that is not text as no name', () => {
    expect(view({ name: true }).name).toBeNull()
    expect(view({ name: { a: 1 } }).name).toBeNull()
    expect(view({ name: ['x'] }).name).toBeNull()
  })

  it('reads a number as a name (the router hands ?name=2024 over as a number)', () => {
    expect(view({ name: 2024 }).name).toBe('2024')
    expect(view({ name: 12 }).name).toBe('12')
  })

  it('keeps a good key beside a bad one', () => {
    const search = { year: 'abc', report_type: 'DETAILED' }
    expect(view(search).reportType).toBe('DETAILED')
    // The router validates through the standard interface.
    const result = groupSearchSchema['~standard'].validate(search)
    if (result instanceof Promise || result.issues) throw new Error('The search did not validate.')
    expect(result.value).toMatchObject({ year: undefined, report_type: 'DETAILED' })
  })

  it('gives the defaults for an empty search', () => {
    expect(view({})).toEqual(DEFAULTS)
  })
})

describe('readGroupView', () => {
  it('reads every key the page uses', () => {
    expect(
      view({ name: '  Zona   Cluj ', year: 2024, period: 'MONTH', month: '03', quarter: 'Q3', report_type: 'DETAILED', normalization: 'per_capita', map: 'income' }),
    ).toEqual({ name: 'Zona Cluj', year: 2024, periodType: 'MONTH', quarter: 'Q3', month: '03', reportType: 'DETAILED', measure: 'per_capita', mapKey: 'income' })
  })

  it('keeps the default report kind for one the group does not read', () => {
    expect(view({ report_type: 'SECONDARY_AGGREGATED' }).reportType).toBe('PRINCIPAL_AGGREGATED')
  })
})
