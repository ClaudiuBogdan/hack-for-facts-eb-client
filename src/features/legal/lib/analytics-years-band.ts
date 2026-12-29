import { plural, t } from '@lingui/core/macro'
import { fmt } from './analytics-format'
import { YEAR_MAX, YEAR_MIN, type Question } from './analytics-question'

/**
 * The years band under every answer of the analysis page: the selection's acts a calendar year, on one axis for
 * every question. The acts it does not draw (before its first year, or without a year) are counted in words by
 * the page, never dropped in silence.
 */

/** The first year the band draws unless the reader asks for every year: few acts are older. */
export const BAND_FIRST_YEAR = 1990

/** A year of the series as served: its acts by the series' keys. */
export type ServedYear = { readonly year: number; readonly acts: readonly number[] }

export type YearBar = { readonly year: number; readonly acts: number }

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/**
 * A count of acts as Romanian says it: „1 act", „2 acte", „20 de acte". The number is written as every other figure
 * on the page writes it (`fmt`), not by Lingui's `#`, which would follow the reader's locale.
 */
export function actsCount(n: number): string {
  const count = fmt(n)
  return plural(n, { one: `${count} act`, few: `${count} acte`, other: `${count} de acte` })
}

/**
 * The year of the corpus the layer was computed on, when the layer counts acts of that year: its later acts are not in
 * the figures, also once the calendar has ended it. By the corpus's day (`releaseBuiltAt`), never by the day the layer
 * was computed (it can be computed again on the same texts) nor by a clock, so the server and the browser agree.
 */
export function incompleteYear(lastYear: number | null, releaseBuiltAt: string): number | null {
  const year = Number(releaseBuiltAt.slice(0, 4))
  return lastYear !== null && year <= lastYear ? year : null
}

/** One bar a calendar year from `from` to `to`, a year the layer left out as zero. */
export function yearBars(years: readonly ServedYear[], from: number, to: number): YearBar[] {
  const byYear = new Map(years.map((row) => [row.year, sum(row.acts)]))
  const out: YearBar[] = []
  for (let year = from; year <= to; year += 1) out.push({ year, acts: byYear.get(year) ?? 0 })
  return out
}

/** The acts of the years served before the axis's first year: counted in words, never dropped in silence. */
export function actsBefore(years: readonly ServedYear[], from: number): number {
  return years.filter((row) => row.year < from).reduce((total, row) => total + sum(row.acts), 0)
}

/** The acts of a stray year served after the axis's last year (past the years the API answers): counted apart. */
export function actsAfter(years: readonly ServedYear[], to: number): number {
  return years.filter((row) => row.year > to).reduce((total, row) => total + sum(row.acts), 0)
}

/** The year with the most acts among the bars; the later one of two equal years; none when no bar has acts. */
export function fullestYear(bars: readonly YearBar[]): YearBar | null {
  let best: YearBar | null = null
  for (const bar of bars) if (bar.acts > 0 && (best === null || bar.acts >= best.acts)) best = bar
  return best
}

/**
 * The band's years: one axis for every question, from 1990 to the layer's last year. It opens earlier on a chosen
 * period that starts earlier (never before the selection's first act), and on the first act served when the
 * reader asks for every year. An empty selection keeps its axis. Only the years the API answers (1800–2100) place
 * the axis: a stray year in an answer never spreads it over centuries.
 */
export function bandWindow({
  served,
  period,
  every,
  lastYear,
}: {
  readonly served: readonly { readonly year: number }[]
  readonly period: Question['an']
  readonly every: boolean
  readonly lastYear: number | null
}): { readonly from: number; readonly to: number } {
  const years = served.map((row) => row.year).filter((year) => year >= YEAR_MIN && year <= YEAR_MAX)
  const firstServed = years.length > 0 ? Math.min(...years) : null
  const lastServed = years.length > 0 ? Math.max(...years) : null
  // with no act served, the period's own start stands for the first act
  const first = firstServed ?? period?.from ?? BAND_FIRST_YEAR
  const from = every ? Math.min(first, BAND_FIRST_YEAR) : Math.min(BAND_FIRST_YEAR, Math.max(period?.from ?? BAND_FIRST_YEAR, first))
  const to = Math.max(from, lastServed ?? from, lastYear ?? from)
  return { from, to }
}

/** The period menu's ready periods, from the layer's last year. */
export function periodPresets(lastYear: number): readonly { readonly label: string; readonly an: Question['an'] }[] {
  const first = String(BAND_FIRST_YEAR)
  return [
    { label: t`Toți anii`, an: null },
    { label: t`Ultimii 5 ani`, an: { from: lastYear - 4, to: lastYear } },
    { label: t`Ultimii 10 ani`, an: { from: lastYear - 9, to: lastYear } },
    { label: t`Din ${first}`, an: { from: BAND_FIRST_YEAR, to: lastYear } },
  ]
}

/** The period in the menu's trigger. */
export function periodText(an: Question['an']): string {
  if (an === null) return t`toți anii`
  return an.from === an.to ? String(an.from) : `${String(an.from)}–${String(an.to)}`
}
