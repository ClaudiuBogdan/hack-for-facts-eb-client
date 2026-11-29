import { t } from '@lingui/core/macro'
import type { ReportPeriodType } from '@/schemas/reporting'

/**
 * A year that is not over yet holds only the months reported so far, so a
 * year view must not show it as a whole year (root, owner, 28 November 2026):
 * the calendar's current year, and any later one, is partial. No month is
 * said, since the API gives none; the entity page's chart, its KPI cards, its
 * table and its Markdown view use this rule and the words „{label} (parțial)”.
 */
export function isPartialYear(label: string, periodType: ReportPeriodType, now: Date = new Date()): boolean {
  return periodType === 'YEAR' && /^\d{4}$/.test(label) && Number(label) >= now.getUTCFullYear()
}

/** „2026 (parțial)”: a partial year's label, in the words the chart and the KPI cards share. */
export function partialPeriodLabel(label: string): string {
  return t`${label} (parțial)`
}
