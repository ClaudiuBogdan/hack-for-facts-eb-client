import type { SupportedLocale } from '@/lib/i18n'
import { parliamentIntlLocale } from './formatting'

/**
 * The Stenograme list's dates. A sitting's day is a calendar day as the API gives it (`YYYY-MM-DD`, no time zone), so
 * it is formatted in UTC: no day shifts with the reader's clock. Nothing here makes a date up.
 */

function formatDay(iso: string, locale: SupportedLocale, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(parliamentIntlLocale(locale), { ...options, timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** „Noiembrie 2026", from `2026-11` or a day in it. */
export function monthTitle(iso: string, locale: SupportedLocale): string {
  return capitalized(formatDay(`${iso.slice(0, 7)}-01`, locale, { month: 'long', year: 'numeric' }))
}

/** „miercuri 25": a day under its month's heading. */
export function weekdayAndDay(iso: string, locale: SupportedLocale): string {
  return `${formatDay(iso, locale, { weekday: 'long' })} ${String(Number(iso.slice(8, 10)))}`
}

/** „21 decembrie": a day whose year stands beside it. */
export function dayAndMonth(iso: string, locale: SupportedLocale): string {
  return formatDay(iso, locale, { day: 'numeric', month: 'long' })
}

/** „25 noiembrie 2026". */
export function longDay(iso: string, locale: SupportedLocale): string {
  return formatDay(iso, locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** „miercuri, 25 noiembrie 2026": a day with no heading over it. */
export function fullDay(iso: string, locale: SupportedLocale): string {
  return formatDay(iso, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/** „25 nov. 2026". */
export function shortDay(iso: string, locale: SupportedLocale): string {
  return formatDay(iso, locale, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** The day of a moment, in Romanian time: „22 decembrie 2026". */
export function bucharestDay(moment: string, locale: SupportedLocale): string {
  return new Intl.DateTimeFormat(parliamentIntlLocale(locale), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' }).format(new Date(moment))
}

/** A day as the address keeps it. */
export function isoOf(date: Date): string {
  return `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

/**
 * The last three months of a year, as far as today: what the interventions' text search reads in full. Bounded to
 * the year, so the link never leaves the year the list shows.
 */
export function lastQuarterOf(year: number, today: Date): { readonly from: string; readonly to: string } {
  const yearEnd = `${String(year)}-12-31`
  const todayIso = isoOf(today)
  const to = todayIso < yearEnd ? todayIso : yearEnd
  const start = new Date(`${to}T00:00:00Z`)
  // 91 days back: the window is 92 days with both ends, the server's full-text cap.
  start.setUTCDate(start.getUTCDate() - 91)
  const yearStart = `${String(year)}-01-01`
  const from = isoOf(start) < yearStart ? yearStart : isoOf(start)
  return { from, to }
}
