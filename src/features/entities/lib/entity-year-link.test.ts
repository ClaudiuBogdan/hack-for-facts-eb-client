import { describe, expect, it } from 'vitest'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import { entityYearSearch } from './entity-year-link'

/** A link from a figure of one year to the institution's page opens that year (owner's 2026 default, 6 Dec 2026). */
describe('entityYearSearch', () => {
  it('opens the year the figure is for, keeping the language', () => {
    expect(entityYearSearch('2025')({ lang: 'en', view: 'table' })).toEqual({ lang: 'en', year: 2025 })
    expect(entityYearSearch(2024)({})).toEqual({ year: 2024 })
  })

  it('links the default year to the bare address', () => {
    expect(entityYearSearch(DEFAULT_SELECTED_YEAR)({ lang: 'en' })).toEqual({ lang: 'en' })
    expect(entityYearSearch(String(DEFAULT_SELECTED_YEAR))({})).toEqual({})
  })

  it('names no year when the figure is not for one', () => {
    expect(entityYearSearch(null)({})).toEqual({})
    expect(entityYearSearch(undefined)({ lang: 'ro' })).toEqual({ lang: 'ro' })
    expect(entityYearSearch('2025-Q3')({})).toEqual({})
  })
})
