/** How much of an institution's own report, the one its page opens with, a view holds: all of it, its own money without the institutions under it, one funder's, or both limits at once. */
export type BudgetPart = 'whole' | 'own' | 'funder' | 'both'

/**
 * The part a share picture of the view shows and names, the same for the picture and for the head that describes it. Null where there is no
 * such picture: for a report that is neither the institution's own nor of its own money alone, and for a part without figures, since
 * „no data" is said of an institution, never of a part of its money.
 */
export function sharedBudgetPart({ ownReport, shownReport, mainCreditorCui, spent }: {
  readonly ownReport: string | null | undefined
  readonly shownReport: string | null | undefined
  readonly mainCreditorCui?: string
  /** What the view says was spent; null when it has no figure. */
  readonly spent: number | null | undefined
}): BudgetPart | null {
  const own = !ownReport || shownReport === ownReport
  if (!own && shownReport !== 'DETAILED') return null
  if (own && !mainCreditorCui) return 'whole'
  if (spent === null) return null
  return own ? 'funder' : mainCreditorCui ? 'both' : 'own'
}
