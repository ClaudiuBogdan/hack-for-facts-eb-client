import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'

const shortNames = new Map<string, readonly string[]>()
const longNames = new Map<string, readonly string[]>()

function names(cache: Map<string, readonly string[]>, month: 'short' | 'long'): readonly string[] {
  const locale = hubNumberLocale()
  let list = cache.get(locale)
  if (!list) {
    const formatter = new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' })
    list = Array.from({ length: 12 }, (_, index) => formatter.format(new Date(Date.UTC(2024, index, 1))).replace('.', ''))
    cache.set(locale, list)
  }
  return list
}

/** The twelve months' short names in the page's language, without their full stop: a chart's axis. */
export function shortMonthNames(): readonly string[] {
  return names(shortNames, 'short')
}

/** The twelve months' names in the page's language, for a sentence. */
export function monthNames(): readonly string[] {
  return names(longNames, 'long')
}
