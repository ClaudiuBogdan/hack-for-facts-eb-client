import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME } from './challenge-entity-analysis-frames'
import { EntityBudgetDistributionFrame, type DistributionProps } from './entity-budget-distribution-frame'
import { countBudgetGroups } from './entity-budget-group-code'
import { distributionRows } from './entity-budget-distribution-rows'

const Distribution = lazy(() => import('./entity-budget-distribution').then(({ EntityBudgetDistribution }) => ({ default: EntityBudgetDistribution })))

function BudgetHydrated({ onMount }: { readonly onMount: () => void }) {
  useEffect(onMount, [onMount])
  return null
}

export function EntityBudgetDistributionSection({ isHydrated, ...props }: DistributionProps & { readonly isHydrated: boolean }) {
  const { state, lineItems } = props
  const { treemapAccountCategory, expenseType, excludeTransfers, treemapPrimary, treemapPath, treemapDepth } = state
  const rows = useMemo(
    () => distributionRows(lineItems, { treemapAccountCategory, expenseType, excludeTransfers }),
    [lineItems, treemapAccountCategory, expenseType, excludeTransfers],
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
  const budget = (onHydrated?: () => void) => (
    <Suspense fallback={placeholder}>
      <Distribution {...props} lineItems={rows} groupCount={groupCount} />
      {onHydrated && <BudgetHydrated onMount={onHydrated} />}
    </Suspense>
  )
  // React can discard streamed rows if the boundary receives an update before hydration.
  // Hold its initial element until commit, then apply the latest props and release the snapshot.
  const [initialBudget, setInitialBudget] = useState<ReactNode>(() =>
    isHydrated ? null : budget(() => setInitialBudget(null)),
  )
  return (
    <div className="space-y-3">
      <Card className={CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME}>{initialBudget ?? budget()}</Card>
    </div>
  )
}
