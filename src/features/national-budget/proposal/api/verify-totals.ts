import type { BudgetApprovedTotalCell } from '@/schemas/national-budget-api'
import { env } from '@/config/env'
import { budgetEdition } from './edition-2027'
import { institutions, total } from './proposal'

const { editionId, snapshot } = budgetEdition(env.VITE_API_URL)

// This edition is immutable. A newer catalog can include other years or the enacted law.
// Never splice a different edition, credit type or partial response into the published flow.
export function reconcileTotals(cells: readonly BudgetApprovedTotalCell[], expectedEdition = editionId) {
  const values = new Map<string | null, number>()
  for (const cell of cells) {
    const code = cell.authorityCode
    const key = code === null ? 'EXPENDITURE_5001_STATE_BUDGET' : 'AUTHORITY_EXPENDITURE_5001'
    if (
      cell.edition.id !== expectedEdition ||
      cell.edition.budgetYear !== 2027 ||
      cell.measureYear !== 2027 ||
      cell.measure !== 'APPROVED' ||
      cell.fund !== 'STATE_BUDGET' ||
      cell.creditType !== 'BUDGET_CREDITS' ||
      cell.total !== key ||
      cell.unit !== 'RON' ||
      cell.status !== 'AVAILABLE' ||
      cell.matchCount !== 1 ||
      values.has(code) ||
      cell.value === null ||
      !/^\d+$/.test(cell.value) ||
      !Number.isSafeInteger(Number(cell.value))
    )
      throw new Error('Invalid 2027 budget total')
    values.set(code, Number(cell.value))
  }
  const draft27 = values.get(null)
  if (values.size !== institutions.length + 1 || draft27 !== total.draft27) throw new Error('Incomplete or inconsistent budget totals')
  for (const line of institutions) {
    const amount = values.get(line.code)
    if (amount !== line.valuesRon.draft27) throw new Error('Budget allocation mismatch for ' + line.code)
  }
  return { total, institutions }
}

export async function verifyTotals(signal: AbortSignal) {
  // The page already uses the proposal data. Only the API client needs loading on demand.
  const { fetchApprovedTotals, NationalBudgetApiError } = await import('../../analytics/api/national-budget-api')
  const read = (token: string) =>
    fetchApprovedTotals(
      {
        editionIds: [editionId],
        funds: ['STATE_BUDGET'],
        totals: ['EXPENDITURE_5001_STATE_BUDGET', 'AUTHORITY_EXPENDITURE_5001'],
        creditTypes: ['BUDGET_CREDITS'],
        measureYears: [2027],
        measures: ['APPROVED'],
      },
      token,
      signal,
    )
  const cells = await read(snapshot).catch((error) => {
    if (error instanceof NationalBudgetApiError && error.kind === 'snapshot_changed' && error.currentSnapshot) {
      return read(error.currentSnapshot)
    }
    throw error
  })
  try {
    reconcileTotals(cells)
    return true
  } catch {
    return false
  }
}
