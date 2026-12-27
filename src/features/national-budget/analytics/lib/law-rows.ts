import type { BudgetApprovedCodes, BudgetApprovedRecord } from '@/schemas/national-budget-api'

export const blank = (value: string | null | undefined) => !value || value.trim() === ''
export const economicCode = (codes: BudgetApprovedCodes) => (codes.grupa ?? '').trim() || (codes.titlu ?? '').trim()
/** A chapter's own total row: every code below the chapter blank. */
export const chapterLevel = (codes: BudgetApprovedCodes) => blank(codes.subcapitol) && blank(codes.paragraf) && economicCode(codes) === '' && blank(codes.articol) && blank(codes.alineat)
/** A title (or a group of titles) under a chapter: no article. */
export const titleLevel = (codes: BudgetApprovedCodes) => blank(codes.subcapitol) && blank(codes.paragraf) && economicCode(codes) !== '' && blank(codes.articol) && blank(codes.alineat)

export type LawView = 'all' | 'chapters' | 'authority' | 'printed'

/** Apply the table's existing inclusion rules before serializing query data.
 * The law's own total, order, exact values and citations stay intact.
 * A drilldown is a new, chapter-specific query. */
export function rowsForLawView(rows: readonly BudgetApprovedRecord[], view: LawView) {
  if (view === 'all') return rows
  // The early revenue total stores its fund in subcapitol. Keep that row with the chapter-level figures.
  if (view === 'printed') return rows.filter(({ codes }) => chapterLevel(codes) || codes.capitol === '0001')
  return rows.filter(({ codes }) =>
    chapterLevel(codes) || (view === 'authority' && codes.capitol === '5001' && titleLevel(codes)),
  )
}
