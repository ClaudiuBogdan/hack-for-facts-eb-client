import type { EntityFigureSettings } from '@/features/entities/lib/entity-cite-url'
import type { AnalyticsFilterType } from '@/schemas/charts'
import { DEFAULT_SELECTED_YEAR, defaultYearRange } from '@/schemas/chart-defaults'
import { DETAILED_REPORT, SECONDARY_REPORT, type Selection } from './public-institutions-selection'

/**
 * Where a ranking row leads: the institution's own budget page
 * (`/entities/$cui`), keeping the settings that mean the same there. That page
 * shows the institution's whole budget from its own reports, so its figures
 * need not equal the row's amount (a category or other filter, the reporting
 * basis, a non-annual period, % of GDP all differ). Only keys the entity page
 * reads:
 *
 * - `year`: the ranking's one year, unless it is the entity page's own
 *   default (`DEFAULT_SELECTED_YEAR`, the ranking's default too): the bare,
 *   indexed ranking keeps linking to each entity's bare, canonical address.
 *   A span of years or months opens the entity page's default year;
 * - `normalization`: per inhabitant when the ranking is (% of GDP has no
 *   entity-page twin: the page's default);
 * - `currency`, `inflation_adjusted`: only when the ranking's address names
 *   them (or a euro alias does); otherwise both pages read the reader's own
 *   setting, and the link adds nothing.
 *
 * The language is the site's key, carried by the caller (`withLanguage`).
 * This is the link a person clicks: bare for the default year on purpose (the
 * entity's canonical address). An answer that cites the page uses
 * `entityCitationSettings` below.
 */
export type EntityLinkSearch = {
  readonly year?: number
  readonly normalization?: 'per_capita'
  readonly currency?: NonNullable<AnalyticsFilterType['currency']>
  readonly inflation_adjusted?: boolean
}

type AddressFilter = Pick<AnalyticsFilterType, 'currency' | 'inflation_adjusted' | 'normalization'>

/** The ranking's one year when the entity page reads it (its own range), else null. */
function entityPageYear(year: number | null): number | null {
  return year != null && year >= defaultYearRange.start && year <= defaultYearRange.end ? year : null
}

export function entityLinkSearch(selection: Pick<Selection, 'year' | 'measure' | 'filter'>, address?: AddressFilter | null): EntityLinkSearch {
  const pageYear = entityPageYear(selection.year)
  const year = pageYear !== null && pageYear !== DEFAULT_SELECTED_YEAR ? pageYear : undefined
  const money = selection.measure !== 'other'
  const euroAlias = address?.normalization === 'total_euro' || address?.normalization === 'per_capita_euro'
  const currency = money && (address?.currency != null || euroAlias) ? selection.filter.currency : undefined
  const inflation = money && address?.inflation_adjusted != null ? selection.filter.inflation_adjusted : undefined
  return {
    ...(year !== undefined ? { year } : {}),
    ...(selection.measure === 'per_capita' ? { normalization: 'per_capita' as const } : {}),
    ...(currency != null ? { currency } : {}),
    ...(inflation != null ? { inflation_adjusted: inflation } : {}),
  }
}

/** The site's language key from the current address, then the link's own keys. */
export function withLanguage(previous: Readonly<Record<string, unknown>>, search: EntityLinkSearch): Record<string, unknown> {
  return { ...(previous.lang === 'en' || previous.lang === 'ro' ? { lang: previous.lang } : {}), ...search }
}

/**
 * What the address an answer cites (WebMCP) names for a row's institution, for `entityCiteUrl`: every setting, where the
 * link a person clicks leaves the currency and the prices to the reader and the year and the kind of reports to defaults
 * that change.
 *
 * - the ranking's one year, as a whole year; a span of years, months, or a year the entity page does not read open
 *   today's default year, named;
 * - the kind of reports the ranking read, in the entity route's words;
 * - per inhabitant when the ranking is, else the total (% of GDP has no entity-page twin);
 * - the main creditor, when the ranking is under one;
 * - the currency and the prices the ranking was read with.
 */
export function entityCitationSettings({ year, measure, filter }: Pick<Selection, 'year' | 'measure' | 'filter'>): EntityFigureSettings {
  return {
    year: entityPageYear(year) ?? DEFAULT_SELECTED_YEAR,
    period: 'YEAR',
    reportType: filter.report_type === DETAILED_REPORT ? 'DETAILED' : filter.report_type === SECONDARY_REPORT ? 'SECONDARY_AGGREGATED' : 'PRINCIPAL_AGGREGATED',
    mainCreditorCui: filter.main_creditor_cui,
    normalization: measure === 'per_capita' ? 'per_capita' : 'total',
    currency: filter.currency ?? 'RON',
    inflationAdjusted: filter.inflation_adjusted === true,
  }
}
