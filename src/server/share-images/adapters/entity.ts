import { resolveAppliedNormalization } from '@/lib/normalization'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import { getEntityShareSnapshot } from '@/lib/api/entities'
import { DEFAULT_CURRENCY, DEFAULT_INFLATION_ADJUSTED, parseBooleanParam, parseCurrencyParam, resolveNormalizationSettings, type NormalizationInput } from '@/lib/globalSettings/params'
import { defaultYearRange, DEFAULT_SELECTED_YEAR } from '@/schemas/charts'
import { getInitialFilterState, GqlReportTypeEnum, toExecutionReportType, type GqlReportType } from '@/schemas/reporting'
import { normalizeLocale } from '@/lib/i18n'
import type { EntityShareFilterContext, ShareLocale } from '@/features/entities/seo/entity-share-seo'
import { isPartialYear } from '@/components/entities/partial-year'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { supportsEntityPopulation } from '@/lib/entity-population'
import type { ProfileShareModel } from '../templates/profile'
import { shortMoney, wholeNumber, type ShareCurrency } from '../templates/format'
import type { EntityPageRouteId } from '@/features/entities/page-core/types'

type EntityShareQuery = URLSearchParams

function readQueryString(query: EntityShareQuery, key: string): string | undefined {
  const value = query.get(key)
  if (typeof value === 'string' && value.length > 0) return value
  return undefined
}

function parseYear(rawYear: string | undefined): number {
  const year = Number(rawYear)
  if (!Number.isInteger(year)) return DEFAULT_SELECTED_YEAR
  if (year < defaultYearRange.start || year > defaultYearRange.end) return DEFAULT_SELECTED_YEAR
  return year
}

function parsePeriod(rawPeriod: string | undefined): 'YEAR' | 'MONTH' | 'QUARTER' {
  if (rawPeriod === 'MONTH' || rawPeriod === 'QUARTER' || rawPeriod === 'YEAR') {
    return rawPeriod
  }
  return 'YEAR'
}

function parseMonth(rawMonth: string | undefined): string {
  if (!rawMonth) return '01'
  if (/^\d{1,2}$/.test(rawMonth)) {
    const month = rawMonth.padStart(2, '0')
    if (Number(month) >= 1 && Number(month) <= 12) {
      return month
    }
  }
  return '01'
}

function parseQuarter(rawQuarter: string | undefined): string {
  if (rawQuarter === 'Q1' || rawQuarter === 'Q2' || rawQuarter === 'Q3' || rawQuarter === 'Q4') {
    return rawQuarter
  }
  return 'Q1'
}

function parseNormalization(rawNormalization: string | undefined): NormalizationInput {
  if (
    rawNormalization === 'total' ||
    rawNormalization === 'per_capita' ||
    rawNormalization === 'percent_gdp' ||
    rawNormalization === 'total_euro' ||
    rawNormalization === 'per_capita_euro'
  ) {
    return rawNormalization
  }

  return 'total'
}

function parseReportType(rawType: string | undefined): GqlReportType | undefined {
  const parsedType = GqlReportTypeEnum.safeParse(rawType)
  if (!parsedType.success) return undefined
  return parsedType.data
}

