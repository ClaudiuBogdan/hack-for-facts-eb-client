import { plural } from '@lingui/core/macro'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { parliamentIntlLocale } from '../lib/formatting'

/**
 * Numbers and days on the bills list, in the page's language: a count ("3.353", "3,353"), a count of bills with a
 * capped total said as what it is ("peste 10.000 de proiecte"), and the day of a last step ("7 dec. 2026").
 */
export function useBillsCountFormat() {
  const locale = parliamentIntlLocale(useParliamentLocale())
  const numbers = new Intl.NumberFormat(locale)
  const days = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return {
    formatCount: (count: number) => numbers.format(count),
    billsCountText: (total: number, estimated: boolean) =>
      estimated
        ? plural(total, { one: 'peste # proiect', few: 'peste # proiecte', other: 'peste # de proiecte' })
        : plural(total, { one: '# proiect', few: '# proiecte', other: '# de proiecte' }),
    /** A date-only value as the day it names, on the server and in every browser. */
    shortDay: (isoDate: string) => days.format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)),
  }
}
