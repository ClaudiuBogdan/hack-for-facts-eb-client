import { lazy, Suspense, useMemo } from 'react'
import { Card } from '@/components/ui/card'
import { CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME } from './challenge-entity-analysis-frames'
import { EntityBudgetDistributionFrame, type DistributionProps } from './entity-budget-distribution-frame'
import { countBudgetGroups } from './entity-budget-group-code'

const Distribution = lazy(() => import('./entity-budget-distribution').then(({ EntityBudgetDistribution }) => ({ default: EntityBudgetDistribution })))

export function EntityBudgetDistributionSection(props: DistributionProps) {
  const { state, lineItems } = props
  const { treemapAccountCategory, expenseType, treemapPrimary, treemapPath, treemapDepth } = state
  const rows = useMemo(
    () => lineItems.filter(row => row.account_category === treemapAccountCategory &&
      (treemapAccountCategory !== 'ch' || !expenseType || row.expense_type === expenseType)),
    [lineItems, treemapAccountCategory, expenseType],
  )
  const groupCount = useMemo(
    () => countBudgetGroups(rows, treemapPrimary, treemapDepth),
    [rows, treemapPrimary, treemapDepth],
  )
  const pivoted = treemapPath.some(code => code.split('.').length >= 3)
  const activePrimary = pivoted ? (treemapPrimary === 'fn' ? 'ec' : 'fn') : treemapPrimary
  const placeholder = (
    <EntityBudgetDistributionFrame
      {...props}
      lineItems={rows}
      activePrimary={activePrimary}
      drilled={treemapPath.length > 0}
      groupCount={groupCount}
    />
  )
  return (
    <div className="space-y-3">
      <Card className={CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME}>
        <Suspense fallback={placeholder}>
          <Distribution {...props} lineItems={rows} groupCount={groupCount} />
        </Suspense>
      </Card>
    </div>
  )
}