export function parseEntityShareFilterContext(query: EntityShareQuery): EntityShareFilterContext {
  const year = parseYear(readQueryString(query, 'year'))
  const period = parsePeriod(readQueryString(query, 'period'))
  const month = period === 'MONTH' ? parseMonth(readQueryString(query, 'month')) : undefined
  const quarter = period === 'QUARTER' ? parseQuarter(readQueryString(query, 'quarter')) : undefined

  const normalizationRaw = parseNormalization(readQueryString(query, 'normalization'))
  const {
    normalization,
    forcedOverrides: {
      currency: forcedCurrency,
      inflationAdjusted: forcedInflationAdjusted,
    },
  } = resolveNormalizationSettings(normalizationRaw)

  const urlCurrency = parseCurrencyParam(readQueryString(query, 'currency'))
  const urlInflationAdjusted = parseBooleanParam(readQueryString(query, 'inflation_adjusted'))
  const showPeriodGrowth = parseBooleanParam(readQueryString(query, 'show_period_growth')) ?? false

  // The card LABELS and FORMATS with this context, so it must carry what the
  // budget API applies: a cached or
  // hand-edited share URL asking for inflation-adjusted USD must not render
  // nominal RON amounts stamped "inflation adjusted" in dollars.
  const applied = resolveAppliedNormalization({
    normalization,
    currency: forcedCurrency ?? urlCurrency ?? DEFAULT_CURRENCY,
    inflation_adjusted:
      forcedInflationAdjusted ?? urlInflationAdjusted ?? DEFAULT_INFLATION_ADJUSTED,
    show_period_growth: showPeriodGrowth,
  })

  return {
    year,
    period,
    month,
    quarter,
    reportType: parseReportType(readQueryString(query, 'report_type')),
    mainCreditorCui: readQueryString(query, 'main_creditor_cui'),
    normalization,
    currency: applied.currency,
    inflationAdjusted: applied.inflationAdjusted,
    showPeriodGrowth,
    lang: normalizeLocale(readQueryString(query, 'lang')) ?? undefined,
  }
}

const TEXT = {
  ro: {
    section: { entities: 'Instituții publice', primarie: 'Primării' },
    source: 'Ministerul Finanțelor',
    county: (county: string) => `Județul ${county}`,
    people: (count: string) => `${count} locuitori`,
    spent: {
      total: (period: string) => `cheltuieli în ${period}`,
      per_capita: (period: string) => `cheltuieli pe locuitor în ${period}`,
    },
    revenue: { total: 'Venituri', per_capita: 'Venituri pe locuitor' },
    balance: { total: 'Venituri − cheltuieli', per_capita: 'Sold pe locuitor' },
    partial: (year: string) => `${year} (parțial)`,
    inflation: (base: number | null | undefined) => (base ? `ajustat cu inflația, prețuri ${base}` : 'ajustat cu inflația'),
  },
  en: {
    section: { entities: 'Public institutions', primarie: 'City halls' },
    source: 'Ministry of Finance',
    county: (county: string) => `${county} County`,
    people: (count: string) => `${count} residents`,
    spent: {
      total: (period: string) => `spent in ${period}`,
      per_capita: (period: string) => `spent per resident in ${period}`,
    },
    revenue: { total: 'Revenue', per_capita: 'Revenue per resident' },
    balance: { total: 'Revenue − spending', per_capita: 'Balance per resident' },
    partial: (year: string) => `${year} (partial)`,
    inflation: (base: number | null | undefined) => (base ? `inflation adjusted, ${base} prices` : 'inflation adjusted'),
  },
} as const

const CURRENCIES: readonly ShareCurrency[] = ['RON', 'EUR', 'USD']

/**
 * The view's unit: the euro composites are their base views in euros (the currency is already EUR). A share of GDP
 * is no view the entity page keeps (it redirects to totals), so it has none here.
 */
function unitOf(normalization: EntityShareFilterContext['normalization']): 'total' | 'per_capita' | null {
  if (normalization === 'per_capita' || normalization === 'per_capita_euro') return 'per_capita'
  if (normalization === 'total' || normalization === 'total_euro') return 'total'
  return null
}

/** The period as the page labels it: „2025", „2026 (parțial)" by the page's own rule (`isPartialYear`), „2025-03", „2025-Q2". */
function periodText(context: EntityShareFilterContext, latestCompleteYear: number | null | undefined, locale: ShareLocale, now: Date): string {
  if (context.period === 'MONTH') return `${context.year}-${context.month ?? '01'}`
  if (context.period === 'QUARTER') return `${context.year}-${context.quarter ?? 'Q1'}`
  const year = String(context.year)
  return isPartialYear(year, 'YEAR', now, latestCompleteYear) ? TEXT[locale].partial(year) : year
}

