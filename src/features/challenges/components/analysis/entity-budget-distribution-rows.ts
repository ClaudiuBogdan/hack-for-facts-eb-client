import type { ExecutionLineItem } from '@/lib/api/entities'
import type { ChallengeEntityAnalysisExpenseType } from '@/features/challenges/schemas/challenge-entity-analysis-route-search-schema'
import { isTransferRow } from './entity-transfers'

type DistributionRow = Pick<ExecutionLineItem, 'account_category' | 'expense_type' | 'amount' | 'functionalClassification' | 'economicClassification'>

/** The rows the breakdown (treemap and grouped list) shows: one side, its expense type, and expense transfers unless left out. */
export function distributionRows<T extends DistributionRow>(
  lineItems: readonly T[],
  { treemapAccountCategory, expenseType, excludeTransfers = false }: {
    readonly treemapAccountCategory: 'ch' | 'vn'
    readonly expenseType?: ChallengeEntityAnalysisExpenseType
    readonly excludeTransfers?: boolean
  },
): T[] {
  return lineItems.filter(row => row.account_category === treemapAccountCategory &&
    (treemapAccountCategory !== 'ch' || !expenseType || row.expense_type === expenseType) &&
    // Leaving transfers out touches expenses alone (the cards say income has no change).
    (!excludeTransfers || row.account_category !== 'ch' || !isTransferRow(row)))
}
