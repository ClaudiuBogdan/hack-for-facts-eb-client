import { lazy, Suspense, useMemo } from 'react'
import { supportsEntityPopulation } from '@/lib/entity-population'
import { MAP_PREVIEW_MISC_COPY, resolveChallengePageLocale, getLocalizedMapPreviewLabel } from './challenge-entity-analysis-copy'
import { EntityBudgetDistributionFrame, type DistributionProps } from './entity-budget-distribution-frame'
import { budgetHeading, CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH } from './entity-budget-distribution-labels'
import type { ChallengeEntityMarkdownExportPageContext } from './challenge-entity-markdown-export'
import { ChallengeEntityGroupedLineItems } from './challenge-entity-grouped-line-items'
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

const CHALLENGE_ADMINISTRATIVE_EXPENSE_SEARCH_TERM =
  `fn:${CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH[CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH.length - 1]}` as const
function doesCodePathStartWith(
  path: readonly string[],
  prefix: readonly string[],
) {
  return prefix.every((segment, index) => path[index] === segment)
}

export function EntityBudgetDistribution(props: DistributionProps & { readonly groupCount: number }) {
  const { state, onStateChange, lineItems: treemapLineItems, entity, languageQuery, selectedReportType, lineItemsNormalizationOptions,
    appliedCurrency, cpiBaseYear, showAdjustedAmounts, rangeSelection, onAnalyticsRequest } = props
  const { treemapAccountCategory, expenseType, treemapPrimary, treemapDepth, treemapPath, selectedYear, normalization: normalizationMode } = state
  const pageLocale = resolveChallengePageLocale(languageQuery)
  const pageCopy = MAP_PREVIEW_MISC_COPY[pageLocale]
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
  const { title: treemapTitle, subtitle: treemapSubtitle } = budgetHeading(props, activePrimary)
  const groupedLineItemsAccountTitle =
    treemapAccountCategory === 'vn'
      ? getLocalizedMapPreviewLabel('income', languageQuery)
      : getLocalizedMapPreviewLabel('expenses', languageQuery)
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
    <EntityBudgetDistributionFrame
      {...props}
      activePrimary={activePrimary}
      drilled={breadcrumbs.length > 0}
      plotHasTotal={visibleTreemapNodes.length > 0}
      info={
        <FilteredSpendingInfo
          excludedItemsSummary={excludedItemsSummary ?? undefined}
          unit={treemapUnit}
          amountFilter={amountFilter}
          triggerVariant="icon"
        />
      }
      plot={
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
      }
      groups={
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
      }
    />
  )
}