/** The territory as the page writes it: „Județul Cluj", and Bucharest as a municipality, not a county. */
function placeText(county: string, locale: ShareLocale): string {
  const name = formatEntityDisplayName(county, locale)
  return /^municipiul\s/iu.test(name) ? name : TEXT[locale].county(name)
}

/** The resident population the page shows: none when the page marks it carried from an older year or provisional. */
function shownPopulation(entity: EntityShareSnapshotData): number | null {
  if (!supportsEntityPopulation(entity)) return null
  const annual = entity.annualPopulation
  if (!annual) return entity.uat.population
  if ((annual.metadata?.carriedCount ?? 0) > 0 || (annual.metadata?.provisionalCount ?? 0) > 0) return null
  return annual.population ?? null
}

/**
 * The entity image's model: the page's selected view and nothing more. The read's totals already carry the view's
 * normalisation and currency, so they are labelled, never recomputed. A view the image cannot state faithfully
 * (no spending, no name, a share of GDP, an unknown currency) gets the static image: `null`. A period-growth view
 * keeps its amounts, as the page does: only its trend switches to growth.
 */
export function entityShareModel({ entity, context, routeId, locale, now = new Date() }: {
  readonly entity: EntityShareSnapshotData
  readonly context: EntityShareFilterContext
  readonly routeId: EntityPageRouteId
  readonly locale: ShareLocale
  readonly now?: Date
}): ProfileShareModel | null {
  const name = entity.name?.trim()
  const currency = CURRENCIES.find((code) => code === context.currency)
  const unit = unitOf(context.normalization)
  if (!name || typeof entity.totalExpenses !== 'number' || !currency || !unit) return null
  const text = TEXT[locale]
  // A per-resident amount under a thousand keeps its two decimals, as the page shows it.
  const amount = (value: number, signed = false) => shortMoney(value, locale, { signed, currency, ...(unit === 'per_capita' ? { small: 1000 } : {}) })
  const period = periodText(context, entity.latestCompleteYear, locale, now)
  const population = shownPopulation(entity)
  const subtitle = [entity.uat?.county_name ? placeText(entity.uat.county_name, locale) : null, population === null ? null : text.people(wholeNumber(population, locale))]
    .filter(Boolean)
    .join(' · ')
  const figures = [
    ...(typeof entity.totalIncome === 'number' ? [{ label: text.revenue[unit], value: amount(entity.totalIncome) }] : []),
    ...(typeof entity.budgetBalance === 'number' ? [{ label: text.balance[unit], value: amount(entity.budgetBalance, true) }] : []),
  ]
  // A year with no price index yet has nominal figures: never stamped as adjusted (as the page does).
  const adjusted = context.inflationAdjusted && entity.notInflationAdjustedYear == null
  return {
    section: text.section[routeId],
    period,
    source: text.source,
    title: formatEntityDisplayName(name, locale),
    ...(subtitle ? { subtitle } : {}),
    headline: { value: amount(entity.totalExpenses), label: text.spent[unit](period), ...(adjusted ? { note: text.inflation(entity.cpiBaseYear) } : {}) },
    figures,
  }
}

type EntityParams = {
  readonly cui: string
  readonly routeId: EntityPageRouteId
  readonly context: EntityShareFilterContext
  readonly siteUrl: string
}

export async function loadEntityCard({ params, locale, signal }: { params: EntityParams; locale: ShareLocale; signal: AbortSignal }): Promise<ProfileShareModel | null> {
  const { cui, context, routeId } = params
  const reportPeriod = getInitialFilterState(context.period, context.year, context.month ?? '01', context.quarter ?? 'Q1')
  const entity = await getEntityShareSnapshot({
    cui, reportPeriod, reportType: toExecutionReportType(context.reportType as GqlReportType | undefined), mainCreditorCui: context.mainCreditorCui,
    normalization: context.normalization, currency: context.currency, inflation_adjusted: context.inflationAdjusted,
    show_period_growth: context.showPeriodGrowth,
  }, { signal })
  if (!entity) return null
  return entityShareModel({ entity, context, routeId, locale })
}
