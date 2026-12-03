import { describe, expect, it } from 'vitest'
import type { EntityShareFilterContext } from '@/features/entities/seo/entity-share-seo'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import { entityShareModel } from '../adapters/entity'

const NB = '\u00a0'
const NOW = new Date('2026-12-03T08:00:00Z')

const CONTEXT: EntityShareFilterContext = {
  year: 2025,
  period: 'YEAR',
  normalization: 'total',
  currency: 'RON',
  inflationAdjusted: false,
  showPeriodGrowth: false,
}

const CLUJ: EntityShareSnapshotData = {
  cui: '4305857',
  name: 'MUNICIPIUL CLUJ-NAPOCA',
  default_report_type: 'PRINCIPAL_AGGREGATED',
  entity_type: 'uat',
  is_uat: true,
  is_territorial_executive: true,
  latestCompleteYear: 2025,
  uat: { county_name: 'Cluj', population: 325_408 } as EntityShareSnapshotData['uat'],
  totalIncome: 2_656_460_197.71,
  totalExpenses: 2_347_672_937.67,
  budgetBalance: 308_787_260.04,
  notInflationAdjustedYear: null,
}

const model = (entity: Partial<EntityShareSnapshotData>, context: Partial<EntityShareFilterContext> = {}, locale: 'ro' | 'en' = 'ro', routeId: 'entities' | 'primarie' = 'entities') =>
  entityShareModel({ entity: { ...CLUJ, ...entity }, context: { ...CONTEXT, ...context }, routeId, locale, now: NOW })

