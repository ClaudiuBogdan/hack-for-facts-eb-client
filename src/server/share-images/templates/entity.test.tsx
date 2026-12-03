import { describe, expect, it } from 'vitest'
import type { EntityShareFilterContext } from '@/features/entities/seo/entity-share-seo'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import { entityShareModel } from '../existing/entity-data'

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
        { label: 'Venituri − cheltuieli', value: `+308,8${NB}mil.${NB}lei` },
      ],
    })
  })

  it('keeps per-capita values as read, labelled per resident, never divided again', () => {
    const view = model({ totalExpenses: 7214.6, totalIncome: 8163.7, budgetBalance: 949.1 }, { normalization: 'per_capita' })
    expect(view?.headline).toEqual({ value: `7.215${NB}lei`, label: 'cheltuieli pe locuitor în 2025' })
    expect(view?.figures[0]).toEqual({ label: 'Venituri', value: `8.164${NB}lei` })
  })

  it('labels the euro composites as their base views', () => {
    const view = model({ totalExpenses: 1450.2 }, { normalization: 'per_capita_euro', currency: 'EUR' })
    expect(view?.headline).toEqual({ value: `1.450${NB}EUR`, label: 'cheltuieli pe locuitor în 2025' })
    expect(model({}, { normalization: 'total_euro', currency: 'EUR' })?.headline.label).toBe('cheltuieli în 2025')
  })

  it('names the currency of a euro view', () => {
    expect(model({ totalExpenses: 470_000_000 }, { currency: 'EUR' })?.headline.value).toBe(`470,0${NB}mil.${NB}EUR`)
  })

  it('shows a share of GDP as a percentage', () => {
    const view = model({ totalExpenses: 0.1234, totalIncome: 0.1396, budgetBalance: 0.0162 }, { normalization: 'percent_gdp' })
    expect(view?.headline).toEqual({ value: '0,12%', label: 'cheltuieli, % din PIB, în 2025' })
    expect(view?.figures[1]).toEqual({ label: 'Venituri − cheltuieli', value: '+0,02%' })
  })

  it('marks a partial year as the page does', () => {
    const view = model({ latestCompleteYear: 2025 }, { year: 2026 })
    expect(view?.period).toBe('2026 (parțial)')
    expect(view?.headline.label).toBe('cheltuieli în 2026 (parțial)')
  })

  it('shows the population only where the page shows it', () => {
    expect(model({ is_territorial_executive: false })?.subtitle).toBe('Județul Cluj')
  })

  it('serves the static image without spending, without a name, or for a period-growth view', () => {
    expect(model({ totalExpenses: null })).toBeNull()
    expect(model({ name: '  ' })).toBeNull()
    expect(model({}, { showPeriodGrowth: true })).toBeNull()
  })

  it('notes an inflation-adjusted view, but not a year the price index does not reach yet', () => {
    expect(model({}, { inflationAdjusted: true })?.headline.note).toBe('ajustat cu inflația')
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
