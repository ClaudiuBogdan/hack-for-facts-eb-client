import { plural, t } from '@lingui/core/macro'
import type { SupportedLocale } from '@/lib/i18n'
import { parliamentIntlLocale } from './formatting'

/** The votes list's dates and counts in the page's language (design A, 9 Dec 2026). */

/** `2026-12-07` as „Luni, 7 decembrie 2026": the weekday is the calendar's, the date the source's. */
export function formatRegisterDay(day: string, locale: SupportedLocale): string {
  const parsed = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return day
  const text = new Intl.DateTimeFormat(parliamentIntlLocale(locale), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(parsed)
  return text.charAt(0).toLocaleUpperCase(parliamentIntlLocale(locale)) + text.slice(1)
}

/** `2026-01-28` as „28 ian. 2026". */
export function formatShortDay(day: string, locale: SupportedLocale): string {
  const parsed = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return day
  return new Intl.DateTimeFormat(parliamentIntlLocale(locale), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(parsed)
}

export function formatCount(value: number, locale: SupportedLocale): string {
  return new Intl.NumberFormat(parliamentIntlLocale(locale)).format(value)
}

/** A server count; „peste 10.000" when the server's cap bit (`totalEstimated`). */
export function formatVotesTotal(total: number, estimated: boolean, locale: SupportedLocale): string {
  const number = formatCount(total, locale)
  return estimated ? t`peste ${number}` : number
}

/** „1 vot", „12 voturi", „50 de voturi". */
export function votesNoun(count: number): string {
  return plural(count, { one: 'vot', few: 'voturi', other: 'de voturi' })
}
