import { t } from '@lingui/core/macro'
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
