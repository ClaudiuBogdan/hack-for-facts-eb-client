import { shiftMonth } from '@/features/procurement/lib/profile-period'

/** Where a mark stands in twelve months of awards: along, by its day; up, by its value's power of ten. */

/** The powers of ten a set of values spans, at least two steps of them. */
export function powersOf(values: readonly number[]): { readonly from: number; readonly to: number } {
  const logs = values.filter((value) => value > 0).map(Math.log10)
  if (logs.length === 0) return { from: 3, to: 5 }
  const from = Math.floor(Math.min(...logs))
  return { from, to: Math.max(from + 2, Math.ceil(Math.max(...logs))) }
}

const startOf = (month: string) => Date.parse(`${month}-01T00:00:00Z`)

/** A day's place in the twelve months from `month` (`2025-01`), 0 to 1. */
export function placeInSpan(day: string, month: string): number {
  const start = startOf(month)
  const at = Date.parse(`${day.slice(0, 10)}T00:00:00Z`)
  return Math.min(1, Math.max(0, (at - start) / (startOf(shiftMonth(month, 12)) - start)))
}

export const spanMonths = (month: string): readonly string[] => Array.from({ length: 12 }, (_, index) => shiftMonth(month, index))
