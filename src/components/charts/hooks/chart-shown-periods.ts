import { chartReadSeriesIds } from '@/lib/chart-calculation-utils'
import { getXAxisUnit } from '@/lib/chart-data-utils'
import { chartYearBounds } from '@/schemas/chart-defaults'
import type { AnalyticsSeries, Chart, Series } from '@/schemas/charts'

/**
 * The start or end of a period label (YYYY, YYYY-MM, YYYY-Qx) as a UTC date, or null for any other label.
 */
export function periodToDate(period: string, boundary: 'start' | 'end'): Date | null {
  if (typeof period !== 'string') return null
  const trimmedPeriod = period.trim()

  const yearMatch = /^(\d{4})$/.exec(trimmedPeriod)
  if (yearMatch) {
    const year = parseInt(yearMatch[1], 10)
    if (boundary === 'start') return new Date(Date.UTC(year, 0, 1))
    return new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))
  }

  const monthMatch = /^(\d{4})-(\d{2})$/.exec(trimmedPeriod)
  if (monthMatch) {
    const year = parseInt(monthMatch[1], 10)
    const month = parseInt(monthMatch[2], 10)
    if (month < 1 || month > 12) return null
    if (boundary === 'start') return new Date(Date.UTC(year, month - 1, 1))
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return new Date(Date.UTC(year, month - 1, lastDay, 23, 59, 59, 999))
  }

  const quarterMatch = /^(\d{4})-Q([1-4])$/.exec(trimmedPeriod)
  if (quarterMatch) {
    const year = parseInt(quarterMatch[1], 10)
    const startMonthIndex = (parseInt(quarterMatch[2], 10) - 1) * 3
    if (boundary === 'start') return new Date(Date.UTC(year, startMonthIndex, 1))
    const endMonthIndex = startMonthIndex + 2
    const lastDay = new Date(Date.UTC(year, endMonthIndex + 1, 0)).getUTCDate()
    return new Date(Date.UTC(year, endMonthIndex, lastDay, 23, 59, 59, 999))
  }

  return null
}

/**
 * The calendar year of a period label (YYYY, YYYY-MM, YYYY-Qx, in either case) or of a date (YYYY-MM-DD), or null
 * when it has none.
 */
export function periodYear(period: string): number | null {
  const fromPeriod = periodToDate(period, 'start')?.getUTCFullYear()
  if (fromPeriod != null) return fromPeriod
  const leading = /^\s*(\d{4})-/.exec(period)
  return leading ? Number(leading[1]) : null
}

/**
 * The first and last year the series hold, points and declared gaps alike, or null before any data: what an
 * open year range shows, and the span its slider offers.
 */
export function chartDataYears(seriesMap: ReadonlyMap<string, AnalyticsSeries>, only?: ReadonlySet<string>): { first: number; last: number } | null {
  let first = Number.POSITIVE_INFINITY
  let last = Number.NEGATIVE_INFINITY
  for (const [id, series] of seriesMap) {
    if (only && !only.has(id)) continue
    for (const label of [...series.data.map((point) => String(point.x)), ...(series.missingPeriods ?? [])]) {
      const year = periodYear(label)
      if (year === null) continue
      first = Math.min(first, year)
      last = Math.max(last, year)
    }
  }
  return Number.isFinite(first) ? { first, last } : null
}

type OwnPeriod = { readonly selection?: { readonly interval?: { readonly start: string; readonly end: string }; readonly dates?: readonly string[] } }

/** Whether a total's series, by its own period (INS and company series carry one), counts a period label. */
function inOwnPeriod(series: Series | undefined, label: string): boolean {
  const selection = (series as (Series & { period?: OwnPeriod }) | undefined)?.period?.selection
  if (selection?.interval) {
    const start = periodToDate(selection.interval.start, 'start')
    const end = periodToDate(selection.interval.end, 'end')
    // A period the chart cannot read limits nothing: the total adds every point, and says so.
    if (!start || !end) return true
    const date = periodToDate(label, 'start')
    return date !== null && date >= start && date <= end
  }
  if (selection?.dates) return selection.dates.some((date) => String(date).trim() === label.trim())
  return true
}

/**
 * Whether the chart shows a period label, the way each of its two drawings reads the year range (`config.yearRange`,
 * a missing bound open on its side):
 *
 * - a total per series (`-aggr`) adds the periods whose year lies in the range, whatever their granularity, and inside
 *   the series' own period;
 * - a chart over time applies the range to yearly labels only: monthly and quarterly points are all drawn.
 *
 * A label with no year (a category) is always shown.
 */
export function chartShowsPeriod(chart: Chart, series: Series | undefined, label: string, yearAxis = true): boolean {
  const { start, end } = chartYearBounds(chart.config.yearRange)
  const inRange = (year: number) => (start == null || year >= start) && (end == null || year <= end)
  if (chart.config.chartType.endsWith('-aggr')) {
    const year = periodYear(label)
    return (year === null || inRange(year)) && inOwnPeriod(series, label)
  }
  // Over time the range is applied on a yearly axis only, and a yearly axis draws only year labels.
  if (!yearAxis) return true
  const trimmed = label.trim()
  return /^\d{4}$/.test(trimmed) && inRange(Number(trimmed))
}

/** Whether the chart over time draws a yearly axis: the renderer's own rule, the first drawn series' unit. */
export function chartHasYearAxis(chart: Chart, seriesMap: ReadonlyMap<string, AnalyticsSeries>): boolean {
  const disabled = new Set(chart.series.filter((series) => !series.enabled).map((series) => series.id))
  return getXAxisUnit(new Map([...seriesMap].filter(([id]) => !disabled.has(id)))) === 'year'
}

/**
 * The series with only the gaps the chart shows (`missingPeriods`), for what the page says about them: the warning
 * and the coverage notice. A series that had a list keeps one, empty when every gap falls outside, because the
 * drawing reads a list's presence as "a source that names its gaps".
 */
export function withShownGaps<S extends AnalyticsSeries>(chart: Chart, seriesMap: ReadonlyMap<string, S>): Map<string, S> {
  const shown = new Map<string, S>()
  const read = chartReadSeriesIds(chart.series)
  const yearAxis = chartHasYearAxis(chart, seriesMap)
  for (const [id, series] of seriesMap) {
    if (!series.missingPeriods?.length) {
      shown.set(id, series)
      continue
    }
    const config = chart.series.find((entry) => entry.id === id)
    // A disabled series nothing reads draws nothing: its gaps are nothing the chart has to say.
    const missingPeriods = read.has(id) ? series.missingPeriods.filter((label) => chartShowsPeriod(chart, config, label, yearAxis)) : []
    shown.set(id, missingPeriods.length === series.missingPeriods.length ? series : { ...series, missingPeriods })
  }
  return shown
}