describe('entityShareModel: the page\'s selected view, nothing more', () => {
  it('shows a full year in lei as the page does', () => {
    expect(model({})).toEqual({
      section: 'Instituții publice',
      period: '2025',
      source: 'Ministerul Finanțelor',
      title: 'Municipiul Cluj-Napoca',
      subtitle: 'Județul Cluj · 325.408 locuitori',
      headline: { value: `2,35${NB}mld.${NB}lei`, label: 'cheltuieli în 2025' },
      figures: [
        { label: 'Venituri', value: `2,66${NB}mld.${NB}lei` },
        { label: 'Venituri − cheltuieli', value: `+308,79${NB}mil.${NB}lei` },
      ],
    })
  })

  it('keeps per-capita values as read, every figure labelled per resident, never divided again', () => {
    const view = model({ totalExpenses: 7214.6, totalIncome: 8163.7, budgetBalance: 949.1 }, { normalization: 'per_capita' })
    // The page's compact amounts: thousands as „mii", up to two decimals (formatCurrency compact; review of Task 4, #7).
    expect(view?.headline).toEqual({ value: `7,21${NB}mii${NB}lei`, label: 'cheltuieli pe locuitor în 2025' })
    expect(view?.figures).toEqual([{ label: 'Venituri pe locuitor', value: `8,16${NB}mii${NB}lei` }, { label: 'Sold pe locuitor', value: `+949,1${NB}lei` }])
  })

  it('keeps up to two decimals on an amount under a thousand, as the page does (review of Task 3, #6)', () => {
    expect(model({ totalExpenses: 12.6, totalIncome: 12.2, budgetBalance: -0.4 }, { normalization: 'per_capita' })?.headline.value).toBe(`12,6${NB}lei`)
  })

  it('keeps the decimals of a small per-capita amount instead of writing −0', () => {
    expect(model({ totalExpenses: 12.6, totalIncome: 12.2, budgetBalance: -0.4 }, { normalization: 'per_capita' })?.figures[1]?.value).toBe(`−0,4${NB}lei`)
  })

  it('writes millions and thousands with the page\'s compact precision', () => {
    expect(model({ totalExpenses: 123_456_789 })?.headline.value).toBe(`123,46${NB}mil.${NB}lei`)
    expect(model({ totalExpenses: 850_000 })?.headline.value).toBe(`850${NB}mii${NB}lei`)
    // Scaled only past a thousand: 995 stays 995, as the page writes it (final review, #5).
    expect(model({ totalExpenses: 995 }, { normalization: 'per_capita' })?.headline.value).toBe(`995${NB}lei`)
    expect(model({ totalExpenses: 999.999 }, { normalization: 'per_capita' })?.headline.value).toBe(`1${NB}mii${NB}lei`)
    expect(model({ totalExpenses: 7214.6 }, { normalization: 'per_capita' }, 'en')?.headline.value).toBe(`7.21K${NB}RON`)
  })

  it('labels the euro composites as their base views', () => {
    const view = model({ totalExpenses: 1450.2 }, { normalization: 'per_capita_euro', currency: 'EUR' })
    expect(view?.headline).toEqual({ value: `1,45${NB}mii${NB}EUR`, label: 'cheltuieli pe locuitor în 2025' })
    expect(model({}, { normalization: 'total_euro', currency: 'EUR' })?.headline.label).toBe('cheltuieli în 2025')
  })

  it('names the currency of a euro view', () => {
    expect(model({ totalExpenses: 470_000_000 }, { currency: 'EUR' })?.headline.value).toBe(`470${NB}mil.${NB}EUR`)
  })

  it('serves the static image for a share of GDP, which the page itself redirects to totals', () => {
    expect(model({ totalExpenses: 0.1234 }, { normalization: 'percent_gdp' })).toBeNull()
  })

  it('names months and quarters as the page does', () => {
    expect(model({}, { period: 'MONTH', month: '03' })?.period).toBe('2025-03')
    expect(model({}, { period: 'QUARTER', quarter: 'Q2' })?.period).toBe('2025-Q2')
  })

  it('writes Bucharest as the page does, not as a county', () => {
    const view = model({ uat: { county_name: 'MUNICIPIUL BUCUREȘTI', population: 1_716_961 } as EntityShareSnapshotData['uat'] })
    expect(view?.subtitle).toBe('Municipiul București · 1.716.961 locuitori')
  })

  it('leaves out a population the page marks as carried or provisional', () => {
    const annualPopulation = { territoryId: 1, year: 2025, population: 325_408, metadata: { sourceYearMin: 2024, sourceYearMax: 2024, maxCarryAge: 1, carriedCount: 1, provisionalCount: 0, sourceUrl: 'https://example.org' } }
    expect(model({ annualPopulation } as Partial<EntityShareSnapshotData>)?.subtitle).toBe('Județul Cluj')
  })

  it('marks a partial year as the page does', () => {
    const view = model({ latestCompleteYear: 2025 }, { year: 2026 })
    expect(view?.period).toBe('2026 (parțial)')
    expect(view?.headline.label).toBe('cheltuieli în 2026 (parțial)')
  })

  it('shows the population only where the page shows it', () => {
    expect(model({ is_territorial_executive: false })?.subtitle).toBe('Județul Cluj')
  })

  it('serves the static image without spending or without a name', () => {
    expect(model({ totalExpenses: null })).toBeNull()
    expect(model({ name: '  ' })).toBeNull()
  })

  it('shows the amounts on a period-growth view, as the page does (only its trend switches to growth)', () => {
    expect(model({}, { showPeriodGrowth: true })?.headline.value).toBe(`2,35${NB}mld.${NB}lei`)
  })

  it('notes an inflation-adjusted view, but not a year the price index does not reach yet', () => {
    expect(model({ cpiBaseYear: 2025 } as Partial<EntityShareSnapshotData>, { inflationAdjusted: true })?.headline.note).toBe('ajustat cu inflația, prețuri 2025')
    expect(model({ notInflationAdjustedYear: 2025 }, { inflationAdjusted: true })?.headline.note).toBeUndefined()
  })

  it('names a city hall page as such', () => {
    expect(model({}, {}, 'ro', 'primarie')?.section).toBe('Primării')
  })

  it('speaks English only when asked', () => {
    const view = model({}, {}, 'en')
    expect(view?.section).toBe('Public institutions')
    expect(view?.subtitle).toBe('Cluj County · 325,408 residents')
    expect(view?.headline).toEqual({ value: `2.35${NB}bn${NB}RON`, label: 'spent in 2025' })
    expect(view?.figures.map((figure) => figure.label)).toEqual(['Revenue', 'Revenue − spending'])
  })
})
