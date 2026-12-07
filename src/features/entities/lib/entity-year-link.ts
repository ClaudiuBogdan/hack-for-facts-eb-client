import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'

/**
 * The search of a link to an institution's page (`/entities/$cui`) from a figure of one year: the site's language,
 * and the figure's year unless it is the page's own default. A 2025 map opens the institution's 2025 budget, not the
 * default year's; a figure of the default year keeps linking to the bare, canonical address. A period that is not one
 * year (`2025-Q3`) names no year.
 */
export function entityYearSearch(year: number | string | null | undefined) {
  const value = typeof year === 'number' ? year : /^\d{4}$/u.test(year ?? '') ? Number(year) : null
  const pinned = value !== null && value !== DEFAULT_SELECTED_YEAR
  return (previous: Record<string, unknown>) => ({
    ...(typeof previous.lang === 'string' ? { lang: previous.lang } : {}),
    ...(pinned ? { year: value } : {}),
  })
}
