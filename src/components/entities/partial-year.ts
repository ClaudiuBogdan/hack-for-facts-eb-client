import { t } from '@lingui/core/macro'
import type { ReportPeriodType } from '@/schemas/reporting'

/**
 * A year that is not over yet holds only the months reported so far, so a
 * year view must not show it as a whole year (root, owner, 28 November 2026).
 * No month is said, since the API gives none; the entity page's chart, its KPI
 * cards, its table, its Markdown view and its WebMCP tools use this rule and
 * the words „{label} (parțial)”.
 *
 * Which years are partial comes from the data when the page has it:
 * `latestCompleteYear` is the newest year whose twelve months are loaded (the
 * API's `Entity.budget.latestCompleteYear`, the same year for every entity), so
 * a year stays partial until its December reports arrive, also in January.
 * Being the dataset's year, it is not the entity's own: an entity whose
 * December arrives late shows its year whole once the dataset's December is in.
 * Without it, the calendar decides: its current year, and any later one.
 */
export function isPartialYear(label: string, periodType: ReportPeriodType, now: Date = new Date(), latestCompleteYear?: number | null): boolean {
  if (periodType !== 'YEAR' || !/^\d{4}$/.test(label)) return false
  return typeof latestCompleteYear === 'number' ? Number(label) > latestCompleteYear : Number(label) >= now.getUTCFullYear()
}

/** „2026 (parțial)”: a partial year's label, in the words the chart and the KPI cards share. */
export function partialPeriodLabel(label: string): string {
  return t`${label} (parțial)`
}
