import type { LegalTimelineEntry } from '@/schemas/legal'
import { isCalendarDay } from '@/schemas/legal-search'

/** The day of a recorded change, or null when it has none the calendar knows. */
export const dayOfChange = (entry: Pick<LegalTimelineEntry, 'effectiveDate'>): string | null => {
  const day = entry.effectiveDate?.slice(0, 10) ?? ''
  return isCalendarDay(day) ? day : null
}

export type ChangesSince = {
  /** From the chosen day through today, both included, newest first. */
  readonly past: readonly LegalTimelineEntry[]
  /** Dated after today, nearest first. */
  readonly coming: readonly LegalTimelineEntry[]
  /** With no known day, as served: they may fall in the period or not. */
  readonly undated: readonly LegalTimelineEntry[]
}

/**
 * An act's recorded changes against a day the reader chose. RECORDED changes: never what was in force on that day. Every
 * entry served is kept, also two of one day; those before the chosen day are left out. Days are `YYYY-MM-DD`, `today`
 * the day in Bucharest.
 */
export function changesSince(timeline: readonly LegalTimelineEntry[], since: string, today: string): ChangesSince {
  const dated = timeline.flatMap((entry) => {
    const day = dayOfChange(entry)
    return day === null ? [] : [{ day, entry }]
  })
  const newestFirst = [...dated].sort((a, b) => b.day.localeCompare(a.day))
  const nearestFirst = [...dated].sort((a, b) => a.day.localeCompare(b.day))
  return {
    past: newestFirst.filter(({ day }) => day >= since && day <= today).map(({ entry }) => entry),
    coming: nearestFirst.filter(({ day }) => day > today).map(({ entry }) => entry),
    undated: timeline.filter((entry) => dayOfChange(entry) === null),
  }
}
