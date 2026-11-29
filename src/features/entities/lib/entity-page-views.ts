/**
 * The entity page's views whose content is the budget (the KPI cards and the
 * financial evolution): the default `main-info` and the legacy names that
 * normalise to it. Contracts, commitments, INS and profile show other data, so
 * the head quotes no budget figures there and the markdown answers in HTML.
 */
const BUDGET_VIEWS: ReadonlySet<string | undefined> = new Set([undefined, 'main-info', 'overview', 'map', 'income-trends', 'expense-trends'])

export function isEntityBudgetView(view: string | undefined): boolean {
  return BUDGET_VIEWS.has(view)
}

/**
 * An entity's CUI as its one address spells it: digits only, no leading zeros.
 * "RO4267117", " 4267117" and "04267117" name the same entity (the API reads
 * them all as 4267117); anything else is no CUI at all. Null for no CUI.
 */
export function canonicalEntityCui(raw: string): string | null {
  const compact = raw.replace(/\s+/gu, '').replace(/^ro/iu, '')
  if (!/^\d{1,10}$/u.test(compact)) return null
  const digits = compact.replace(/^0+/u, '')
  return digits === '' ? null : digits
}
