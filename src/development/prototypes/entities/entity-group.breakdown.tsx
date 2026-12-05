import { useMemo, useState } from 'react'
import { t } from '@lingui/core/macro'

import { BudgetTreemap } from '@/components/budget-explorer/BudgetTreemap'
import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import { useTreemapDrilldown } from '@/components/budget-explorer/useTreemapDrilldown'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME, CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { ChallengeEntityGroupedLineItems } from '@/features/challenges/components/analysis/challenge-entity-grouped-line-items'
import type { ChallengeEntityMarkdownExportPageContext } from '@/features/challenges/components/analysis/challenge-entity-markdown-export'
import { DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES } from '@/lib/analytics-defaults'
import type { ReportPeriodInput } from '@/schemas/reporting'
import { isTransferRow, toLineItems, useGroupBreakdown, type GroupFilterBase, type ReadState } from './entity-group.data'
import { SectionError } from './entity-group.parts'

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'
const NO_ROWS: readonly AggregatedNode[] = []

function BreakdownSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <Skeleton className="h-[600px] w-full rounded-md" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-36 rounded-full" />
        <Skeleton className="h-9 w-56 rounded-full" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

/**
 * The entity page's breakdown card on the group's rows: the treemap and the grouped lines, the income/expense and the
 * functional/economic pills. No depth, expense type, amount filter or analytics modal in the prototype. Keyed by the
 * group by its parent, so a new group starts at the top level.
 */
export function GroupBreakdownCard({
  base,
  reportPeriod,
  year,
  title,
  expenseRows,
  excludeTransfers,
}: {
  readonly base: GroupFilterBase
  readonly reportPeriod: ReportPeriodInput
  /** The report period's year, for the grouped lines and the export. */
  readonly year: number
  /** The page's title, for the Markdown export's entity line. */
  readonly title: string
  /** The expense rows, read by the page (the transfers text needs them whatever the card shows). */
  readonly expenseRows: ReadState<readonly AggregatedNode[]>
  /** Variant `banda`: codes 51.01 and 51.02 left out of the breakdown only. */
  readonly excludeTransfers: boolean
}) {
  const [accountCategory, setAccountCategory] = useState<'ch' | 'vn'>('ch')
  const [primary, setPrimary] = useState<'fn' | 'ec'>('fn')
  const [path, setPath] = useState<string[]>([])
  const incomeRows = useGroupBreakdown(base, reportPeriod, 'vn', accountCategory === 'vn')
  const rows = accountCategory === 'vn' ? incomeRows : expenseRows

  const readyRows = rows.kind === 'ready' ? rows.data : NO_ROWS
  const shownRows = useMemo(
    () => (accountCategory === 'ch' && excludeTransfers ? readyRows.filter((row) => !isTransferRow(row)) : readyRows),
    [accountCategory, excludeTransfers, readyRows],
  )
  const nodes = useMemo(() => [...shownRows], [shownRows])
  const lineItems = useMemo(() => toLineItems(shownRows, accountCategory), [shownRows, accountCategory])

  const { activePrimary, treemapData, breadcrumbs, excludedItemsSummary, onNodeClick, onBreadcrumbClick } = useTreemapDrilldown({
    nodes,
    preserveUnclassified: accountCategory === 'ch',
    initialPrimary: primary,
    initialPath: path,
    rootDepth: 2,
    onPathChange: setPath,
  })

  const isIncome = accountCategory === 'vn'
  const toggleCategory = () => {
    setAccountCategory(isIncome ? 'ch' : 'vn')
    setPrimary('fn')
    setPath([])
  }
  const togglePrimary = () => {
    setPrimary(primary === 'fn' ? 'ec' : 'fn')
    setPath([])
  }

  const subtitleParts = [
    isIncome ? t`Cum sunt grupate veniturile` : activePrimary === 'ec' ? t`Pe ce s-au cheltuit banii` : t`Cum s-au cheltuit banii`,
    ...(base.reportType === 'DETAILED' ? [t`Raport: detaliat`] : []),
    ...(base.measure === 'per_capita' ? [t`Normalizare: per capita`] : []),
    ...(!isIncome && excludeTransfers ? [t`fără transferuri (51.01, 51.02)`] : []),
  ]
  const cardTitle = isIncome ? t`Distribuția veniturilor` : t`Distribuția cheltuielilor`
  const subtitle = subtitleParts.join(' · ')

  const exportContext: ChallengeEntityMarkdownExportPageContext = {
    locale: 'ro',
    // Single-entity context: the group's title, and its CUIs on the CUI line (see RATIONALE).
    entity: { name: title, cui: base.cuis.join(', ') },
    filters: {
      year,
      reportType: base.reportType,
      normalization: base.measure,
      currency: 'RON',
      inflationAdjusted: false,
      treemapAccountCategory: accountCategory,
      budgetTotal: shownRows.reduce((sum, row) => sum + row.amount, 0),
      treemapPrimary: primary,
      currentTreemapPrimary: activePrimary,
      treemapDepth: 'chapter',
      breadcrumbs,
      ...(!isIncome && excludeTransfers ? { excludedEconomicCodes: [...DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES] } : {}),
    },
    treemap: { title: cardTitle, subtitle, visibleNodes: treemapData },
  }

  return (
    <Card className={CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME} data-testid="entity-group-breakdown">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle className="text-xl font-black tracking-tight">{cardTitle}</CardTitle>
          <p className="text-sm font-medium text-muted-foreground">{subtitle}</p>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {rows.kind === 'loading' ? (
          <BreakdownSkeleton />
        ) : rows.kind === 'error' ? (
          <SectionError className="min-h-[200px]" text={isIncome ? t`Nu am putut citi distribuția veniturilor.` : t`Nu am putut citi distribuția cheltuielilor.`} onRetry={rows.retry} />
        ) : (
          <div className="-mx-4 px-4 sm:mx-0 sm:px-0">
            <BudgetTreemap
              data={treemapData}
              primary={activePrimary}
              onNodeClick={onNodeClick}
              onBreadcrumbClick={onBreadcrumbClick}
              path={breadcrumbs}
              normalization={base.measure}
              currency="RON"
              inflationAdjusted={false}
              excludedItemsSummary={excludedItemsSummary}
            />
          </div>
        )}

        <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
          <Button type="button" variant="outline" size="sm" className={PILL} onClick={toggleCategory}>
            {isIncome ? t`Arată cheltuieli` : t`Arată venituri`}
          </Button>
          {isIncome ? null : (
            <Button type="button" variant="outline" size="sm" className={PILL} onClick={togglePrimary}>
              {activePrimary === 'ec' ? t`Arată cum s-au cheltuit banii` : t`Arată pe ce s-au cheltuit banii`}
            </Button>
          )}
        </div>

        {rows.kind === 'ready' ? (
          <ChallengeEntityGroupedLineItems
            accountTitle={isIncome ? t`Venituri` : t`Cheltuieli`}
            lineItems={lineItems}
            accountCategory={accountCategory}
            groupBy={primary}
            depth="chapter"
            currentYear={year}
            normalizationOptions={{ normalization: base.measure, currency: 'RON', inflation_adjusted: false }}
            exportContext={exportContext}
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
