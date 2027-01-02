import type { I18n } from '@lingui/core'
import type { Loaded, Point } from '../series'

/** Whole years, both included. An open side has no bound. */
export interface YearRange {
  readonly from?: number
  readonly to?: number
}

/** Above this many periods (daily and weekly data) the page opens on the last years only. */
const LONG_DATASET = 1000
const OPENING_YEARS = 5

/** Eurostat's long-term average (`LTAA`) is a period without a place in time. */
export const isDated = (period: string): boolean => period !== '9999' && /^\d{4}(?:-|$)/u.test(period)

export const yearOf = (period: string): number => Number(period.slice(0, 4))

/** Read from the spelling: `2024`, `2024-01`, `2024-01-31`, `2024-Q1`, `2024-S1`, `2024-W01`. */
const frequencyOf = (period: string): string => {
  if (/^\d{4}$/u.test(period)) return 'A'
  if (/^\d{4}-\d{2}-\d{2}$/u.test(period)) return 'D'
  if (/^\d{4}-\d{2}$/u.test(period)) return 'M'
  return period.charAt(5)
}

/** The first and last year of the dataset; null when none of its periods has a date. */
export function yearSpan(dataset: Loaded): { readonly first: number; readonly last: number } | null {
  const dated = dataset.periods.filter(({ first, last }) => isDated(first) && isDated(last))
  if (dated.length === 0) return null
  return {
    first: Math.min(...dated.map(({ first }) => yearOf(first))),
    last: Math.max(...dated.map(({ last }) => yearOf(last))),
  }
}

/** Everything for most datasets; the last years of one with thousands of periods. */
export function openingRange(dataset: Loaded): YearRange {
  const span = yearSpan(dataset)
  const count = dataset.periods.reduce((total, period) => total + period.count, 0)
  if (span === null || count <= LONG_DATASET) return {}
  const from = span.last - OPENING_YEARS + 1
  return from > span.first ? { from } : {}
}

export const isWithin = ({ from, to }: YearRange, period: string): boolean => {
  if (from === undefined && to === undefined) return true
  if (!isDated(period)) return false
  const year = yearOf(period)
  return year >= (from ?? year) && year <= (to ?? year)
}

/**
 * The observations one time axis can hold, in order. A series that mixes frequencies has none: a year and its months
 * are not consecutive points.
 */
export function plottable(points: readonly Point[]): readonly Point[] {
  const dated = points.filter(({ period }) => isDated(period))
  return new Set(dated.map(({ period }) => frequencyOf(period))).size === 1 ? dated : []
}

/** Months and days in words; every other period as Eurostat writes it. In UTC, so every browser agrees. */
export function formatPeriod(i18n: I18n, period: string): string {
  const [, year, month, day] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/u.exec(period) ?? []
  if (period === '9999') return i18n.locale === 'ro' ? 'Perioadă specială (9999)' : 'Special period (9999)'
  if (!year || !month) return period
  const date = new Date(`${year}-${month}-${day ?? '01'}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return period
  return i18n.date(date, { day: day ? 'numeric' : undefined, month: 'long', year: 'numeric', timeZone: 'UTC' })
}

interface Tick {
  readonly index: number
  readonly label: string
}

/** Both ends as published and, between them, the start of some years, clear of the ends. */
export function periodTicks(periods: readonly string[]): readonly Tick[] {
  const last = periods.length - 1
  if (last < 0) return []
  if (last === 0) return [{ index: 0, label: periods[0] }]
  const starts = periods.flatMap((period, index) =>
    index > 0 && yearOf(period) !== yearOf(periods[index - 1]) ? [index] : []
  )
  const step = [1, 2, 5, 10, 20, 50].find((candidate) => starts.length / candidate <= 5) ?? 100
  const clearance = Math.max(1, last / 6)
  const inner = starts.filter(
    (index) => yearOf(periods[index]) % step === 0 && index >= clearance && last - index >= clearance
  )
  return [
    { index: 0, label: periods[0] },
    ...inner.map((index) => ({ index, label: String(yearOf(periods[index])) })),
    { index: last, label: periods[last] },
  ]
}
