import { Suspense, useMemo, useState } from 'react'
import { t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'

import { BudgetTreemap } from '@/components/budget-explorer/BudgetTreemap'
import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import { useTreemapDrilldown } from '@/components/budget-explorer/useTreemapDrilldown'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME, CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { ChallengeEntityCategoryEvolution } from '@/features/challenges/components/analysis/challenge-entity-category-evolution'
import { ChallengeEntityGroupedLineItems } from '@/features/challenges/components/analysis/challenge-entity-grouped-line-items'
import type { ChallengeEntityMarkdownExportPageContext } from '@/features/challenges/components/analysis/challenge-entity-markdown-export'
import type { ChallengeEntityReportControlsChange } from '@/features/challenges/components/analysis/challenge-entity-report-controls'
import { DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES } from '@/lib/analytics-defaults'
import type { NormalizationOptions } from '@/lib/normalization'
import type { ReportPeriodInput, ReportPeriodType, TMonth, TQuarter } from '@/schemas/reporting'
import { groupBreakdownQueryOptions, isTransferRow, toLineItems, type GroupFilterBase } from '../api/group-queries'
import { GroupSectionError } from './group-messages'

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

type GroupBreakdownProps = {
  readonly base: GroupFilterBase
  readonly reportPeriod: ReportPeriodInput
  /** The report period's year, for the grouped lines and the export. */
  readonly year: number
  /** The evolution's period and the view's period, for the evolution by category. */
  readonly trendPeriod: ReportPeriodInput
  readonly periodType: ReportPeriodType
  readonly quarter: TQuarter
  readonly month: TMonth
  /** The page's normalization (the measure, RON, nominal), as its other sections get it. */
  readonly normalization: NormalizationOptions
  /** The page's period controls' handler: a period picked on the evolution by category writes the address. */
  readonly onPeriodChange: (patch: ChallengeEntityReportControlsChange) => void
  /** The page's title, for the Markdown export's entity line. */
  readonly title: string
  readonly locale: 'ro' | 'en'
  /** Transfers left out: the expense rows on 51.01 and 51.02 are not shown (income and the evolution stay whole). */
  readonly excludeTransfers: boolean
}

/**
 * The breakdown waits here for the classification names (`classificationTree` throws until they have loaded): with no boundary of its own
 * the whole page would hide meanwhile, and a window open over it would lose letters. It waits as it does for its rows, so nothing moves.
 * What stands in for it is dropped as the names come, with any choice made in it: its buttons are off.
 */
export function GroupBreakdown(props: GroupBreakdownProps) {
  return (
    <Suspense fallback={<BreakdownSections {...props} withoutNames />}>
      <BreakdownSections {...props} />
    </Suspense>
  )
}

type BreakdownSectionsProps = GroupBreakdownProps & {
  /** The names are on their way: drawn as if the rows were too, since only rows need names. */
  readonly withoutNames?: boolean
}

/**
 * The entity page's breakdown card on the group's rows: the treemap and the grouped lines, the income/expense and the
 * functional/economic pills. The income rows are read only once the reader asks for them. With transfers left out, the
 * expense rows on their codes are filtered out here (no other read), as the approved prototype does. After it, the
 * entity page's evolution by category, on the whole list.
 */
function BreakdownSections({
  base,
  reportPeriod,
  year,
  trendPeriod,
  periodType,
  quarter,
  month,
  normalization,
  onPeriodChange,
  title,
  locale,
  excludeTransfers,
  withoutNames = false,
}: BreakdownSectionsProps) {
  const [accountCategory, setAccountCategory] = useState<'ch' | 'vn'>('ch')
  const [primary, setPrimary] = useState<'fn' | 'ec'>('fn')
  const [path, setPath] = useState<string[]>([])
  // A drilled path may point at rows the switch removes: going in or out starts the treemap from its top.
  const [pathExclusion, setPathExclusion] = useState(excludeTransfers)
  if (pathExclusion !== excludeTransfers) {
    setPathExclusion(excludeTransfers)
    setPath([])
  }
  const rows = useQuery(groupBreakdownQueryOptions(base, reportPeriod, accountCategory))
  const rowsData = withoutNames ? undefined : rows.data
  // The evolution's own toggles, local as the treemap's; its rows are the same breakdown read (one key per category).
  const [evolutionCategory, setEvolutionCategory] = useState<'ch' | 'vn'>('ch')
  const [evolutionPrimary, setEvolutionPrimary] = useState<'fn' | 'ec'>('fn')
  const evolutionRows = useQuery(groupBreakdownQueryOptions(base, reportPeriod, evolutionCategory))
  const evolutionData = withoutNames ? undefined : evolutionRows.data
  const evolutionLineItems = useMemo(
    () => (evolutionData === undefined ? undefined : [...toLineItems(evolutionData, evolutionCategory)]),
    [evolutionData, evolutionCategory],
  )
  const [firstCui = ''] = base.cuis

  const readyRows = rowsData ?? NO_ROWS
  const withoutTransfers = accountCategory === 'ch' && excludeTransfers
  const shownRows = useMemo(() => (withoutTransfers ? readyRows.filter((row) => !isTransferRow(row)) : readyRows), [withoutTransfers, readyRows])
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
    // From what is on the screen: a deep drill crosses over by itself, and the button names the other side of that.
    setPrimary(activePrimary === 'fn' ? 'ec' : 'fn')
    setPath([])
  }

  const subtitle = [
    isIncome ? t`Cum sunt grupate veniturile` : activePrimary === 'ec' ? t`Pe ce s-au cheltuit banii` : t`Cum s-au cheltuit banii`,
    ...(base.reportType === 'DETAILED' ? [t`Raport: detaliat`] : []),
    ...(base.measure === 'per_capita' ? [t`Normalizare: per capita`] : []),
  ].join(' · ')
  const cardTitle = isIncome ? t`Distribuția veniturilor` : t`Distribuția cheltuielilor`

  const exportContext: ChallengeEntityMarkdownExportPageContext = {
    locale,
    // The export's single-entity form: the group's title, and its CUIs on the CUI line.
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
      ...(withoutTransfers ? { excludedEconomicCodes: [...DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES] } : {}),
    },
    treemap: { title: cardTitle, subtitle, visibleNodes: treemapData },
  }

  const evolution = (
    <ChallengeEntityCategoryEvolution
      locale={locale}
      entityCui={firstCui}
      entityCuis={base.cuis}
      lineItems={evolutionLineItems}
      reportPeriod={reportPeriod}
      lineItemsFallback={
        evolutionRows.isError ? (
          <GroupSectionError
            className="min-h-[200px]"
            text={evolutionCategory === 'vn' ? t`Nu am putut citi distribuția veniturilor.` : t`Nu am putut citi distribuția cheltuielilor.`}
            onRetry={() => void evolutionRows.refetch()}
          />
        ) : undefined
      }
      hasLineItemsError={evolutionRows.isError}
      currentYear={year}
      reportType={base.reportType}
      periodType={periodType}
      trendPeriod={trendPeriod}
      queryNormalizationOptions={normalization}
      displayNormalizationOptions={normalization}
      onPeriodChange={onPeriodChange}
      selectedQuarter={quarter}
      selectedMonth={month}
      accountCategory={evolutionCategory}
      primary={evolutionPrimary}
      onStateChange={(patch) => {
        if (patch.evolutionAccountCategory !== undefined) setEvolutionCategory(patch.evolutionAccountCategory)
        if (patch.evolutionPrimary !== undefined) setEvolutionPrimary(patch.evolutionPrimary)
      }}
    />
  )

  return (
    <>
      <Card className={CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME} data-testid="entity-group-breakdown">
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-xl font-black tracking-tight">{cardTitle}</CardTitle>
            <p className="text-sm font-medium text-muted-foreground">{subtitle}</p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {rows.isError ? (
            <GroupSectionError
              className="min-h-[200px]"
              text={isIncome ? t`Nu am putut citi distribuția veniturilor.` : t`Nu am putut citi distribuția cheltuielilor.`}
              onRetry={() => void rows.refetch()}
            />
          ) : rowsData === undefined ? (
            <BreakdownSkeleton />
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
            <Button type="button" variant="outline" size="sm" className={PILL} disabled={withoutNames} onClick={toggleCategory}>
              {isIncome ? t`Arată cheltuieli` : t`Arată venituri`}
            </Button>
            {isIncome ? null : (
              <Button type="button" variant="outline" size="sm" className={PILL} disabled={withoutNames} onClick={togglePrimary}>
                {activePrimary === 'ec' ? t`Arată cum s-au cheltuit banii` : t`Arată pe ce s-au cheltuit banii`}
              </Button>
            )}
          </div>

          {rowsData === undefined ? null : (
            <ChallengeEntityGroupedLineItems
              accountTitle={isIncome ? t`Venituri` : t`Cheltuieli`}
              lineItems={lineItems}
              accountCategory={accountCategory}
              groupBy={primary}
              depth="chapter"
              normalizationOptions={{ normalization: base.measure, currency: 'RON', inflation_adjusted: false }}
              exportContext={exportContext}
            />
          )}
        </CardContent>
      </Card>

      {/* The entity page's own part, which cannot be told that its buttons are off: a fieldset turns them off. */}
      {withoutNames ? (
        <fieldset disabled className="min-w-0">
          {evolution}
        </fieldset>
      ) : (
        evolution
      )}
    </>
  )
}
