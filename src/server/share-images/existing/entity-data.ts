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
import { percent, shortMoney, wholeNumber, type ShareCurrency } from '../templates/format'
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
      percent_gdp: (period: string) => `cheltuieli, % din PIB, în ${period}`,
    },
    revenue: 'Venituri',
    balance: 'Venituri − cheltuieli',
    partial: (year: string) => `${year} (parțial)`,
    quarter: (quarter: string, year: number) => `T${quarter} ${year}`,
    inflation: 'ajustat cu inflația',
  },
  en: {
    section: { entities: 'Public institutions', primarie: 'City halls' },
    source: 'Ministry of Finance',
    county: (county: string) => `${county} County`,
    people: (count: string) => `${count} residents`,
    spent: {
      total: (period: string) => `spent in ${period}`,
      per_capita: (period: string) => `spent per resident in ${period}`,
      percent_gdp: (period: string) => `spent, % of GDP, in ${period}`,
    },
    revenue: 'Revenue',
    balance: 'Revenue − spending',
    partial: (year: string) => `${year} (partial)`,
    quarter: (quarter: string, year: number) => `Q${quarter} ${year}`,
    inflation: 'inflation adjusted',
  },
} as const

const CURRENCIES: readonly ShareCurrency[] = ['RON', 'EUR', 'USD']

/** The view's unit: the euro composites are their base views in euros (the currency is already EUR). */
function unitOf(normalization: EntityShareFilterContext['normalization']): 'total' | 'per_capita' | 'percent_gdp' {
  if (normalization === 'per_capita' || normalization === 'per_capita_euro') return 'per_capita'
  return normalization === 'percent_gdp' ? 'percent_gdp' : 'total'
}

/** The period as the page names it: a partial year by the page's own rule (`isPartialYear`), a month by its name. */
function periodText(context: EntityShareFilterContext, latestCompleteYear: number | null | undefined, locale: ShareLocale, now: Date): string {
  const text = TEXT[locale]
  if (context.period === 'MONTH') {
    const month = Number(context.month ?? '1')
    const name = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(context.year, month - 1, 1)))
    return `${name} ${context.year}`
  }
  if (context.period === 'QUARTER') return text.quarter((context.quarter ?? 'Q1').slice(1), context.year)
  const year = String(context.year)
  return isPartialYear(year, 'YEAR', now, latestCompleteYear) ? text.partial(year) : year
}

/**
 * The entity image's model: the page's selected view and nothing more. The read's totals already carry the view's
 * normalisation and currency, so they are labelled, never recomputed. A view the image cannot state faithfully
 * (no spending, no name, period growth, an unknown currency) gets the static image: `null`.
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
  if (!name || typeof entity.totalExpenses !== 'number' || context.showPeriodGrowth || !currency) return null
  const text = TEXT[locale]
  const unit = unitOf(context.normalization)
  const amount = (value: number, signed = false) =>
    unit === 'percent_gdp' ? percent(value, locale, { signed }) : shortMoney(value, locale, { signed, currency })
  const period = periodText(context, entity.latestCompleteYear, locale, now)
  const county = entity.uat?.county_name ? text.county(entity.uat.county_name) : null
  const people = supportsEntityPopulation(entity) ? text.people(wholeNumber(entity.uat.population, locale)) : null
  const subtitle = [county, people].filter(Boolean).join(' · ')
  const figures = [
    ...(typeof entity.totalIncome === 'number' ? [{ label: text.revenue, value: amount(entity.totalIncome) }] : []),
    ...(typeof entity.budgetBalance === 'number' ? [{ label: text.balance, value: amount(entity.budgetBalance, true) }] : []),
  ]
  // A year with no price index yet has nominal figures: never stamped as adjusted (as the page does).
  const adjusted = context.inflationAdjusted && entity.notInflationAdjustedYear == null
  return {
    section: text.section[routeId],
    period,
    source: text.source,
    title: formatEntityDisplayName(name, locale),
    ...(subtitle ? { subtitle } : {}),
    headline: { value: amount(entity.totalExpenses), label: text.spent[unit](period), ...(adjusted ? { note: text.inflation } : {}) },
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
