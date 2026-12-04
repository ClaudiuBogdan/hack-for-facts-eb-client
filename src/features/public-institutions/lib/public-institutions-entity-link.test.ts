import { describe, expect, it } from 'vitest'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import type { AnalyticsFilterType } from '@/schemas/charts'
import { entityLinkSearch, entityLinkUrl, withLanguage } from './public-institutions-entity-link'

const filter = (extra: Partial<AnalyticsFilterType> = {}) => ({ account_category: 'ch', currency: 'RON', inflation_adjusted: false, ...extra }) as AnalyticsFilterType

describe('entityLinkSearch', () => {
  it('opens the institution on the ranking’s year, nothing else when the ranking is the default unit', () => {
    expect(entityLinkSearch({ year: 2024, measure: 'total', filter: filter() }, {})).toEqual({ year: 2024 })
  })

  it('keeps per inhabitant, and leaves % of GDP to the entity page’s default', () => {
    expect(entityLinkSearch({ year: 2024, measure: 'per_capita', filter: filter() }, {})).toEqual({ year: 2024, normalization: 'per_capita' })
    expect(entityLinkSearch({ year: 2024, measure: 'other', filter: filter({ currency: 'EUR' }) }, { currency: 'EUR' })).toEqual({ year: 2024 })
  })

  it('names the currency and the prices only when the ranking’s address does, a euro alias included', () => {
    // The reader's own setting (a cookie both pages read): nothing to carry.
    expect(entityLinkSearch({ year: 2024, measure: 'total', filter: filter({ currency: 'EUR', inflation_adjusted: true }) }, {})).toEqual({ year: 2024 })
    expect(entityLinkSearch({ year: 2024, measure: 'total', filter: filter({ currency: 'EUR' }) }, { currency: 'EUR' })).toEqual({ year: 2024, currency: 'EUR' })
    expect(entityLinkSearch({ year: 2024, measure: 'per_capita', filter: filter({ currency: 'EUR' }) }, { normalization: 'per_capita_euro' })).toEqual({ year: 2024, normalization: 'per_capita', currency: 'EUR' })
    expect(entityLinkSearch({ year: 2024, measure: 'total', filter: filter({ inflation_adjusted: true }) }, { inflation_adjusted: true })).toEqual({ year: 2024, inflation_adjusted: true })
  })

  it('names no year when it is both pages’ default: the bare ranking links to each entity’s bare, canonical address', () => {
    expect(entityLinkSearch({ year: DEFAULT_SELECTED_YEAR, measure: 'total', filter: filter() }, {})).toEqual({})
    expect(entityLinkSearch({ year: DEFAULT_SELECTED_YEAR, measure: 'per_capita', filter: filter() }, {})).toEqual({ normalization: 'per_capita' })
  })

  it('names no year for a span of years or months, nor one outside what the entity page reads', () => {
    expect(entityLinkSearch({ year: null, measure: 'total', filter: filter() }, null)).toEqual({})
    expect(entityLinkSearch({ year: 1990, measure: 'total', filter: filter() }, undefined)).toEqual({})
  })
})

describe('withLanguage / entityLinkUrl', () => {
  it('carries the site’s language and drops the ranking’s own keys', () => {
    expect(withLanguage({ lang: 'en', filter: { account_category: 'vn' }, page: 2 }, { year: 2024 })).toEqual({ lang: 'en', year: 2024 })
    expect(withLanguage({ lang: 'fr' }, { year: 2024 })).toEqual({ year: 2024 })
  })

  it('spells the same link as an absolute address on the site', () => {
    expect(entityLinkUrl({ siteUrl: 'https://transparenta.eu', cui: '4305857', search: { year: 2024, normalization: 'per_capita', currency: 'EUR' }, locale: 'en' })).toBe(
      'https://transparenta.eu/entities/4305857?year=2024&normalization=per_capita&currency=EUR&lang=en',
    )
    expect(entityLinkUrl({ siteUrl: 'https://transparenta.eu', cui: '4305857', search: {}, locale: 'ro' })).toBe('https://transparenta.eu/entities/4305857')
  })
})
