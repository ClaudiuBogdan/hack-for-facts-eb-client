import type { AnalyticsFilterType } from '@/schemas/charts'
import { DEFAULT_SELECTED_YEAR, defaultYearRange } from '@/schemas/chart-defaults'
import type { Selection } from './public-institutions-selection'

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
 */
export type EntityLinkSearch = {
  readonly year?: number
  readonly normalization?: 'per_capita'
  readonly currency?: NonNullable<AnalyticsFilterType['currency']>
  readonly inflation_adjusted?: boolean
}

type AddressFilter = Pick<AnalyticsFilterType, 'currency' | 'inflation_adjusted' | 'normalization'>

export function entityLinkSearch(selection: Pick<Selection, 'year' | 'measure' | 'filter'>, address?: AddressFilter | null): EntityLinkSearch {
  const year =
    selection.year != null && selection.year !== DEFAULT_SELECTED_YEAR && selection.year >= defaultYearRange.start && selection.year <= defaultYearRange.end ? selection.year : undefined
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

/** The same link as an absolute address, for an agent (WebMCP) or a file: the entity page's keys, then the language. */
export function entityLinkUrl({ siteUrl, cui, search, locale }: { readonly siteUrl: string; readonly cui: string; readonly search: EntityLinkSearch; readonly locale: 'ro' | 'en' }): string {
  const params = new URLSearchParams()
  if (search.year !== undefined) params.set('year', String(search.year))
  if (search.normalization) params.set('normalization', search.normalization)
  if (search.currency) params.set('currency', search.currency)
  if (search.inflation_adjusted !== undefined) params.set('inflation_adjusted', String(search.inflation_adjusted))
  if (locale === 'en') params.set('lang', 'en')
  const query = params.toString()
  return `${siteUrl}/entities/${encodeURIComponent(cui)}${query ? `?${query}` : ''}`
}
