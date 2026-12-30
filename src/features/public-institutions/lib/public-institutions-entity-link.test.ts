import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { entitySearchSchema } from '@/components/entities/validation'
import { resolveEntitiesEntityRouteAdapter } from '@/features/entities/page-core/route-adapters/entities-entity-route-adapter'
import { hasForcedOverrides } from '@/lib/globalSettings/params'
import { useGlobalSettings } from '@/lib/hooks/useGlobalSettings'
import { entityCiteUrl } from '@/features/entities/lib/entity-cite-url'
import { parseAppSearch } from '@/lib/router-search-codec'
import { USER_CURRENCY_STORAGE_KEY, USER_INFLATION_ADJUSTED_STORAGE_KEY } from '@/lib/user-preferences'
import { DEFAULT_SELECTED_YEAR, defaultYearRange } from '@/schemas/chart-defaults'
import type { AnalyticsFilterType, Currency } from '@/schemas/charts'
import { entityCitationSettings, entityLinkSearch, withLanguage } from './public-institutions-entity-link'
import { DETAILED_REPORT, SECONDARY_REPORT } from './public-institutions-selection'

// The entity page's settings hook reads the address and the router; everything else of the router is its own.
const router = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useSearch: () => router.search,
  useRouter: () => ({ navigate: router.navigate }),
}))

const SITE = 'https://transparenta.eu'

const filter = (extra: Partial<AnalyticsFilterType> = {}) => ({ account_category: 'ch', currency: 'RON', inflation_adjusted: false, ...extra }) as AnalyticsFilterType

type Reader = { readonly currency: Currency; readonly inflationAdjusted: boolean }
const LEI_NOMINAL: Reader = { currency: 'RON', inflationAdjusted: false }
const EURO_ADJUSTED: Reader = { currency: 'EUR', inflationAdjusted: true }

/**
 * An address opened as `/entities/$cui` opens it, by a reader with these stored preferences: the router's own
 * parser, the route's own validation and defaults, then the page's own settings hook (address, then preference).
 * `rewritten`: the page wrote the reader's preference into the address, which is how a bare address changes.
 */
function openEntityAddress(url: string, reader: Reader) {
  const address = new URL(url)
  const raw = parseAppSearch(address.search)
  const validated = entitySearchSchema['~standard'].validate(raw)
  if (validated instanceof Promise || validated.issues) throw new Error('the entity route does not read this address')
  const search = validated.value
  // Each key is one the route's schema names, and none was dropped as unreadable.
  expect(Object.keys(entitySearchSchema.schema().shape)).toEqual(expect.arrayContaining(Object.keys(raw)))
  expect(search).toMatchObject(raw)
  const { normalizedSearch, urlPublicSettings, forcedOverrides } = resolveEntitiesEntityRouteAdapter({ cui: address.pathname.replace('/entities/', ''), search })
  window.localStorage.setItem(USER_CURRENCY_STORAGE_KEY, JSON.stringify(reader.currency))
  window.localStorage.setItem(USER_INFLATION_ADJUSTED_STORAGE_KEY, JSON.stringify(reader.inflationAdjusted))
  router.search = search
  router.navigate.mockClear()
  const { result } = renderHook(() =>
    useGlobalSettings(
      { currency: urlPublicSettings.currency, inflationAdjusted: urlPublicSettings.inflationAdjusted },
      hasForcedOverrides(forcedOverrides) ? forcedOverrides : undefined,
    ),
  )
  return {
    year: normalizedSearch.year,
    period: normalizedSearch.period,
    reportType: normalizedSearch.report_type,
    mainCreditor: normalizedSearch.main_creditor_cui,
    normalization: normalizedSearch.normalization,
    currency: result.current.currency,
    inflationAdjusted: result.current.inflationAdjusted,
    lang: normalizedSearch.lang,
    rewritten: router.navigate.mock.calls.length > 0,
  }
}

afterEach(() => {
  window.localStorage.clear()
})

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

describe('withLanguage', () => {
  it('carries the site’s language and drops the ranking’s own keys', () => {
    expect(withLanguage({ lang: 'en', filter: { account_category: 'vn' }, page: 2 }, { year: 2024 })).toEqual({ lang: 'en', year: 2024 })
    expect(withLanguage({ lang: 'fr' }, { year: 2024 })).toEqual({ year: 2024 })
  })
})

