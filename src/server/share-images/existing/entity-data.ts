import { resolveAppliedNormalization } from '@/lib/normalization'
import entityCategoriesEn from '@/assets/entity-categories-en.json'
import entityCategoriesRo from '@/assets/entity-categories-ro.json'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import { getEntityShareSnapshot } from '@/lib/api/entities'
import { DEFAULT_CURRENCY, DEFAULT_INFLATION_ADJUSTED, parseBooleanParam, parseCurrencyParam, resolveNormalizationSettings, type NormalizationInput } from '@/lib/globalSettings/params'
import { defaultYearRange, DEFAULT_SELECTED_YEAR, type Currency, type Normalization } from '@/schemas/charts'
import { getInitialFilterState, GqlReportTypeEnum, toExecutionReportType, type GqlReportType } from '@/schemas/reporting'
import { normalizeLocale } from '@/lib/i18n'
import type { EntitySeoSnapshot, EntityShareFilterContext, ShareLocale } from '@/features/entities/seo/entity-share-seo'
import { resolveEntityPageRoutePolicy } from '@/features/entities/page-core/seo/entity-page-route-policy'
import type { EntityPageRouteId } from '@/features/entities/page-core/types'

const NUMBER_LOCALE: Record<ShareLocale, string> = {
  ro: 'ro-RO',
  en: 'en-US',
}

const ENTITY_TYPE_LABELS = {
  ro: entityCategoriesRo.categories,
  en: entityCategoriesEn.categories,
} as const

type ShareKpi = {
  readonly label: string
  readonly value: string
  readonly valueColor: string
}

export type EntityShareImageViewModel = {
  readonly badge: string
  readonly title: string
  readonly yearLabel: string
  readonly subtitle: string
  readonly contextLine: string
  readonly metaItems: readonly string[]
  readonly kpis: readonly ShareKpi[]
  readonly footerBrand: string
  readonly footerLink: string
}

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

function getEntityTypeLabel(entityType: string | null | undefined, locale: ShareLocale): string | undefined {
  if (!entityType) return undefined
  const mapped = ENTITY_TYPE_LABELS[locale][entityType as keyof typeof ENTITY_TYPE_LABELS.ro]
  if (mapped) return mapped
  return entityType.split('_').join(' ')
}

function formatCompactNumber(value: number, locale: ShareLocale): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale], {
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)
}

function getNormalizationLabel(normalization: Normalization, locale: ShareLocale): string {
  if (normalization === 'per_capita') {
    return locale === 'en' ? 'Per capita' : 'Per capita'
  }
  if (normalization === 'percent_gdp') {
    return locale === 'en' ? '% of GDP' : '% din PIB'
  }
  return locale === 'en' ? 'Total' : 'Total'
}

function getPeriodLabel(context: EntityShareFilterContext, locale: ShareLocale): string {
  if (context.period === 'MONTH') {
    return locale === 'en'
      ? `Monthly ${context.month}`
      : `Lunar ${context.month}`
  }

  if (context.period === 'QUARTER') {
    return locale === 'en'
      ? `Quarterly ${context.quarter}`
      : `Trimestrial ${context.quarter}`
  }

  return locale === 'en' ? 'Yearly' : 'Anual'
}

function getExecutionSubtitle(params: {
  readonly reportType?: string | null
  readonly locale: ShareLocale
}): string {
  if (params.locale === 'en') {
    if (params.reportType === 'DETAILED' || params.reportType === 'COMMITMENT_DETAILED') {
      return 'Budget execution detailed'
    }
    if (params.reportType === 'SECONDARY_AGGREGATED' || params.reportType === 'COMMITMENT_SECONDARY_AGGREGATED') {
      return 'Budget execution secondary'
    }
    return 'Budget execution aggregated'
  }

  if (params.reportType === 'DETAILED' || params.reportType === 'COMMITMENT_DETAILED') {
    return 'Executie bugetara detaliata'
  }
  if (params.reportType === 'SECONDARY_AGGREGATED' || params.reportType === 'COMMITMENT_SECONDARY_AGGREGATED') {
    return 'Executie bugetara secundara'
  }
  return 'Executie bugetara agregata'
}

export function resolveEntityShareLocale(params: {
  readonly lang?: string | null
  readonly cookieLocale?: string | null
}): ShareLocale {
  const queryLocale = normalizeLocale(params.lang)
  if (queryLocale) return queryLocale

  const cookieLocale = normalizeLocale(params.cookieLocale)
  if (cookieLocale) return cookieLocale

  return 'ro'
}

