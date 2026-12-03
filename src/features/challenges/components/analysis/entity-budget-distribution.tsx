import { lazy, Suspense, useMemo, type RefObject } from 'react'
import { Minus, Plus, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import type { EntityDetailsData, ExecutionLineItem } from '@/lib/api/entities'
import { supportsEntityPopulation } from '@/lib/entity-population'
import type { NormalizationOptions } from '@/lib/normalization'
import type { Currency } from '@/schemas/charts'
import type { ChallengeLocale } from '../../types'
import { CHALLENGE_ENTITY_ANALYSIS_EXPENSE_TYPE_VALUES, type ChallengeEntityAnalysisExpenseType, type ChallengeEntityAnalysisTreemapDepth } from '../../schemas/challenge-entity-analysis-route-search-schema'
import type { ChallengeEntityAnalysisPageState, ChallengeEntityReportType, ChallengeTreemapAccountCategory } from './challenge-entity-analysis-page'
import { MAP_PREVIEW_MISC_COPY, resolveChallengePageLocale, getLocalizedMapPreviewLabel } from './challenge-entity-analysis-copy'
import { CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME, CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from './challenge-entity-analysis-frames'
import type { BudgetItemAnalyticsRequest } from './budget-item-analytics-target'
import type { ChallengeEntityMarkdownExportPageContext } from './challenge-entity-markdown-export'
import { ChallengeEntityGroupedLineItems } from './challenge-entity-grouped-line-items'
import type { TreemapRangeSelection } from '@/components/budget-explorer/useTreemapAmountFilter'
import { EntityTreemapPending } from '@/components/budget-explorer/budget-treemap-frame'
import { FilteredSpendingInfo } from '@/components/budget-explorer/FilteredSpendingInfo'
import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import type { TreemapInput } from '@/components/budget-explorer/budget-transform'
import { useTreemapDrilldown } from '@/components/budget-explorer/useTreemapDrilldown'
import { useTreemapAmountFilter } from '@/components/budget-explorer/useTreemapAmountFilter'
import {
  filterTreemapNodesByAmountRange,
  getTreemapValueBounds,
  hasModifiedTreemapAmountRange,
} from '@/components/budget-explorer/treemap-visible-nodes'

const BudgetTreemap = lazy(() => import('@/components/budget-explorer/BudgetTreemap').then(({ BudgetTreemap }) => ({ default: BudgetTreemap })))

const CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH = ['51', '51.01', '51.01.03'] as const
const CHALLENGE_ADMINISTRATIVE_EXPENSE_SEARCH_TERM =
  `fn:${CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH[CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH.length - 1]}` as const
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

function matchesSelectedExpenseType(
  lineItem: Pick<ExecutionLineItem, 'expense_type'>,
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
) {
  if (!expenseType) {
    return true
  }

  return lineItem.expense_type === expenseType
}

function doesCodePathStartWith(
  path: readonly string[],
  prefix: readonly string[],
) {
  return prefix.every((segment, index) => path[index] === segment)
}

function getTreemapSubtitle(
  locale: ChallengeLocale | undefined,
  pageVariant: 'primarie' | 'entities',
  accountCategory: ChallengeTreemapAccountCategory,
  activePrimary: 'fn' | 'ec',
  reportType: ChallengeEntityReportType,
  normalization: ChallengeEntityAnalysisPageState['normalization'],
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
  treemapDepth: ChallengeEntityAnalysisTreemapDepth,
) {
  const pageCopy = MAP_PREVIEW_MISC_COPY[resolveChallengePageLocale(locale)]
  const baseDescription =
    accountCategory === 'vn'
      ? activePrimary === 'ec'
        ? pageCopy.revenueSources
        : pageCopy.revenueGrouped
      : activePrimary === 'ec'
        ? pageCopy.spendingUses
        : pageCopy.spendingGrouped
  const nonDefaultFilters: string[] = []

  if (reportType !== 'PRINCIPAL_AGGREGATED') {
    const reportLabel =
      reportType === 'SECONDARY_AGGREGATED'
        ? locale === 'en'
          ? 'secondary creditor'
          : 'ordonator secundar'
        : pageVariant === 'entities'
          ? locale === 'en'
            ? 'entity only'
            : 'doar entitatea'
          : locale === 'en'
            ? 'only city hall'
            : 'doar primăria'
    nonDefaultFilters.push(`${pageCopy.reportLabel}: ${reportLabel}`)
  }

  if (normalization !== 'total') {
    nonDefaultFilters.push(
      `${pageCopy.normalizationFilterLabel}: per capita`,
    )
  }

  if (treemapDepth !== 'chapter') {
    const depthLabel =
      treemapDepth === 'subchapter' ? pageCopy.subchapter : pageCopy.paragraph
    nonDefaultFilters.push(`${pageCopy.detailLevel}: ${depthLabel}`)
  }

  if (accountCategory === 'ch' && expenseType != null) {
    nonDefaultFilters.push(
      `${pageCopy.expenseTypeLabel}: ${getExpenseTypeLabel(locale, expenseType)}`,
    )
  }

  const parts: string[] = [baseDescription, ...nonDefaultFilters]

  return parts.join(' · ')
}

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

function getExpenseTypeLabel(
  locale: ChallengeLocale | undefined,
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
) {
  if (locale === 'en') {
    switch (expenseType) {
      case 'functionare':
        return 'Operations'
      case 'dezvoltare':
        return 'Development'
      default:
        return 'All'
    }
  }

  switch (expenseType) {
    case 'functionare':
      return 'Operațiuni'
    case 'dezvoltare':
      return 'Dezvoltare'
    default:
      return 'Toate'
  }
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

type DistributionProps = {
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

export function EntityBudgetDistribution({
  state, onStateChange, lineItems, entity, languageQuery, pageVariant, selectedReportType,
  resetReportType, lineItemsNormalizationOptions, appliedCurrency, cpiBaseYear, showAdjustedAmounts,
  onToggleNormalization, normalizationCtaLabel, expanded, onExpandedChange, rangeSelection, onAnalyticsRequest,
}: DistributionProps) {
  const { treemapAccountCategory, expenseType, treemapPrimary, treemapDepth, treemapPath, selectedYear, normalization: normalizationMode } = state
  const pageLocale = resolveChallengePageLocale(languageQuery)
  const pageCopy = MAP_PREVIEW_MISC_COPY[pageLocale]
  const treemapLineItems = useMemo(
    () =>
      lineItems.filter(
        (lineItem) =>
          lineItem.account_category === treemapAccountCategory &&
          (
            treemapAccountCategory !== 'ch' ||
            matchesSelectedExpenseType(lineItem, expenseType)
          ),
      ),
    [lineItems, expenseType, treemapAccountCategory],
  )
  const groupedLineItemsPresetSearchTerm = useMemo(() => {
    if (treemapAccountCategory !== 'ch' || treemapPrimary !== 'fn') {
      return undefined
    }

    if (
      !doesCodePathStartWith(
        treemapPath,
        CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH,
      )
    ) {
      return undefined
    }

    return CHALLENGE_ADMINISTRATIVE_EXPENSE_SEARCH_TERM
  }, [treemapAccountCategory, treemapPath, treemapPrimary])

  const treemapNodes = useMemo<AggregatedNode[]>(
    () =>
      treemapLineItems.map((lineItem) => ({
        fn_c: lineItem.functionalClassification?.functional_code ?? '',
        fn_n: lineItem.functionalClassification?.functional_name ?? '',
        ec_c: lineItem.economicClassification?.economic_code ?? '',
        ec_n: lineItem.economicClassification?.economic_name ?? '',
        amount: Number(lineItem.amount ?? 0),
        count: 1,
      })),
    [treemapLineItems],
  )

  const {
    activePrimary,
    treemapData,
    breadcrumbs,
    excludedItemsSummary,
    onNodeClick,
    onBreadcrumbClick,
  } = useTreemapDrilldown({
    nodes: treemapNodes,
    preserveUnclassified: treemapAccountCategory === 'ch',
    initialPrimary: treemapPrimary,
    initialPath: [...treemapPath],
    rootDepth:
      treemapDepth === 'paragraph'
        ? 6
        : treemapDepth === 'subchapter'
          ? 4
          : 2,
    onPathChange: (path) => onStateChange({ treemapPath: path }),
  })
  const { amountFilter, unit: treemapUnit } = useTreemapAmountFilter({
    data: treemapData,
    rangeSelection,
    normalization: lineItemsNormalizationOptions.normalization,
    currency: lineItemsNormalizationOptions.currency,
    inflationAdjusted: lineItemsNormalizationOptions.inflation_adjusted,
    realBaseYear: cpiBaseYear,
  })
  const isIncomeTreemap = treemapAccountCategory === 'vn'
  const showsIncomeEconomicMessage = isIncomeTreemap && activePrimary === 'ec'
  const treemapValueBounds = useMemo(
    () => getTreemapValueBounds(treemapData),
    [treemapData],
  )
  const hasModifiedTreemapRange = useMemo(
    () => hasModifiedTreemapAmountRange(treemapData, amountFilter.range),
    [amountFilter.range, treemapData],
  )
  const visibleTreemapNodes = useMemo<readonly TreemapInput[]>(
    () =>
      showsIncomeEconomicMessage
        ? []
        : filterTreemapNodesByAmountRange(treemapData, amountFilter.range),
    [amountFilter.range, showsIncomeEconomicMessage, treemapData],
  )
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
  const treemapTitle =
    treemapAccountCategory === 'vn'
      ? pageCopy.revenueDistribution
      : pageCopy.spendingDistribution
  const treemapSubtitle = getTreemapSubtitle(
    languageQuery,
    pageVariant,
    treemapAccountCategory,
    activePrimary,
    selectedReportType,
    normalizationMode,
    expenseType,
    treemapDepth,
  )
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
    treemapAccountCategory === 'ch' && breadcrumbs.length > 0
  const markdownExportContext: ChallengeEntityMarkdownExportPageContext = {
    locale: pageLocale,
    entity: {
      name: entity.name,
      cui: entity.cui,
      countyName: entity.uat?.county_name,
      population: supportsEntityPopulation(entity) ? entity.uat?.population : undefined,
    },
    filters: {
      year: selectedYear,
      reportType: selectedReportType,
      normalization: normalizationMode,
      currency: appliedCurrency,
      // A year with no price index yet exports its nominal amounts, and says so.
      inflationAdjusted: showAdjustedAmounts,
      treemapAccountCategory,
      budgetTotal:
        treemapAccountCategory === 'vn'
          ? Number(entity.totalIncome ?? 0)
          : Number(entity.totalExpenses ?? 0),
      expenseType,
      treemapPrimary,
      currentTreemapPrimary: activePrimary,
      treemapDepth,
      breadcrumbs,
      ...(hasModifiedTreemapRange
        ? {
            amountRange: {
              minValue: treemapValueBounds.minValue,
              maxValue: treemapValueBounds.maxValue,
              selectedMin: amountFilter.range[0],
              selectedMax: amountFilter.range[1],
            },
          }
        : {}),
    },
    treemap: {
      title: treemapTitle,
      subtitle: treemapSubtitle,
      visibleNodes: visibleTreemapNodes,
      ...(showsIncomeEconomicMessage
        ? { unavailableReason: pageCopy.revenueWithoutEconomicCode }
        : {}),
    },
  }

  return (
    <div className="space-y-3">
      <Card className={CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME}>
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
              <FilteredSpendingInfo
                excludedItemsSummary={excludedItemsSummary ?? undefined}
                unit={treemapUnit}
                amountFilter={amountFilter}
                triggerVariant="icon"
              />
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
              <Suspense fallback={
                <EntityTreemapPending nodes={visibleTreemapNodes} unit={treemapUnit} />
              }>
                <BudgetTreemap
                  data={treemapData}
                  primary={activePrimary}
                  onNodeClick={onNodeClick}
                  onBreadcrumbClick={onBreadcrumbClick}
                  path={breadcrumbs}
                  normalization={lineItemsNormalizationOptions.normalization}
                  currency={lineItemsNormalizationOptions.currency}
                  inflationAdjusted={lineItemsNormalizationOptions.inflation_adjusted}
                  realBaseYear={cpiBaseYear}
                  excludedItemsSummary={excludedItemsSummary}
                  amountFilter={amountFilter}
                  onAnalyticsRequest={onAnalyticsRequest}
                />
              </Suspense>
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

          <ChallengeEntityGroupedLineItems
            accountTitle={groupedLineItemsAccountTitle}
            lineItems={treemapLineItems}
            accountCategory={treemapAccountCategory}
            groupBy={treemapPrimary}
            depth={treemapDepth}
            currentYear={selectedYear}
            normalizationOptions={lineItemsNormalizationOptions}
            realBaseYear={cpiBaseYear}
            presetSearchTerm={groupedLineItemsPresetSearchTerm}
            onAnalyticsRequest={onAnalyticsRequest}
            exportContext={markdownExportContext}
          />
        </CardContent>
      </Card>
    </div>
  )
}
