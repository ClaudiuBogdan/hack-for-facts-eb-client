import { t } from '@lingui/core/macro'
import { getUserLocale } from '@/lib/utils'
import type { PnrrComparison } from '@/schemas/pnrr'

export function getComparisonName(comparison: PnrrComparison): string {
  switch (comparison) {
    case 'low-after-end':
      return t`Under 30% done, after the end date`
    case 'paid-at-zero':
      return t`Payments at 0% done`
    case 'over-100-paid':
      return t`Over 100% paid`
    case 'paid-far-ahead':
      return t`Paid far ahead of what is done`
  }
}

/** What the comparison compares, and the harmless reason it can have. */
export function getComparisonText(comparison: PnrrComparison): string {
  switch (comparison) {
    case 'low-after-end':
      return t`The end date in the list has passed and technical progress is below 30%.`
    case 'paid-at-zero':
      return t`Technical progress is 0%, but there are payments. It can be an advance or a report that is behind.`
    case 'over-100-paid':
      return t`The published financial progress is above 100%. The amount in the list may be old, or it can be an error.`
    case 'paid-far-ahead':
      return t`Financial progress is more than 50 percentage points above technical progress. It can be an advance or a report that is behind.`
  }
}

/**
 * The day the ministry's financial percentages describe, in every list since
 * (PNRR-X7XQ). When a new list brings newer ones, the website needs a release
 * with their date before that list is served.
 */
const PAID_PERCENTAGES_AS_OF = '2025-10-31'

/** "October 2025": the month at whose end the financial percentages stand. */
export function getPaidMonth(): string {
  return new Intl.DateTimeFormat(getUserLocale() === 'ro' ? 'ro-RO' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${PAID_PERCENTAGES_AS_OF}T00:00:00Z`),
  )
}