export function formatShareKpiValue(params: {
  readonly value?: number | null
  readonly normalization: Normalization
  readonly currency: Currency
  readonly locale: ShareLocale
}): string {
  if (typeof params.value !== 'number' || Number.isNaN(params.value)) {
    return 'N/A'
  }

  if (params.normalization === 'percent_gdp') {
    const percentValue = new Intl.NumberFormat(NUMBER_LOCALE[params.locale], {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(params.value)
    return `${percentValue}%`
  }

  const formattedCurrency = new Intl.NumberFormat(NUMBER_LOCALE[params.locale], {
    style: 'currency',
    currency: params.currency,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(params.value)

  if (params.normalization === 'per_capita') {
    return params.locale === 'en'
      ? `${formattedCurrency}/capita`
      : `${formattedCurrency}/cap de locuitor`
  }

  return formattedCurrency
}

function buildContextLine(context: EntityShareFilterContext, locale: ShareLocale): string {
  const periodLabel = getPeriodLabel(context, locale)
  const normalizationLabel = getNormalizationLabel(context.normalization, locale)
  const base = `${normalizationLabel} • ${periodLabel}`

  const flags: string[] = []
  if (context.inflationAdjusted) {
    flags.push(locale === 'en' ? 'inflation adjusted' : 'ajustat cu inflația')
  }
  if (context.showPeriodGrowth) {
    flags.push(locale === 'en' ? 'period growth' : 'creștere perioadă')
  }

  if (flags.length === 0) return base
  return `${base} • ${flags.join(' • ')}`
}

export function buildEntityShareImageViewModel(params: {
  readonly snapshot: EntitySeoSnapshot
  readonly locale: ShareLocale
  readonly siteUrl: string
  readonly routeId?: EntityPageRouteId
}): EntityShareImageViewModel {
  const { snapshot, locale, siteUrl } = params
  const routePolicy = resolveEntityPageRoutePolicy({
    routeId: params.routeId ?? 'entities',
    cui: snapshot.cui,
  })

  const fallbackName = locale === 'en'
    ? `Entity ${snapshot.cui}`
    : `Entitatea ${snapshot.cui}`

  const title = snapshot.name?.trim() || fallbackName
  const badge = getEntityTypeLabel(snapshot.entityType, locale) ?? (locale === 'en' ? 'Public entity' : 'Entitate publică')

  const metaItems = [
    `CUI ${snapshot.cui}`,
    snapshot.countyName
      ? (locale === 'en' ? `County ${snapshot.countyName}` : `Județ ${snapshot.countyName}`)
      : undefined,
    typeof snapshot.population === 'number'
      ? (locale === 'en'
        ? `Population ${formatCompactNumber(snapshot.population, locale)}`
        : `Populație ${formatCompactNumber(snapshot.population, locale)}`)
      : undefined,
  ].filter((value): value is string => Boolean(value))

  const kpis: ShareKpi[] = [
    {
      label: locale === 'en' ? 'Income' : 'Venituri',
      value: formatShareKpiValue({
        value: snapshot.totalIncome,
        normalization: snapshot.filterContext.normalization,
        currency: snapshot.filterContext.currency,
        locale,
      }),
      valueColor: '#0f172a',
    },
    {
      label: locale === 'en' ? 'Expenses' : 'Cheltuieli',
      value: formatShareKpiValue({
        value: snapshot.totalExpenses,
        normalization: snapshot.filterContext.normalization,
        currency: snapshot.filterContext.currency,
        locale,
      }),
      valueColor: '#0f172a',
    },
    {
      label: locale === 'en' ? 'Balance' : 'Balanta',
      value: formatShareKpiValue({
        value: snapshot.budgetBalance,
        normalization: snapshot.filterContext.normalization,
        currency: snapshot.filterContext.currency,
        locale,
      }),
      valueColor:
        typeof snapshot.budgetBalance === 'number' && snapshot.budgetBalance < 0
          ? '#dc2626'
          : '#16a34a',
    },
  ]

  return {
    badge,
    title,
    yearLabel: String(snapshot.filterContext.year),
    subtitle: getExecutionSubtitle({
      reportType: snapshot.filterContext.reportType ?? snapshot.defaultReportType,
      locale,
    }),
    contextLine: buildContextLine(snapshot.filterContext, locale),
    metaItems,
    kpis,
    footerBrand: 'Transparenta.eu',
    footerLink: `${siteUrl}${routePolicy.canonicalPathname}`,
  }
}

function buildEntitySeoSnapshot(
  cui: string,
  context: EntityShareFilterContext,
  entity: EntityShareSnapshotData,
): EntitySeoSnapshot {
  return {
    cui,
    name: entity.name,
    entityType: entity.entity_type,
    defaultReportType: entity.default_report_type,
    countyName: entity.uat?.county_name,
    population: entity.uat?.population,
    totalIncome: entity.totalIncome,
    totalExpenses: entity.totalExpenses,
    budgetBalance: entity.budgetBalance,
    // A year with no price index yet has nominal figures: never stamped „ajustat cu inflația".
    filterContext: entity.notInflationAdjustedYear == null ? context : { ...context, inflationAdjusted: false },
  }
}

type EntityParams = {
  readonly cui: string
  readonly routeId: EntityPageRouteId
  readonly context: EntityShareFilterContext
  readonly siteUrl: string
}

export async function loadEntityCard({ params, locale, signal }: { params: EntityParams; locale: ShareLocale; signal: AbortSignal }) {
  const { cui, context, siteUrl, routeId } = params
  const reportPeriod = getInitialFilterState(context.period, context.year, context.month ?? '01', context.quarter ?? 'Q1')
  const entity = await getEntityShareSnapshot({
    cui, reportPeriod, reportType: toExecutionReportType(context.reportType as GqlReportType | undefined), mainCreditorCui: context.mainCreditorCui,
    normalization: context.normalization, currency: context.currency, inflation_adjusted: context.inflationAdjusted,
    show_period_growth: context.showPeriodGrowth,
  }, { signal })
  if (!entity) return null
  return buildEntityShareImageViewModel({ snapshot: buildEntitySeoSnapshot(cui, context, entity), locale, siteUrl, routeId })
}
