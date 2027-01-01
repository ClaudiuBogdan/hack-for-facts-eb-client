import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { seriesLineage } from '@/lib/map-series/refused-series'

/**
 * A series' period as the page writes it (the title card's meta line, the settings' list, the Analysis report's head):
 * a report period's year or span, an INS period, a dataset's year, shared by the series it is made from.
 */

function periodText(period: unknown): string | undefined {
  if (!period || typeof period !== 'object') return undefined
  const selection = (period as { selection?: { interval?: { start?: unknown; end?: unknown }; dates?: unknown } }).selection
  if (!selection) return undefined
  const { interval, dates } = selection
  if (interval && typeof interval.start === 'string' && typeof interval.end === 'string') {
    return interval.start === interval.end ? interval.start : `${interval.start}–${interval.end}`
  }
  if (Array.isArray(dates)) {
    const sorted = [...new Set(dates.filter((date): date is string => typeof date === 'string'))].sort()
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    if (first === undefined || last === undefined) return undefined
    return first === last ? first : `${first}–${last}`
  }
  return undefined
}

function periodOf(series: MapSupportedSeries): string | undefined {
  if (series.type === 'line-items-aggregated-yearly' || series.type === 'commitments-analytics') {
    return periodText((series as { filter?: { report_period?: unknown } }).filter?.report_period)
  }
  if (series.type === 'ins-series') return periodText((series as { period?: unknown }).period)
  if (series.type === 'geojson-dataset-series') {
    // Only the annual population is of a chosen year: a census series can still hold the year of an earlier choice.
    return series.datasetKey === 'annualPopulation' && series.year !== undefined ? String(series.year) : undefined
  }
  return undefined
}

/** A series' period, as the series it is made from share it; none when there is none or they disagree. */
export function seriesPeriodText(seriesId: string | undefined, allSeries: readonly MapSupportedSeries[]): string | undefined {
  const periods = [...new Set(seriesLineage(seriesId, allSeries).map(periodOf).filter((period): period is string => Boolean(period)))]
  return periods.length === 1 ? periods[0] : undefined
}

/** The one period of the budget figures a series shows, whatever it divides them by; for a link to an institution's budget. */
export function budgetPeriodText(seriesId: string | undefined, allSeries: readonly MapSupportedSeries[]): string | undefined {
  const budgets = seriesLineage(seriesId, allSeries).filter(({ type }) => type === 'line-items-aggregated-yearly' || type === 'commitments-analytics')
  const periods = new Set(budgets.map(periodOf))
  return periods.size === 1 ? [...periods][0] : undefined
}
