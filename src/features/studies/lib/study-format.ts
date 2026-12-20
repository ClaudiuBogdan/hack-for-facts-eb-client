import type { StudyClaim, StudyLocale } from '../registry/study-types'

function intlLocale(locale: StudyLocale): string {
  return locale === 'en' ? 'en-GB' : 'ro-RO'
}

/**
 * A share as the study prints it: two decimals, the reader's separators and the
 * site's `%` with no space (`68,40%`, `68.40%`), as the INS and landing formatters write it.
 */
export function formatStudyPercent(value: number, locale: StudyLocale): string {
  return `${new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}%`
}

export function formatStudyCount(value: number, locale: StudyLocale): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 0 }).format(value)
}

export function formatStudyClaim(claim: StudyClaim, locale: StudyLocale): string {
  if (claim.unit === 'ratio') {
    return new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(claim.value)
  }
  return claim.unit === 'percent' ? formatStudyPercent(claim.value, locale) : formatStudyCount(claim.value, locale)
}

/** A date the way the reader writes it (`7 decembrie 2026`). */
export function formatStudyDate(isoDate: string, locale: StudyLocale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`))
}
