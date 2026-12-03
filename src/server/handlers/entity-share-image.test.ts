import { readFile } from 'node:fs/promises'
import { isValidCnp } from '@/lib/privacy/cnp'
import * as entityApi from '@/lib/api/entities'
import { shareImages } from '../share-images/service'
import { describe, expect, it, vi } from 'vitest'
import {
  buildEntityShareImageViewModel,
  buildShareImageResponseHeaders,
  formatShareKpiValue,
  handleEntityShareImageRequest,
  parseEntityShareFilterContext,
  resolveEntityShareLocale,
} from './entity-share-image'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'

function makeBaseSnapshot(): EntitySeoSnapshot {
  return {
    cui: '4305857',
    name: 'MUNICIPIUL CLUJ-NAPOCA',
    entityType: 'city_hall',
    defaultReportType: 'DETAILED',
    countyName: 'Cluj',
    population: 286598,
    totalIncome: 1320000000,
    totalExpenses: 1210000000,
    budgetBalance: 110000000,
    filterContext: {
      year: 2025,
      period: 'YEAR',
      normalization: 'total',
      currency: 'RON',
      inflationAdjusted: false,
      showPeriodGrowth: false,
      lang: 'ro',
    },
  }
}

describe('entity-share-image', () => {
  it('formats KPI values for total, per_capita, and % of GDP', () => {
    const totalValue = formatShareKpiValue({
      value: 1500000000,
      normalization: 'total',
      currency: 'RON',
      locale: 'ro',
    })
    expect(totalValue).toContain('RON')

    const perCapitaValue = formatShareKpiValue({
      value: 3200,
      normalization: 'per_capita',
      currency: 'EUR',
      locale: 'en',
    })
    expect(perCapitaValue).toContain('/capita')

    const percentOfGdpValue = formatShareKpiValue({
      value: 5.4,
      normalization: 'percent_gdp',
      currency: 'RON',
      locale: 'ro',
    })
    expect(percentOfGdpValue.endsWith('%')).toBe(true)
  })

  it('falls back to romanian locale when lang and cookie locale are absent', () => {
    const locale = resolveEntityShareLocale({
      lang: undefined,
      cookieLocale: undefined,
    })

    expect(locale).toBe('ro')
  })

  it('builds a graceful view model when optional fields are missing', () => {
    const baseSnapshot = makeBaseSnapshot()
    const snapshotWithoutOptionals: EntitySeoSnapshot = {
      ...baseSnapshot,
      entityType: null,
      countyName: null,
      population: null,
      name: undefined,
      totalIncome: null,
      totalExpenses: null,
      budgetBalance: null,
    }

    const viewModel = buildEntityShareImageViewModel({
      snapshot: snapshotWithoutOptionals,
      locale: 'ro',
      siteUrl: 'https://transparenta.eu',
    })

    expect(viewModel.badge).toBe('Entitate publică')
    expect(viewModel.title).toContain('Entitatea 4305857')
    expect(viewModel.subtitle).toBe('Executie bugetara detaliata')
    expect(viewModel.yearLabel).toBe('2025')
    expect(viewModel.metaItems).toEqual(['CUI 4305857'])
    expect(viewModel.kpis.every((kpi) => kpi.value === 'N/A')).toBe(true)
  })

  it('prefers query report type over entity default report type for subtitle', () => {
    const snapshot: EntitySeoSnapshot = {
      ...makeBaseSnapshot(),
      defaultReportType: 'DETAILED',
      filterContext: {
        ...makeBaseSnapshot().filterContext,
        reportType: 'SECONDARY_AGGREGATED',
      },
    }

    const viewModel = buildEntityShareImageViewModel({
      snapshot,
      locale: 'en',
      siteUrl: 'https://transparenta.eu',
    })

    expect(viewModel.subtitle).toBe('Budget execution secondary')
  })

  it('derives rendered footer links from route policy for both route ids', () => {
    const snapshot = makeBaseSnapshot()

    const entitiesViewModel = buildEntityShareImageViewModel({
      snapshot,
      locale: 'ro',
      siteUrl: 'https://transparenta.eu',
      routeId: 'entities',
    })

    const primarieViewModel = buildEntityShareImageViewModel({
      snapshot,
      locale: 'ro',
      siteUrl: 'https://transparenta.eu',
      routeId: 'primarie',
    })

    expect(entitiesViewModel.footerLink).toBe('https://transparenta.eu/entities/4305857')
    expect(primarieViewModel.footerLink).toBe('https://transparenta.eu/entities/4305857')
  })

  it('uses no-store headers for non-cacheable image responses', () => {
    const noStoreHeaders = buildShareImageResponseHeaders({
      cacheable: false,
    })
    expect(noStoreHeaders['cache-control']).toBe('no-store')
    expect(noStoreHeaders['cdn-cache-control']).toBeUndefined()

    const cacheableHeaders = buildShareImageResponseHeaders({
      cacheable: true,
    })
    expect(cacheableHeaders['cache-control']).toContain('max-age=86400')
    expect(cacheableHeaders['cdn-cache-control']).toContain('max-age=86400')
  })
})

