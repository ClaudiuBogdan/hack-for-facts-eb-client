/**
 * Dates and counts as the maps pages say them. Pure: the clock (`now`) and the reader's language come in, so the
 * server and the browser can agree; every date is read in Bucharest time, wherever the code runs.
 */

const TIME_ZONE = 'Europe/Bucharest'

/** The server's name for a map nobody named. */
const SERVER_UNTITLED_MAP = 'Untitled map'

const intlLocale = (locale: string) => (locale === 'en' ? 'en-GB' : 'ro-RO')

const formatters = new Map<string, Intl.DateTimeFormat>()

function dateFormat(locale: string, kind: 'day' | 'time' | 'short' | 'long' | 'full'): Intl.DateTimeFormat {
  const key = `${locale}:${kind}`
  const cached = formatters.get(key)
  if (cached) return cached
  const options: Readonly<Record<typeof kind, Intl.DateTimeFormatOptions>> = {
    // Year-month-day, as a key to compare days by.
    day: { year: 'numeric', month: '2-digit', day: '2-digit' },
    time: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    short: { day: 'numeric', month: 'short' },
    long: { day: 'numeric', month: 'short', year: 'numeric' },
    full: { dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23' },
  }
  const format = new Intl.DateTimeFormat(kind === 'day' ? 'en-CA' : intlLocale(locale), { timeZone: TIME_ZONE, ...options[kind] })
  formatters.set(key, format)
  return format
}

/** „2026-12-08”: the day in Bucharest. */
const dayKey = (at: number) => dateFormat('', 'day').format(at)

/** The day before a `dayKey`, by the calendar (a day with a clock change is not 24 hours long). */
function dayBefore(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10)
}

export type WhenParts = { readonly kind: 'today' | 'yesterday'; readonly time: string } | { readonly kind: 'date'; readonly date: string }

/** „azi, 14:32”, „ieri, 09:10”, „5 dec.”, „14 oct. 2025”: no seconds, the year only when it is not this one (R13-M7). */
export function whenParts({ iso, now, locale }: { readonly iso: string; readonly now: number; readonly locale: string }): WhenParts {
  const at = Date.parse(iso)
  if (!Number.isFinite(at) || !Number.isFinite(now)) return { kind: 'date', date: '' }
  const day = dayKey(at)
  const today = dayKey(now)
  if (day === today) return { kind: 'today', time: dateFormat(locale, 'time').format(at) }
  if (day === dayBefore(today)) return { kind: 'yesterday', time: dateFormat(locale, 'time').format(at) }
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  return { kind: 'date', date: dateFormat(locale, sameYear ? 'short' : 'long').format(at) }
}

/** The whole date and time, for a date's `title`. */
export function fullDate({ iso, locale }: { readonly iso: string; readonly locale: string }): string {
  const at = Date.parse(iso)
  return Number.isFinite(at) ? dateFormat(locale, 'full').format(at) : ''
}

export type AgeParts = { readonly kind: 'now' } | { readonly kind: 'minutes' | 'hours'; readonly count: number } | { readonly kind: 'when'; readonly when: WhenParts }

/** „acum”, „acum 2 ore”, then the date: for drafts kept in this browser, where the age is what matters. */
export function ageParts({ iso, now, locale }: { readonly iso: string; readonly now: number; readonly locale: string }): AgeParts {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000)
  if (Number.isFinite(minutes)) {
    if (minutes < 1) return { kind: 'now' }
    if (minutes < 60) return { kind: 'minutes', count: minutes }
    const hours = Math.round(minutes / 60)
    if (hours < 24) return { kind: 'hours', count: hours }
  }
  return { kind: 'when', when: whenParts({ iso, now, locale }) }
}

const numberFormats = new Map<string, Intl.NumberFormat>()

/** „3.186” in Romanian, „3,186” in English. */
export function formatCount({ value, locale }: { readonly value: number; readonly locale: string }): string {
  const format = numberFormats.get(locale) ?? new Intl.NumberFormat(intlLocale(locale))
  numberFormats.set(locale, format)
  return format.format(value)
}

/** A map with no name of its own: an empty title or the server's default. */
export function isUntitledMap(title: string): boolean {
  const trimmed = title.trim()
  return trimmed === '' || trimmed === SERVER_UNTITLED_MAP
}
