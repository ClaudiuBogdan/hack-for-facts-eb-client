import { getUserLocale } from '@/lib/utils'

/**
 * The day the ministry's financial percentages describe, in every list since
 * (PNRR-X7XQ). When a new list brings newer ones, the website needs a release
 * with their date before that list is served.
 */
export const PAID_PERCENTAGES_AS_OF = '2025-10-31'

/** "October 2025": the month at whose end the financial percentages stand. */
export function getPaidMonth(): string {
  return new Intl.DateTimeFormat(getUserLocale() === 'ro' ? 'ro-RO' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${PAID_PERCENTAGES_AS_OF}T00:00:00Z`),
  )
}