describe('entityCitationSettings: the link an answer cites', () => {
  // The address as the tool writes it.
  const cite = (selection: Parameters<typeof entityCitationSettings>[0], locale: 'ro' | 'en' = 'ro') =>
    entityCiteUrl({ siteUrl: SITE, cui: '4305857', settings: entityCitationSettings(selection), locale })

  it('names every setting in the entity address’s order, the default year and an explicit false included', () => {
    expect(cite({ year: DEFAULT_SELECTED_YEAR, measure: 'total', filter: filter() })).toBe(
      `${SITE}/entities/4305857?year=${DEFAULT_SELECTED_YEAR}&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=RON&inflation_adjusted=false`,
    )
    expect(cite({ year: 2024, measure: 'per_capita', filter: filter({ currency: 'EUR', inflation_adjusted: true, report_type: DETAILED_REPORT }) }, 'en')).toBe(
      `${SITE}/entities/4305857?year=2024&period=YEAR&report_type=DETAILED&normalization=per_capita&currency=EUR&inflation_adjusted=true&lang=en`,
    )
    expect(cite({ year: 2023, measure: 'total', filter: filter({ report_type: SECONDARY_REPORT, currency: 'USD' }) })).toBe(
      `${SITE}/entities/4305857?year=2023&period=YEAR&report_type=SECONDARY_AGGREGATED&normalization=total&currency=USD&inflation_adjusted=false`,
    )
  })

  it('names the main creditor the ranking is under: the institution’s amount is the one under it', () => {
    expect(cite({ year: 2024, measure: 'total', filter: filter({ report_type: DETAILED_REPORT, main_creditor_cui: '4267117' }) })).toBe(
      `${SITE}/entities/4305857?year=2024&period=YEAR&report_type=DETAILED&main_creditor_cui=%224267117%22&normalization=total&currency=RON&inflation_adjusted=false`,
    )
  })

  it('a span of years, months, a year the page does not read, % of GDP: names what the link opens with', () => {
    const opensOnDefaultYear = {
      year: DEFAULT_SELECTED_YEAR,
      period: 'YEAR',
      reportType: 'PRINCIPAL_AGGREGATED',
      normalization: 'total',
      currency: 'RON',
      inflationAdjusted: false,
    }
    expect(entityCitationSettings({ year: null, measure: 'total', filter: filter() })).toEqual(opensOnDefaultYear)
    for (const year of [1990, defaultYearRange.end + 1]) expect(entityCitationSettings({ year, measure: 'total', filter: filter() })).toEqual(opensOnDefaultYear)
    // % of GDP has no entity-page twin: total amounts, in the currency and prices the selection resolved to.
    expect(entityCitationSettings({ year: 2024, measure: 'other', filter: filter({ normalization: 'percent_gdp', currency: 'EUR' }) })).toEqual({
      ...opensOnDefaultYear,
      year: 2024,
      currency: 'EUR',
    })
  })

  it('read in nominal lei: a reader who prefers adjusted euro opens the same settings (the route’s parser, the page’s settings)', () => {
    const opened = openEntityAddress(cite({ year: 2024, measure: 'total', filter: filter() }), EURO_ADJUSTED)

    expect(opened).toEqual({
      year: 2024,
      period: 'YEAR',
      reportType: 'PRINCIPAL_AGGREGATED',
      mainCreditor: undefined,
      normalization: 'total',
      currency: 'RON',
      inflationAdjusted: false,
      lang: undefined,
      rewritten: false,
    })
  })

  it('read in adjusted euro: a reader who prefers nominal lei opens the same settings', () => {
    const opened = openEntityAddress(
      cite({ year: 2024, measure: 'per_capita', filter: filter({ currency: 'EUR', inflation_adjusted: true, report_type: DETAILED_REPORT }) }, 'en'),
      LEI_NOMINAL,
    )

    expect(opened).toEqual({
      year: 2024,
      period: 'YEAR',
      reportType: 'DETAILED',
      mainCreditor: undefined,
      normalization: 'per_capita',
      currency: 'EUR',
      inflationAdjusted: true,
      lang: 'en',
      rewritten: false,
    })
  })

  it('the default year is named, so the address opens the same year after the default moves', () => {
    const opened = openEntityAddress(cite({ year: null, measure: 'total', filter: filter() }), EURO_ADJUSTED)

    expect(parseAppSearch(new URL(cite({ year: null, measure: 'total', filter: filter() })).search)).toMatchObject({ year: DEFAULT_SELECTED_YEAR, period: 'YEAR' })
    expect(opened).toMatchObject({ year: DEFAULT_SELECTED_YEAR, period: 'YEAR', currency: 'RON', inflationAdjusted: false, rewritten: false })
  })

  it('control: the link a person clicks stays bare, and what it opens follows the reader', () => {
    const bare = `${SITE}/entities/4305857?year=2024`
    expect(entityLinkSearch({ year: 2024, measure: 'total', filter: filter() }, {})).toEqual({ year: 2024 })

    expect(openEntityAddress(bare, EURO_ADJUSTED)).toMatchObject({ year: 2024, reportType: undefined, currency: 'EUR', inflationAdjusted: true, rewritten: true })
    expect(openEntityAddress(bare, LEI_NOMINAL)).toMatchObject({ year: 2024, reportType: undefined, currency: 'RON', inflationAdjusted: false, rewritten: false })
  })
})
