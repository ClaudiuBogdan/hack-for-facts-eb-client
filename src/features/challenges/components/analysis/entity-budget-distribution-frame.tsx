import type { ReactNode, RefObject } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { budgetHeading, CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH, getExpenseTypeLabel } from './entity-budget-distribution-labels'
import { BudgetGroupFrame } from './entity-budget-group-frame'
import { EntityTreemapPending } from '@/components/budget-explorer/budget-treemap-frame'
import type { TreemapRangeSelection } from '@/components/budget-explorer/useTreemapAmountFilter'
import { Minus, Plus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import type { EntityDetailsData, ExecutionLineItem } from '@/lib/api/entities'
import type { NormalizationOptions } from '@/lib/normalization'
import type { Currency } from '@/schemas/charts'
import type { ChallengeLocale } from '../../types'
import { CHALLENGE_ENTITY_ANALYSIS_EXPENSE_TYPE_VALUES, type ChallengeEntityAnalysisExpenseType, type ChallengeEntityAnalysisTreemapDepth } from '../../schemas/challenge-entity-analysis-route-search-schema'
import type { ChallengeEntityAnalysisPageState, ChallengeEntityReportType, ChallengeTreemapAccountCategory } from './challenge-entity-analysis-page'
import { MAP_PREVIEW_MISC_COPY, resolveChallengePageLocale, getLocalizedMapPreviewLabel } from './challenge-entity-analysis-copy'
import { CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from './challenge-entity-analysis-frames'
import type { BudgetItemAnalyticsRequest } from './budget-item-analytics-target'

const CHALLENGE_ENTITY_EXPENSE_TYPE_ORDER = [
  undefined,
  ...CHALLENGE_ENTITY_ANALYSIS_EXPENSE_TYPE_VALUES,
] as const satisfies readonly (ChallengeEntityAnalysisExpenseType | undefined)[]
const DEFAULT_TREEMAP_FILTER_STATE = {
  reportType: 'PRINCIPAL_AGGREGATED',
  normalization: 'total',
  treemapAccountCategory: 'ch',
  expenseType: undefined,
  treemapPrimary: 'fn',
  treemapDepth: 'chapter',
} as const satisfies Pick<
  ChallengeEntityAnalysisPageState,
  | 'reportType'
  | 'normalization'
  | 'treemapAccountCategory'
  | 'expenseType'
  | 'treemapPrimary'
  | 'treemapDepth'
>

function getTreemapPrimaryCtaLabel(
  locale: ChallengeLocale | undefined,
  accountCategory: ChallengeTreemapAccountCategory,
  activePrimary: 'fn' | 'ec',
) {
  const pageCopy = MAP_PREVIEW_MISC_COPY[resolveChallengePageLocale(locale)]

  if (accountCategory === 'vn') {
    return activePrimary === 'ec'
      ? pageCopy.showGroupedRevenue
      : pageCopy.showRevenueSources
  }

  return activePrimary === 'ec'
    ? pageCopy.showGroupedSpending
    : pageCopy.showSpendingUses
}

function getNextExpenseType(
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
): ChallengeEntityAnalysisExpenseType | undefined {
  const currentIndex = CHALLENGE_ENTITY_EXPENSE_TYPE_ORDER.indexOf(expenseType)
  const nextIndex =
    currentIndex === -1
      ? 0
      : (currentIndex + 1) % CHALLENGE_ENTITY_EXPENSE_TYPE_ORDER.length

  return CHALLENGE_ENTITY_EXPENSE_TYPE_ORDER[nextIndex]
}

function hasNonDefaultTreemapFilters(
  state: Pick<
    ChallengeEntityAnalysisPageState,
    | 'reportType'
    | 'normalization'
    | 'treemapAccountCategory'
    | 'expenseType'
    | 'treemapPrimary'
    | 'treemapDepth'
    | 'treemapPath'
  >,
) {
  return (
    state.reportType !== DEFAULT_TREEMAP_FILTER_STATE.reportType ||
    state.normalization !== DEFAULT_TREEMAP_FILTER_STATE.normalization ||
    state.treemapAccountCategory !==
    DEFAULT_TREEMAP_FILTER_STATE.treemapAccountCategory ||
    state.expenseType !== DEFAULT_TREEMAP_FILTER_STATE.expenseType ||
    state.treemapPrimary !== DEFAULT_TREEMAP_FILTER_STATE.treemapPrimary ||
    state.treemapDepth !== DEFAULT_TREEMAP_FILTER_STATE.treemapDepth ||
    state.treemapPath.length > 0
  )
}

function getNextTreemapDepth(
  depth: ChallengeEntityAnalysisTreemapDepth,
): ChallengeEntityAnalysisTreemapDepth {
  switch (depth) {
    case 'chapter':
      return 'subchapter'
    case 'subchapter':
      return 'paragraph'
    case 'paragraph':
    default:
      return 'chapter'
  }
}

export type DistributionProps = {
  readonly state: ChallengeEntityAnalysisPageState
  readonly onStateChange: (patch: Partial<ChallengeEntityAnalysisPageState>) => void
  readonly lineItems: readonly ExecutionLineItem[]
  readonly entity: EntityDetailsData
  readonly languageQuery?: ChallengeLocale
  readonly pageVariant: 'primarie' | 'entities'
  readonly selectedReportType: ChallengeEntityReportType
  readonly resetReportType: ChallengeEntityReportType
  readonly lineItemsNormalizationOptions: NormalizationOptions
  readonly appliedCurrency: Currency
  readonly cpiBaseYear: number | null
  readonly showAdjustedAmounts: boolean
  readonly onToggleNormalization?: () => void
  readonly normalizationCtaLabel: string
  readonly expanded: boolean
  readonly onExpandedChange: (expanded: boolean) => void
  readonly rangeSelection: RefObject<TreemapRangeSelection | null>
  readonly onAnalyticsRequest: (request: BudgetItemAnalyticsRequest) => void
}

type FrameProps = DistributionProps & {
  readonly activePrimary: 'fn' | 'ec'
  readonly drilled: boolean
  readonly plotHasTotal?: boolean
  readonly plot?: ReactNode
  readonly info?: ReactNode
  readonly groups?: ReactNode
  readonly groupCount: number
}

export function EntityBudgetDistributionFrame(props: FrameProps) {
  const { state, onStateChange, entity, languageQuery, pageVariant, selectedReportType, resetReportType,
    normalizationCtaLabel, onToggleNormalization, expanded, onExpandedChange, activePrimary, drilled, plot, info, groups, groupCount } = props
  const { treemapAccountCategory, expenseType, treemapPrimary, treemapDepth, treemapPath, normalization: normalizationMode } = state
  const pageCopy = MAP_PREVIEW_MISC_COPY[resolveChallengePageLocale(languageQuery)]
  const isIncomeTreemap = treemapAccountCategory === 'vn'
  const showsIncomeEconomicMessage = isIncomeTreemap && activePrimary === 'ec'
  const { title: treemapTitle, subtitle: treemapSubtitle } = budgetHeading(props, activePrimary)
  const handleTreemapAccountCategoryToggle = () => {
    const nextAccountCategory = treemapAccountCategory === 'ch' ? 'vn' : 'ch'

    onStateChange({
      treemapAccountCategory: nextAccountCategory,
      treemapPrimary:
        nextAccountCategory === 'vn' ? 'fn' : treemapPrimary,
      treemapPath: [],
    })
  }

  const handleTreemapPrimaryToggle = () => {
    const nextPrimary = activePrimary === 'fn' ? 'ec' : 'fn'

    onStateChange({
      treemapPrimary: nextPrimary,
      treemapPath: [],
    })
  }

  const handleTreemapDepthChange = (
    nextDepth: ChallengeEntityAnalysisTreemapDepth,
  ) => {
    if (nextDepth === treemapDepth) {
      return
    }

    onStateChange({
      treemapDepth: nextDepth,
      treemapPath: [],
    })
  }

  const handleTreemapDepthToggle = () => {
    handleTreemapDepthChange(getNextTreemapDepth(treemapDepth))
  }

  const handleExpenseTypeChange = (
    nextExpenseType: ChallengeEntityAnalysisExpenseType | undefined,
  ) => {
    if (nextExpenseType === expenseType) {
      return
    }

    onStateChange({
      expenseType: nextExpenseType,
      treemapPath: [],
    })
  }

  const handleExpenseTypeToggle = () => {
    handleExpenseTypeChange(getNextExpenseType(expenseType))
  }

  const handleAdministrativeExpensesShortcut = () => {
    onStateChange({
      treemapAccountCategory: 'ch',
      expenseType: undefined,
      treemapPrimary: 'fn',
      treemapPath: [...CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH],
    })
  }

  const handleResetTreemapToAllExpenses = () => {
    onStateChange({
      treemapAccountCategory: 'ch',
      expenseType: undefined,
      treemapPrimary: activePrimary,
      treemapPath: [],
    })
  }

  const handleResetTreemapFilters = () => {
    onStateChange({
      reportType: resetReportType,
      normalization: DEFAULT_TREEMAP_FILTER_STATE.normalization,
      treemapAccountCategory:
        DEFAULT_TREEMAP_FILTER_STATE.treemapAccountCategory,
      expenseType: DEFAULT_TREEMAP_FILTER_STATE.expenseType,
      treemapPrimary: DEFAULT_TREEMAP_FILTER_STATE.treemapPrimary,
      treemapDepth: DEFAULT_TREEMAP_FILTER_STATE.treemapDepth,
      treemapPath: [],
    })
  }
  const treemapPrimaryCtaLabel = getTreemapPrimaryCtaLabel(
    languageQuery,
    treemapAccountCategory,
    activePrimary,
  )
  const treemapDepthLabel =
    treemapDepth === 'chapter'
      ? pageCopy.chapter
      : treemapDepth === 'subchapter'
        ? pageCopy.subchapter
        : pageCopy.paragraph
  const treemapDepthCtaLabel = `${pageCopy.detailLevel}: ${treemapDepthLabel}`
  const expenseTypeCtaLabel = `${pageCopy.expenseTypeLabel}: ${getExpenseTypeLabel(
    languageQuery,
    expenseType,
  )}`
  const groupedLineItemsAccountTitle =
    treemapAccountCategory === 'vn'
      ? getLocalizedMapPreviewLabel('income', languageQuery)
      : getLocalizedMapPreviewLabel('expenses', languageQuery)
  const treemapAccountCategoryCtaLabel =
    treemapAccountCategory === 'ch'
      ? pageCopy.showRevenue
      : pageCopy.showSpending
  const showsResetTreemapFiltersButton = hasNonDefaultTreemapFilters({
    reportType: selectedReportType,
    normalization: normalizationMode,
    treemapAccountCategory,
    expenseType,
    treemapPrimary,
    treemapDepth,
    treemapPath,
  })
  const treemapSecondaryControlsId = 'challenge-entity-treemap-secondary-controls'
  const showTreemapResetShortcut =
    treemapAccountCategory === 'ch' && drilled
  return (
    <>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-xl font-black tracking-tight">
              {treemapTitle}
            </CardTitle>
            <p className="text-sm font-medium text-muted-foreground">
              {showsIncomeEconomicMessage
                ? pageCopy.revenueWithoutEconomicCode
                : treemapSubtitle}
            </p>
          </div>
          {showsIncomeEconomicMessage ? null : (
            <div className="size-9 shrink-0">{info ?? <Skeleton className="size-full rounded-full" />}</div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="-mx-4 px-4 sm:mx-0 sm:px-0">
          {showsIncomeEconomicMessage ? (
            <div className="rounded-[24px] border border-dashed border-border/60 bg-muted/20 px-6 py-12 text-center text-sm font-medium text-muted-foreground">
              {pageCopy.revenueWithoutEconomicCode}
            </div>
          ) : (
            plot && props.lineItems.length > 0 && !props.plotHasTotal ? (
              <div className="grid min-w-0 grid-cols-1">
                <div aria-hidden="true" className="pointer-events-none invisible col-start-1 row-start-1 [&_.animate-pulse]:animate-none">
                  <EntityTreemapPending hasRows />
                </div>
                <div className="col-start-1 row-start-1 min-w-0">{plot}</div>
              </div>
            ) : plot ?? <EntityTreemapPending hasRows={props.lineItems.length > 0} />
          )}
        </div>

        <div className="space-y-2">
          <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
              onClick={handleTreemapAccountCategoryToggle}
            >
              {treemapAccountCategoryCtaLabel}
            </Button>
            {isIncomeTreemap ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                onClick={handleTreemapPrimaryToggle}
              >
                {treemapPrimaryCtaLabel}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="w-full rounded-full sm:w-9"
              onClick={() => onExpandedChange(!expanded)}
              aria-controls={treemapSecondaryControlsId}
              aria-expanded={expanded}
              aria-label={
                expanded
                  ? pageCopy.hideExtraOptions
                  : pageCopy.showExtraOptions
              }
            >
              {expanded ? <Minus /> : <Plus />}
            </Button>
          </div>
          <Collapsible
            open={expanded}
            onOpenChange={onExpandedChange}
          >
            <CollapsibleContent
              id={treemapSecondaryControlsId}
              className="space-y-2"
            >
              <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
                {onToggleNormalization ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                    onClick={onToggleNormalization}
                  >
                    <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {normalizationCtaLabel}
                  </Button>
                ) : null}
                {isIncomeTreemap ? null : showTreemapResetShortcut ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                    onClick={handleResetTreemapToAllExpenses}
                  >
                    {pageCopy.showAllSpending}
                  </Button>
                ) : entity.is_uat ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                    onClick={handleAdministrativeExpensesShortcut}
                  >
                    {pageVariant === 'entities'
                      ? pageCopy.showEntityAdministrativeSpending
                      : pageCopy.showAdministrativeSpending}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                  onClick={handleTreemapDepthToggle}
                >
                  {treemapDepthCtaLabel}
                </Button>
                {isIncomeTreemap ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                    onClick={handleExpenseTypeToggle}
                  >
                    {expenseTypeCtaLabel}
                  </Button>
                )}
                {showsResetTreemapFiltersButton ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                    onClick={handleResetTreemapFilters}
                  >
                    {pageCopy.resetFilters}
                  </Button>
                ) : null}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>

        <BudgetGroupFrame title={groupedLineItemsAccountTitle} count={groupCount}>{groups}</BudgetGroupFrame>
      </CardContent>
    </>
  )
}