describe('parseEntityShareFilterContext', () => {
  // The card labels and formats with this context. A cached or hand-edited
  // share URL asking for inflation-adjusted USD must resolve to what the
  // native budget API applies, never render RON amounts stamped
  // "inflation adjusted" in dollars.
  it('preserves inflation-adjusted USD for the native entity fetch', () => {
    const context = parseEntityShareFilterContext(
      new URLSearchParams({
        year: '2025',
        period: 'YEAR',
        normalization: 'total',
        currency: 'USD',
        inflation_adjusted: 'true',
      }),
    )

    expect(context.currency).toBe('USD')
    expect(context.inflationAdjusted).toBe(true)
    expect(context.normalization).toBe('total')
  })

  it('keeps supported settings and the euro composites as they were', () => {
    const eur = parseEntityShareFilterContext(
      new URLSearchParams({ year: '2025', period: 'YEAR', normalization: 'total', currency: 'EUR' }),
    )
    expect(eur.currency).toBe('EUR')
    expect(eur.inflationAdjusted).toBe(false)

    const composite = parseEntityShareFilterContext(
      new URLSearchParams({ year: '2025', period: 'YEAR', normalization: 'total_euro', currency: 'USD' }),
    )
    expect(composite.currency).toBe('EUR')
  })
})

it('serves static before lookup or admission for an invalid entity or primărie id', async () => {
  const invalid = '1'.repeat(12) + '0' // expected check digit is 8
  expect(isValidCnp(invalid)).toBe(false)
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue(null)
  const admission = vi.spyOn(shareImages, 'serve')
  const staticBytes = await readFile('public/assets/images/share-image.png')
  try {
    for (const routeId of ['entities', 'primarie'] as const) {
      for (const cui of [invalid, '00', '0', '01234', 'RO1234', 'x']) {
        const request = new Request(`https://example.test/${routeId}/${cui}/share-image.png`)
        const response = await handleEntityShareImageRequest({ request, cui, routeId })
        expect(response.headers.get('cache-control')).toBe('no-store')
        expect(Buffer.from(await response.arrayBuffer()).equals(staticBytes)).toBe(true)
      }
    }
    expect(api).not.toHaveBeenCalled()
    expect(admission).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
  }
})

it('serves a cold custom entity card and shares the Romanian cache entry regardless of the cookie', async () => {
  const cui = '12345678'
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({
    cui, name: 'Direcția de Învățământ și Cercetări', default_report_type: 'DETAILED', totalExpenses: 42000000, totalIncome: 48000000, budgetBalance: 6000000,
  })
  const url = `https://example.test/entities/${cui}/share-image.png?year=2025`
  try {
    const first = await handleEntityShareImageRequest({ request: new Request(url, { headers: { Cookie: 'user-locale=en' } }), cui })
    expect(first.headers.get('cdn-cache-control')).toContain('max-age=86400')
    const bytes = Buffer.from(await first.arrayBuffer())
    const romanian = await handleEntityShareImageRequest({ request: new Request(url + '&lang=ro'), cui })
    expect(Buffer.from(await romanian.arrayBuffer()).equals(bytes)).toBe(true)
    expect(api).toHaveBeenCalledTimes(1)
    const english = await handleEntityShareImageRequest({ request: new Request(url + '&lang=en'), cui })
    expect(english.headers.get('cdn-cache-control')).toContain('max-age=86400')
    expect(Buffer.from(await english.arrayBuffer()).equals(bytes)).toBe(false)
    expect(api).toHaveBeenCalledTimes(2)
  } finally {
    api.mockRestore()
  }
})
