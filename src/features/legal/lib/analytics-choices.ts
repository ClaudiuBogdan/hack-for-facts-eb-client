import { YEAR_MAX, YEAR_MIN } from './analytics-question'

/**
 * What the analysis page's filters offer: the years, the Felul classes, a name matched as the reader types it.
 * The values come from the layer's head, never from a list written here.
 */

/** Every year the layer serves, inside the years the API answers. */
export function yearsOf(years: { readonly min: number | null; readonly max: number | null }): readonly number[] {
  const min = Math.max(YEAR_MIN, years.min ?? YEAR_MIN)
  const max = Math.min(YEAR_MAX, years.max ?? new Date().getFullYear())
  return Array.from({ length: Math.max(0, max - min + 1) }, (_, j) => min + j)
}

/** The Felul classes a filter offers: the layer's groups, then the weak placements, then the unplaced. */
export function felulOptions(groups: readonly string[]): string[] {
  const firm = groups.filter((g) => g !== 'uncertain' && g !== 'unplaced')
  return [...firm, 'uncertain', 'unplaced']
}

/** A name as a search matches it: no accents, lower case, no space at either end. */
export function foldName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/gu, '')
    .toLowerCase()
    .trim()
}
