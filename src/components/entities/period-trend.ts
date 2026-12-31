import type { AnalyticsSeries } from '@/schemas/charts'
import type { ReportPeriodInput } from '@/schemas/reporting'

/** The report period's label: „2025", „2025-Q2", „2025-03". */
export const periodAnchor = (period: ReportPeriodInput): string => String(period.selection.interval?.start ?? period.selection.dates?.[0] ?? '')

/** A period's value in a series; null when it did not answer or the API marks it missing (never a zero). */
export function valueAt(series: AnalyticsSeries, label: string): number | null {
  if (series.missingPeriods?.includes(label)) return null
  const point = series.data.find((entry) => String(entry.x) === label)
  return point === undefined ? null : point.y
}

/** The period just before: „2024" for „2025", „2025-Q1" for „2025-Q2", „2024-12" for „2025-01"; null for another label. */
export function previousPeriodLabel(label: string): string | null {
  const year = /^(\d{4})$/u.exec(label)
  if (year) return String(Number(year[1]) - 1)
  const quarter = /^(\d{4})-Q([1-4])$/u.exec(label)
  if (quarter) return Number(quarter[2]) > 1 ? `${quarter[1]}-Q${String(Number(quarter[2]) - 1)}` : `${String(Number(quarter[1]) - 1)}-Q4`
  const month = /^(\d{4})-(0[1-9]|1[0-2])$/u.exec(label)
  if (month) return Number(month[2]) > 1 ? `${month[1]}-${String(Number(month[2]) - 1).padStart(2, '0')}` : `${String(Number(month[1]) - 1)}-12`
  return null
}

/**
 * The period and the one just before it, for the change badge. By label, never by position: across a gap (2024
 * missing) 2025 has no badge, rather than one against 2023.
 */
export function trendAt(series: AnalyticsSeries, label: string): { previousValue: number; currentValue: number } | undefined {
  const previousLabel = previousPeriodLabel(label)
  const currentValue = valueAt(series, label)
  const previousValue = previousLabel === null ? null : valueAt(series, previousLabel)
  return currentValue === null || previousValue === null ? undefined : { previousValue, currentValue }
}
