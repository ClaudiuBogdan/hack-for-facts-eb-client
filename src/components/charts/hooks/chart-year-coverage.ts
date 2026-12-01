import { t } from '@lingui/core/macro'
import type { DataValidationError, ValidationResult } from '@/lib/chart-data-validation'
import type { AnalyticsSeries, Chart, Series } from '@/schemas/charts'
import { chartYearBounds } from '@/schemas/chart-defaults'
import { chartHasYearAxis, periodYear } from './chart-shown-periods'

type PeriodSelection = { readonly interval?: { readonly start: string; readonly end: string }; readonly dates?: readonly string[] }

/** The period a series asks its source for: INS and company series carry `period`, budget series `filter.report_period`. */
function ownSelection(series: Series): PeriodSelection | undefined {
  const own = series as Series & { period?: { selection?: PeriodSelection }; filter?: { report_period?: { selection?: PeriodSelection } } }
  return own.period?.selection ?? own.filter?.report_period?.selection
}

/** Whether a series asks for a value in a year: its own period overlaps the year, or it has no period of its own. */
function asksForYear(series: Series, year: number): boolean {
  const selection = ownSelection(series)
  if (selection?.interval) {
    const from = periodYear(selection.interval.start)
    const to = periodYear(selection.interval.end)
    if (from === null || to === null) return true
    return year >= Math.min(from, to) && year <= Math.max(from, to)
  }
  if (selection?.dates) return selection.dates.some((date) => periodYear(String(date)) === year)
  return true
}

/** Years as short runs: 2016, 2017, 2018, 2021 → "2016–2018, 2021". */
function yearRuns(years: readonly number[]): string {
  const runs: string[] = []
  let start = years[0]
  for (let index = 1; index <= years.length; index += 1) {
    if (years[index] === years[index - 1] + 1) continue
    const end = years[index - 1]
    runs.push(start === end ? String(start) : `${start}–${end}`)
    start = years[index]
  }
  return runs.join(', ')
}

/**
 * The years inside the chart's year range for which a drawn series has no value, when the chart applies the range
 * by year: a total per series always, a chart over time only when its points are years (a monthly or quarterly line
 * draws every period it has).
 *
 * A year counts as present when any point falls in it (a month, a quarter, the year). A series is asked only for
 * the years of its own period. Years its source declares missing (`missingPeriods`) are left to the coverage notice,
 * and a series with no points at all to the empty-series warning. No range: the chart shows every year its series
 * have, and nothing is expected.
 */
export function chartYearCoverage(chart: Chart, seriesMap: ReadonlyMap<string, AnalyticsSeries>): ValidationResult {
  const { start, end } = chartYearBounds(chart.config.yearRange)
  const warnings: DataValidationError[] = []
  if (start == null || end == null || start > end) return { isValid: true, errors: [], warnings }
  const total = chart.config.chartType.endsWith('-aggr')
  const enabled = chart.series.filter((series) => series.enabled)
  // A chart over time applies its range to a yearly axis only, and the axis is the renderer's: its first drawn series'.
  if (!total && !chartHasYearAxis(chart, seriesMap)) return { isValid: true, errors: [], warnings }

  for (const series of enabled) {
    const data = seriesMap.get(series.id)
    if (!data || data.data.length === 0) continue
    const labels = data.data.map((point) => String(point.x).trim())

    const present = new Set(labels.map(periodYear))
    const declared = new Set((data.missingPeriods ?? []).map(periodYear))
    const missing: number[] = []
    for (let year = start; year <= end; year += 1) {
      if (asksForYear(series, year) && !present.has(year) && !declared.has(year)) missing.push(year)
    }
    if (missing.length === 0) continue
    const runs = yearRuns(missing)
    warnings.push({ type: 'incomplete_years', seriesId: series.id, message: t`Nu are date pentru ${runs}.` })
  }
  return { isValid: true, errors: [], warnings }
}
