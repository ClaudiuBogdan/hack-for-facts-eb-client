import { DIRECT_COMPARABLE_FROM, type YearPoint } from './home-model'

/**
 * The shapes a buyer's page and a firm's page share: the other side's parties
 * year by year, counties with their share, contract awards by procedure.
 */

/** One party's direct purchases per year since 2019, with its total. */
export interface PartyYears {
  readonly cui: string
  readonly years: readonly { readonly year: number; readonly value: number | null }[]
  readonly total: number
}

export interface CountyFigureRow {
  readonly code: string
  readonly count: number
  readonly value: number | null
  /** Of the whole population, on the ranking's measure. */
  readonly share: number | null
}

export interface ProcedureCountRow {
  readonly key: string
  readonly count: number
}

/** The newest year with any record other than the page's (none for the last twelve months), across the page's populations: where an empty page points. */
export function newestYearWithRecords(year: number | null, ...populations: readonly (readonly YearPoint[])[]): number | null {
  const years = populations.flat().filter((point) => point.year !== year && (point.count ?? 0) > 0).map((point) => point.year)
  return years.length > 0 ? Math.max(...years) : null
}

/**
 * The years a distinct count is drawn over: from its first year (2019 at the earliest) through `lastYear`. The series
 * names only the years with a record; a year between them had none, and is drawn as none.
 */
export function countYearsOf(points: readonly { readonly year: number; readonly count: number }[] | null, lastYear: number): readonly { readonly year: number; readonly count: number }[] {
  const counted = new Map((points ?? []).map((point) => [point.year, point.count]))
  if (counted.size === 0) return []
  const first = Math.max(DIRECT_COMPARABLE_FROM, Math.min(...counted.keys()))
  return Array.from({ length: Math.max(0, lastYear - first + 1) }, (_, index) => ({ year: first + index, count: counted.get(first + index) ?? 0 }))
}
