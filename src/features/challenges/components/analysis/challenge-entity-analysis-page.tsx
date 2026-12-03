import { isCountyCouncilEntity } from '@/lib/entity-territory'
import { entityIdentityQueryOptions } from '@/lib/queries/entity-identity'
import type { EntityInsSelectionInput } from '@/lib/ins/entity-source-search'
import { supportsEntityPopulation } from '@/lib/entity-population'
import { isPartialYear } from '@/components/entities/partial-year'
import { t } from '@lingui/core/macro'
import { AlertTriangle, Minus, Plus, RefreshCw, ShoppingBasket, Tag, Users } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { BudgetTreemap } from '@/components/budget-explorer/BudgetTreemap'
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
import { getEntityFeatureInfo } from '@/components/entities/utils'
import { EntityFinancialSummary, type EntityFinancialSummaryTrend } from '@/components/entities/EntityFinancialSummary'
import { EntityFinancialTrends } from '@/components/entities/EntityFinancialTrends'
import { EntityFinancialTrendsTable } from '@/components/entities/EntityFinancialTrendsTable'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Skeleton } from '@/components/ui/skeleton'
import { useEntityTypeLabel } from '@/hooks/filters/useFilterLabels'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { usePeriodLabel } from '@/hooks/use-period-label'
import { useRecentEntities } from '@/hooks/useRecentEntities'
import { isRedesignOnlyApiDeployment } from '@/lib/api/api-mode'
import type { EntityPageLoaderPayload } from '@/features/entities/page-core'
import type {
  EntityDetailsData,
  ExecutionLineItem,
  FundingSourceOption,
} from '@/lib/api/entities'
import { DEFAULT_CURRENCY, DEFAULT_INFLATION_ADJUSTED } from '@/lib/globalSettings/params'
import { useGlobalSettings } from '@/lib/hooks/useGlobalSettings'
import { useDebouncedCallback } from '@/lib/hooks/useDebouncedCallback'
import {
  entityDetailsQueryOptions,
  entityExecutionLineItemsQueryOptions,
  useCpiBaseYear,
  useEntityDetails,
  useEntityExecutionLineItems,
  useEntityRelationships,
  reportsConnectionQueryOptions,
} from '@/lib/hooks/useEntityDetails'
import {
  resolveAppliedNormalization,
  type NormalizationOptions,
} from '@/lib/normalization'
import { getReportDateRange } from '@/lib/period-utils'
import { defaultYearRange } from '@/schemas/charts'
import {
  type GqlReportType,
  type ReportPeriodInput,
  type ReportPeriodType,
  type TMonth,
  type TQuarter,
  toReportTypeValue,
  toCommitmentReportType,
  toExecutionReportType,
} from '@/schemas/reporting'
import type { ChallengeLocale } from '../../types'
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport'
import { areMapCentersEqual } from '@/features/advanced-map-analytics/map-viewport-utils'
import type { MapEntitySelection } from '@/features/advanced-map-analytics/types/map-entity-selection'
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import { ChallengeEntityAnalysisLoadingShell } from './challenge-entity-analysis-loading-shell'
import { ChallengeEntityAnalysisExplainer } from './challenge-entity-analysis-explainer'
import { ChallengeCommitmentsExplainer } from './challenge-commitments-explainer'
import { ChallengeEntityFaqSection } from './challenge-entity-faq-section'
import { ChallengeEntityViewNavigator } from './challenge-entity-view-navigator'
import { ChallengeEntityAnalysisHeader } from './challenge-entity-analysis-header'
import {
  CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME,
  CHALLENGE_ENTITY_TREEMAP_CARD_CLASS_NAME,
  CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME,
} from './challenge-entity-analysis-frames'
import {
  buildChallengeEntityAnalysisReportPeriod,
  buildChallengeEntityAnalysisTrendPeriod,
  challengeEntitySubordinateRankingQueryOptions,
  type ChallengeEntityForcedSettings,
  type ChallengeEntityInitialSettings,
} from './challenge-entity-analysis-queries'
import {
  ChallengeEntityReportControls,
  type ChallengeEntityReportControlsChange,
  type ChallengeEntityMainCreditorOption,
} from './challenge-entity-report-controls'
import { ChallengeEntityGroupedLineItems } from './challenge-entity-grouped-line-items'
import { unadjustedYearMessage } from './challenge-entity-unadjusted-year'
import { WarningLine } from './challenge-entity-warning-line'
import {
  type ChallengeEntityMarkdownExportPageContext,
} from './challenge-entity-markdown-export'
import type { BudgetItemAnalyticsProps } from './budget-item-analytics-context'
import {
  buildBudgetItemAnalyticsPath,
  getBudgetItemAnalyticsSelection,
  type BudgetItemAnalyticsRequest,
} from './budget-item-analytics-target'
import {
  getDefaultBudgetItemAnalyticsViewState,
  type BudgetItemAnalyticsSearchState,
} from './budget-item-analytics-search-state'
import type { ChallengeEntityViewOption } from './challenge-entity-view-menu'
import {
  CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS,
  getChallengeEntityMapPreviewDefinition,
  type ChallengeEntityMapPreviewKey,
} from './challenge-entity-public-maps'
import {
  ChallengeEntitySubordinatesSection,
  type ChallengeEntitySubordinateCardItem,
} from './challenge-entity-subordinates-section'
import { DeferredSectionGate } from './challenge-entity-deferred-section-gate'
import { useEntityConnectedPresence } from './connected/use-entity-connected-presence'
import {
  CHALLENGE_ENTITY_ANALYSIS_EXPENSE_TYPE_VALUES,
  ChallengeEntityAnalysisCommitmentsDetailLevel,
  ChallengeEntityAnalysisCommitmentsGrouping,
  ChallengeEntityAnalysisExpenseType,
  ChallengeEntityAnalysisTreemapDepth,
  ChallengeEntityAnalysisView,
} from '@/features/challenges/schemas/challenge-entity-analysis-route-search-schema'

type ChallengeEntityAnalysisPageProps = {
  readonly entityCui: string
  readonly languageQuery?: ChallengeLocale
  readonly pageVariant?: 'primarie' | 'entities'
  readonly hasExplicitReportType?: boolean
  readonly state: ChallengeEntityAnalysisPageState
  readonly commitmentsGrouping?: ChallengeEntityAnalysisCommitmentsGrouping
  readonly commitmentsDetailLevel?: ChallengeEntityAnalysisCommitmentsDetailLevel
  readonly analyticsTarget?: BudgetItemAnalyticsSearchState
  readonly initialSettings?: ChallengeEntityInitialSettings
  readonly forcedSettings?: ChallengeEntityForcedSettings
  readonly ssrLoaderPayload?: Pick<
    EntityPageLoaderPayload,
    'ssrEntityDetailsParams' | 'ssrEntityExecutionLineItemsParams'
  > &
    Partial<Pick<EntityPageLoaderPayload, 'entitySeoSnapshot'>>
  readonly ssrEntityDetailsParams?: Parameters<typeof entityDetailsQueryOptions>[0]
  readonly ssrEntityExecutionLineItemsParams?: Parameters<
    typeof entityExecutionLineItemsQueryOptions
  >[0]
  readonly insSearch?: EntityInsSelectionInput
  readonly commitmentPeriodSelection?: import('@/lib/api/commitment-periods').CommitmentPeriodSelection
  readonly onCommitmentPeriodSelectionChange?: (patch: import('@/lib/api/commitment-periods').CommitmentPeriodSelection) => void
  readonly onInsSearchChange?: (patch: EntityInsSelectionInput) => void
  readonly onStateChange: (
    patch: Partial<ChallengeEntityAnalysisPageState>,
  ) => void
  readonly onCommitmentsViewStateChange?: (
    grouping: ChallengeEntityAnalysisCommitmentsGrouping,
    detailLevel: ChallengeEntityAnalysisCommitmentsDetailLevel,
  ) => void
  readonly onAnalyticsTargetChange?: (
    target: BudgetItemAnalyticsSearchState | null,
  ) => void
  readonly onEntityCuiChange?: (selection: MapEntitySelection) => void
  readonly onEntityResolved?: () => void
  readonly belowHeader?:
    | ReactNode
    | ((context: {
        readonly entity: EntityDetailsData
        readonly isUatEntity: boolean
        readonly locale: 'ro' | 'en'
      }) => ReactNode)
}

type EntityExecutionLineItemsData = {
  readonly nodes: ExecutionLineItem[]
  readonly fundingSources: FundingSourceOption[]
}

export type ChallengeTreemapAccountCategory = 'ch' | 'vn'
export type ChallengeEntityReportType = Extract<
  GqlReportType,
  'PRINCIPAL_AGGREGATED' | 'SECONDARY_AGGREGATED' | 'DETAILED'
>
type ChallengeEntityAggregateReportType = Exclude<
  ChallengeEntityReportType,
  'DETAILED'
>
type ResolvedEntityDefaultReportType = {
  readonly entityCui: string
  readonly reportType: ChallengeEntityReportType
}
export type ChallengeEntityAnalysisPageState = {
  readonly periodType: ReportPeriodType
  readonly selectedYear: number
  readonly quarter: TQuarter
  readonly month: TMonth
  readonly reportType: ChallengeEntityReportType
  readonly mainCreditorCui?: string
  readonly normalization: 'total' | 'per_capita'
  readonly activeView: ChallengeEntityAnalysisView
  readonly treemapAccountCategory: ChallengeTreemapAccountCategory
  readonly expenseType?: ChallengeEntityAnalysisExpenseType
  readonly treemapPrimary: 'fn' | 'ec'
  readonly treemapDepth: ChallengeEntityAnalysisTreemapDepth
  readonly treemapPath: readonly string[]
  readonly evolutionAccountCategory: ChallengeTreemapAccountCategory
  readonly evolutionPrimary: 'fn' | 'ec'
  readonly mapPreviewKey: ChallengeEntityMapPreviewKey
  readonly showPeriodGrowth?: boolean
}

const CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH = ['51', '51.01', '51.01.03'] as const
const CHALLENGE_ADMINISTRATIVE_EXPENSE_SEARCH_TERM =
  `fn:${CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH[CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH.length - 1]}` as const
const CHALLENGE_SHOW_PERIOD_GROWTH = false
const PERIOD_PREFETCH_DELAY_MS = 120
const CHALLENGE_AVAILABLE_YEARS = Array.from(
  { length: defaultYearRange.end - defaultYearRange.start + 1 },
  (_, index) => defaultYearRange.end - index,
)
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
const CHALLENGE_ENTITY_DETAILED_REPORT_TYPE = 'DETAILED' as const

function matchesSelectedExpenseType(
  lineItem: Pick<ExecutionLineItem, 'expense_type'>,
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
) {
  if (!expenseType) {
    return true
  }

  return lineItem.expense_type === expenseType
}

function loadMapAnalyticsPublicPreviewCard() {
  return import(
    '@/features/advanced-map-analytics/components/map-analytics-public-preview-card'
  )
}

function loadChallengeEntityCategoryEvolution() {
  return import('./challenge-entity-category-evolution')
}

function loadChallengeEntityReportsSection() {
  return import('./challenge-entity-reports-section')
}

function loadEntityConnectedCards() {
  return import('./connected/entity-connected-cards')
}

function loadBudgetItemAnalyticsModal() {
  return import('./budget-item-analytics-modal')
}

function loadContractsView() {
  return import('@/components/entities/views/ContractsView')
}

function loadCommitmentsView() {
  return import('@/components/entities/views/Commitments')
}

function loadInsStatsView() {
  return import('@/components/entities/views/ins-stats-view')
}
function loadEntityProfileView() {
  return import('@/components/entities/views/entity-profile-view')
}

const DeferredMapAnalyticsPublicPreviewCard = lazy(() =>
  loadMapAnalyticsPublicPreviewCard().then((module) => ({
    default: module.MapAnalyticsPublicPreviewCard,
  })),
)
const DeferredChallengeEntityCategoryEvolution = lazy(() =>
  loadChallengeEntityCategoryEvolution().then((module) => ({
    default: module.ChallengeEntityCategoryEvolution,
  })),
)
const DeferredChallengeEntityReportsSection = lazy(() =>
  loadChallengeEntityReportsSection().then((module) => ({
    default: module.ChallengeEntityReportsSection,
  })),
)
const DeferredEntityEnterprisesView = lazy(() =>
  import('./connected/entity-enterprises-view').then((module) => ({
    default: module.EntityEnterprisesView,
  })),
)
const DeferredEntityPnrrView = lazy(() =>
  import('./connected/entity-pnrr-view').then((module) => ({
    default: module.EntityPnrrView,
  })),
)
const DeferredEntityConnectedCards = lazy(() =>
  loadEntityConnectedCards().then((module) => ({
    default: module.EntityConnectedCards,
  })),
)
const DeferredBudgetItemAnalyticsModal = lazy(() =>
  loadBudgetItemAnalyticsModal().then((module) => ({
    default: module.BudgetItemAnalyticsModal,
  })),
)
const DeferredContractsView = lazy(() =>
  loadContractsView().then((module) => ({
    default: module.ContractsView,
  })),
)
const DeferredCommitmentIntervalTable = lazy(() =>
  import('@/components/commitments/IntervalTable').then((module) => ({ default: module.CommitmentIntervalTable })),
)
const DeferredNativeCommitmentsView = lazy(() => import('@/components/entities/views/native-commitments-view').then(module => ({default: module.NativeCommitmentsView})))
const DeferredCommitmentsView = lazy(() =>
  loadCommitmentsView().then((module) => ({
    default: module.CommitmentsView,
  })),
)
const DeferredNativeEntityInsView = lazy(() =>
  import('@/features/statistics/components/entity/native-entity-ins-view').then((module) => ({ default: module.NativeEntityInsView })),
)
const DeferredInsStatsView = lazy(() =>
  loadInsStatsView().then((module) => ({
    default: module.InsStatsView,
  })),
)
const DeferredEntityProfileView = lazy(() =>
  loadEntityProfileView().then((module) => ({
    default: module.EntityProfileView,
  })),
)
const CHALLENGE_ENTITY_VIEW_LABELS = {
  ro: {
    'main-info': 'Execuții Bugetare',
    contracts: 'Achiziții publice',
    commitments: 'Angajamente',
    ins: 'INS',
    'public-enterprises': 'Întreprinderi publice',
    pnrr: 'PNRR',
    profile: 'Contact',
  },
  en: {
    'main-info': 'Budget Execution',
    contracts: 'Public procurement',
    commitments: 'Commitments',
    ins: 'INS',
    'public-enterprises': 'Public enterprises',
    pnrr: 'PNRR',
    profile: 'Contact',
  },
} as const satisfies Record<'ro' | 'en', Record<ChallengeEntityAnalysisView, string>>

const MAP_PREVIEW_LABELS = {
  ro: {
    expenses: 'Cheltuieli',
    income: 'Venituri',
    balance: 'Balanță bugetară',
    'local-taxes': 'Taxe și impozite locale',
  },
  en: {
    expenses: 'Expenses',
    income: 'Revenue',
    balance: 'Budget balance',
    'local-taxes': 'Local taxes and fees',
  },
} as const satisfies Record<
  'ro' | 'en',
  Record<ChallengeEntityMapPreviewKey, string>
>

const MAP_PREVIEW_BASE_NAMES = {
  ro: {
    expenses: 'Cheltuieli UAT',
    income: 'Venituri UAT',
    balance: 'Balanță bugetară UAT',
    'local-taxes': 'Taxe și impozite locale UAT',
  },
  en: {
    expenses: 'Expenses by UAT',
    income: 'Revenue by UAT',
    balance: 'Budget Balance by UAT',
    'local-taxes': 'Local Taxes and Fees by UAT',
  },
} as const satisfies Record<
  'ro' | 'en',
  Record<ChallengeEntityMapPreviewKey, string>
>

const MAP_PREVIEW_SERIES_LABELS = {
  ro: {
    expenses: 'Cheltuieli',
    income: 'Venituri',
    'balance-income': 'Venituri',
    'balance-expenses': 'Cheltuieli',
    balance: 'Balanță bugetară',
    'local-taxes-property': 'Impozite și taxe pe proprietate',
    'local-taxes-goods-use': 'Taxe pe utilizarea bunurilor',
    'local-taxes': 'Taxe și impozite locale',
    'population-2021': 'Populație',
  },
  en: {
    expenses: 'Expenses',
    income: 'Revenue',
    'balance-income': 'Revenue',
    'balance-expenses': 'Expenses',
    balance: 'Budget balance',
    'local-taxes-property': 'Property taxes and fees',
    'local-taxes-goods-use': 'Taxes on goods use',
    'local-taxes': 'Local taxes and fees',
    'population-2021': 'Population',
  },
} as const

const MAP_PREVIEW_MISC_COPY = {
  ro: {
    populationUnit: 'loc.',
    noData: 'Fără date',
    showRevenue: 'Arată venituri',
    showSpending: 'Arată cheltuieli',
    showGroupedRevenue: 'Arată cum sunt grupate veniturile',
    showRevenueSources: 'Arată din ce au venit banii',
    showGroupedSpending: 'Arată cum s-au cheltuit banii',
    showSpendingUses: 'Arată pe ce s-au cheltuit banii',
    showAllSpending: 'Arată toate cheltuielile',
    showAdministrativeSpending: 'Arată cheltuieli administrative primărie',
    showEntityAdministrativeSpending: 'Arată cheltuieli administrative',
    revenueWithoutEconomicCode: 'Veniturile nu au cod economic.',
    showMapPreviewOptions: 'Arată opțiunile hărții',
    hideMapPreviewOptions: 'Ascunde opțiunile hărții',
    showExtraOptions: 'Arată opțiunile suplimentare',
    hideExtraOptions: 'Ascunde opțiunile suplimentare',
    resetFilters: 'Resetează filtrele',
    activeFiltersLabel: 'Filtre active',
    selectedPathLabel: 'Selecție',
    reportLabel: 'Raport',
    normalizationFilterLabel: 'Normalizare',
    expenseTypeLabel: 'Tip cheltuială',
    detailLevel: 'Nivel de detaliu',
    chapter: 'Capitol',
    subchapter: 'Subcapitol',
    paragraph: 'Paragraf',
    allExpenses: 'Toate',
    operationsExpenses: 'Operațiuni',
    developmentExpenses: 'Dezvoltare',
    spendingDistribution: 'Distribuția Cheltuielilor',
    revenueDistribution: 'Distribuția Veniturilor',
    spendingGrouped: 'Cum s-au cheltuit banii',
    spendingUses: 'Pe ce s-au cheltuit banii',
    revenueGrouped: 'Cum sunt grupate veniturile',
    revenueSources: 'Din ce au venit banii',
  },
  en: {
    populationUnit: 'inhabitants',
    noData: 'No data',
    showRevenue: 'Show revenue',
    showSpending: 'Show spending',
    showGroupedRevenue: 'Show how revenue is grouped',
    showRevenueSources: 'Show where the money came from',
    showGroupedSpending: 'Show how the money was spent',
    showSpendingUses: 'Show where the money was spent',
    showAllSpending: 'Show all spending',
    showAdministrativeSpending: 'Show city hall administrative spending',
    showEntityAdministrativeSpending: 'Show administrative spending',
    revenueWithoutEconomicCode: 'Revenue has no economic code.',
    showMapPreviewOptions: 'Show map preview options',
    hideMapPreviewOptions: 'Hide map preview options',
    showExtraOptions: 'Show extra options',
    hideExtraOptions: 'Hide extra options',
    resetFilters: 'Reset filters',
    activeFiltersLabel: 'Active filters',
    selectedPathLabel: 'Selected path',
    reportLabel: 'Report',
    normalizationFilterLabel: 'Normalization',
    expenseTypeLabel: 'Expense type',
    detailLevel: 'Detail level',
    chapter: 'Chapter',
    subchapter: 'Subchapter',
    paragraph: 'Paragraph',
    allExpenses: 'All',
    operationsExpenses: 'Operations',
    developmentExpenses: 'Development',
    spendingDistribution: 'Spending breakdown',
    revenueDistribution: 'Revenue breakdown',
    spendingGrouped: 'How the money was spent',
    spendingUses: 'Where the money was spent',
    revenueGrouped: 'How revenue is grouped',
    revenueSources: 'Where the money came from',
  },
} as const

function resolveChallengePageLocale(
  locale: ChallengeLocale | undefined,
): 'ro' | 'en' {
  return locale === 'en' ? 'en' : 'ro'
}

function getLocalizedMapPreviewLabel(
  previewKey: ChallengeEntityMapPreviewKey,
  locale: ChallengeLocale | undefined,
): string {
  return MAP_PREVIEW_LABELS[resolveChallengePageLocale(locale)][previewKey]
}

function getLocalizedMapPreviewBaseName(
  previewKey: ChallengeEntityMapPreviewKey,
  locale: ChallengeLocale | undefined,
): string {
  return MAP_PREVIEW_BASE_NAMES[resolveChallengePageLocale(locale)][previewKey]
}

function formatLocalizedMapPreviewName(
  previewKey: ChallengeEntityMapPreviewKey,
  locale: ChallengeLocale | undefined,
  selectedPeriodLabel: string,
): string {
  return `${getLocalizedMapPreviewBaseName(previewKey, locale)} (${selectedPeriodLabel})`
}

function localizeMapPreviewState(
  previewKey: ChallengeEntityMapPreviewKey,
  mapState: AdvancedMapAnalyticsUrlState,
  languageQuery: ChallengeLocale | undefined,
): AdvancedMapAnalyticsUrlState {
  const pageLocale = resolveChallengePageLocale(languageQuery)
  const localizedPopulationLabel =
    MAP_PREVIEW_SERIES_LABELS[pageLocale]['population-2021']
  const localizedPopulationUnit =
    MAP_PREVIEW_MISC_COPY[pageLocale].populationUnit
  const localizedMapName = getLocalizedMapPreviewBaseName(
    previewKey,
    languageQuery,
  )
  let didChangeSeries = false
  let didChangeBins = false

  const localizedSeries = mapState.series.map((series) => {
    const localizedSeriesLabel =
      MAP_PREVIEW_SERIES_LABELS[pageLocale][
      series.id as keyof typeof MAP_PREVIEW_SERIES_LABELS.ro
      ]

    if (series.type !== 'geojson-dataset-series') {
      if (!localizedSeriesLabel || series.label === localizedSeriesLabel) {
        return series
      }

      didChangeSeries = true
      return {
        ...series,
        label: localizedSeriesLabel,
      }
    }

    if (
      series.label === localizedPopulationLabel &&
      series.unit === localizedPopulationUnit
    ) {
      return series
    }

    didChangeSeries = true
    return {
      ...series,
      label: localizedPopulationLabel,
      unit: localizedPopulationUnit,
    }
  })

  const localizedBinsPresets = mapState.binsPresets.map((preset) => {
    const localizedTitle = getLocalizedMapPreviewBaseName(
      previewKey,
      languageQuery,
    )
    const localizedNoDataLabel = MAP_PREVIEW_MISC_COPY[pageLocale].noData

    if (
      preset.label === localizedTitle &&
      preset.config.title === localizedTitle &&
      preset.config.noData.label === localizedNoDataLabel
    ) {
      return preset
    }

    didChangeBins = true
    return {
      ...preset,
      label: localizedTitle,
      config: {
        ...preset.config,
        title: localizedTitle,
        noData: {
          ...preset.config.noData,
          label: localizedNoDataLabel,
        },
      },
    }
  })

  if (
    !didChangeSeries &&
    !didChangeBins &&
    mapState.mapName === localizedMapName
  ) {
    return mapState
  }

  return {
    ...mapState,
    mapName: localizedMapName,
    series: localizedSeries,
    binsPresets: localizedBinsPresets,
  }
}

// React uses the server snapshot during hydration and the client snapshot on
// ordinary navigation, avoiding both mismatched markup and a default-key fetch.
const subscribeToHydration = () => () => {}
const getClientHydrationSnapshot = () => true
const getServerHydrationSnapshot = () => false

function toTrendValues(
  series: EntityDetailsData['incomeTrend'],
  reportPeriod: ReportPeriodInput,
): EntityFinancialSummaryTrend | undefined {
  const points = series?.data ?? []
  const selectedAnchor =
    reportPeriod.selection.interval?.start ?? reportPeriod.selection.dates?.[0]

  if (!selectedAnchor) {
    return undefined
  }

  const selectedPointIndex = points.findIndex(
    (point) => String(point.x) === String(selectedAnchor),
  )

  if (selectedPointIndex < 1) return undefined

  const previousPoint = points[selectedPointIndex - 1]
  const currentPoint = points[selectedPointIndex]

  return {
    previousValue: Number(previousPoint?.y),
    currentValue: Number(currentPoint?.y),
  }
}

function resolveErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }

  return t`Try again in a few moments.`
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

function getReportTypeCtaLabel(
  locale: ChallengeLocale | undefined,
  reportType: ChallengeEntityReportType,
  pageVariant: 'primarie' | 'entities',
  aggregateReportType: ChallengeEntityAggregateReportType,
) {
  if (aggregateReportType === 'SECONDARY_AGGREGATED') {
    return locale === 'en'
      ? reportType === 'DETAILED'
        ? 'Show secondary-creditor report'
        : 'Show only this entity'
      : reportType === 'DETAILED'
        ? 'Arată raport ordonator secundar'
        : 'Arată doar entitatea'
  }

  if (pageVariant === 'entities') {
    if (locale === 'en') {
      return reportType === 'PRINCIPAL_AGGREGATED'
        ? 'Show only this entity'
        : 'Show entity and institutions'
    }

    return reportType === 'PRINCIPAL_AGGREGATED'
      ? 'Arată doar entitatea'
      : 'Arată entitatea și instituțiile'
  }

  if (locale === 'en') {
    return reportType === 'PRINCIPAL_AGGREGATED'
      ? 'Show only city hall spending'
      : 'Show city hall and subordinate spending'
  }

  return reportType === 'PRINCIPAL_AGGREGATED'
    ? 'Arată Doar Cheltuieli Primăriei'
    : 'Arată Cheltuieli Primăriei și Instituțiilor Subordonate'
}

function getNormalizationCtaLabel(
  locale: ChallengeLocale | undefined,
  normalization: ChallengeEntityAnalysisPageState['normalization'],
) {
  if (locale === 'en') {
    return normalization === 'total'
      ? 'Show per capita'
      : 'Show total'
  }

  return normalization === 'total'
    ? 'Arată per capita'
    : 'Arată total'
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

function arePublicMapViewportsEqual(
  firstViewport: PublicMapViewport | undefined,
  secondViewport: PublicMapViewport | undefined,
) {
  if (firstViewport === undefined && secondViewport === undefined) {
    return true
  }

  if (firstViewport === undefined || secondViewport === undefined) {
    return false
  }

  return (
    firstViewport.mapZoom === secondViewport.mapZoom &&
    areMapCentersEqual(firstViewport.mapCenter, secondViewport.mapCenter)
  )
}

function toPublicMapViewport(
  featureInfo:
    | ReturnType<typeof getEntityFeatureInfo>
    | null
    | undefined,
): PublicMapViewport | undefined {
  if (!featureInfo || !Array.isArray(featureInfo.center)) {
    return undefined
  }

  const [latitude, longitude] = featureInfo.center
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return undefined
  }

  return {
    mapCenter: [latitude, longitude],
    mapZoom: featureInfo.zoom,
  }
}

function clonePublicMapViewport(
  viewport: {
    readonly mapCenter?: readonly [number, number]
    readonly mapZoom?: number
  },
): PublicMapViewport {
  return {
    mapCenter: viewport.mapCenter
      ? [...viewport.mapCenter] as [number, number]
      : undefined,
    mapZoom: viewport.mapZoom,
  }
}

type EntityHierarchyRelation = {
  readonly cui: string
  readonly name: string
}

function uniqueEntityRelations(
  relations: readonly (EntityHierarchyRelation | null | undefined)[],
  currentEntityCui: string,
): EntityHierarchyRelation[] {
  const seenCuis = new Set<string>()
  const uniqueRelations: EntityHierarchyRelation[] = []

  for (const relation of relations) {
    const cui = relation?.cui?.trim()
    const name = relation?.name?.trim()

    if (!cui || !name || cui === currentEntityCui || seenCuis.has(cui)) {
      continue
    }

    seenCuis.add(cui)
    uniqueRelations.push({ cui, name })
  }

  return uniqueRelations
}

function getSingleEntityRelationCui(
  relations: readonly EntityHierarchyRelation[],
): string | undefined {
  return relations.length === 1 ? relations[0]?.cui : undefined
}

function areQueryKeysEqual(
  left: readonly unknown[],
  right: readonly unknown[],
): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function toChallengeEntityReportType(
  reportType: GqlReportType | null | undefined,
): ChallengeEntityReportType | undefined {
  return toExecutionReportType(reportType ?? undefined)
}

/**
 * The map's frame while its code and data load. With the map's own description
 * as its words, a reader without JavaScript (or an agent) learns what the map
 * shows instead of a "loading" note that never ends (QA SEO-014).
 */
function MapPreviewSectionFallback({ description }: { readonly description?: string }) {
  const text = description?.replace(/\*\*/g, '').trim()
  return (
    <Card className="overflow-hidden rounded-[28px] border-border/50">
      <CardContent className="flex h-[420px] flex-col items-center justify-center gap-1 p-6 sm:h-[460px]">
        {/* The spinner is the status; the description is plain text a screen reader reads once, not a live region. */}
        <LoadingSpinner />
        {text ? <p className="max-w-md text-center text-sm text-muted-foreground">{text}</p> : <span className="sr-only">{t`Loading map...`}</span>}
      </CardContent>
    </Card>
  )
}

function DeferredSectionFallback(props: {
  readonly titleWidthClassName?: string
  readonly bodyHeightClassName?: string
  readonly showControls?: boolean
}) {
  const {
    titleWidthClassName = 'w-40',
    bodyHeightClassName = 'h-[320px]',
    showControls = false,
  } = props

  return (
    <div className="space-y-3">
      <Card className="rounded-[28px] border-border/50">
        <CardHeader>
          <Skeleton className={`h-6 ${titleWidthClassName}`} />
        </CardHeader>
        <CardContent>
          <Skeleton className={`w-full ${bodyHeightClassName}`} />
        </CardContent>
      </Card>

      {showControls ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Skeleton className="h-10 w-36 rounded-full" />
          <Skeleton className="h-10 w-44 rounded-full" />
        </div>
      ) : null}
    </div>
  )
}

function EntityViewContentFallback() {
  return (
    <Card className="rounded-[28px] border-border/50">
      <CardContent className="flex min-h-[360px] items-center justify-center p-6">
        <LoadingSpinner text={t`Loading view…`} />
      </CardContent>
    </Card>
  )
}

function EntityViewUnavailable({
  feature,
  locale,
}: {
  readonly feature: string
  readonly locale: 'ro' | 'en'
}) {
  return (
    <Card className="rounded-[28px] border-border/50">
      <CardHeader>
        <CardTitle>{feature}</CardTitle>
      </CardHeader>
      <CardContent>
        <Alert>
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>
            {locale === 'en'
              ? 'Not available on the new API yet'
              : 'Indisponibil momentan în noul API'}
          </AlertTitle>
          <AlertDescription>
            {locale === 'en'
              ? 'This section is paused during the migration. Budget execution and public procurement remain available.'
              : 'Această secțiune este oprită pe durata migrării. Execuțiile bugetare și achizițiile publice rămân disponibile.'}
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  )
}

export function ChallengeEntityAnalysisPage({
  entityCui,
  languageQuery,
  pageVariant = 'primarie',
  hasExplicitReportType = true,
  state,
  commitmentsGrouping,
  commitmentsDetailLevel,
  analyticsTarget,
  initialSettings,
  forcedSettings,
  ssrLoaderPayload,
  ssrEntityDetailsParams,
  ssrEntityExecutionLineItemsParams,
  onStateChange,
  insSearch = {},
  commitmentPeriodSelection,
  onCommitmentPeriodSelectionChange,
  onInsSearchChange,
  onCommitmentsViewStateChange,
  onAnalyticsTargetChange,
  onEntityCuiChange,
  onEntityResolved,
  belowHeader,
}: ChallengeEntityAnalysisPageProps) {
  const {
    periodType,
    selectedYear,
    quarter,
    month,
    reportType: stateReportType,
    mainCreditorCui,
    normalization: normalizationMode,
    activeView,
    treemapAccountCategory,
    expenseType,
    treemapPrimary,
    treemapDepth,
    treemapPath,
    evolutionAccountCategory,
    evolutionPrimary,
    mapPreviewKey,
  } = state
  const locale = languageQuery === 'en' ? 'en' : 'ro'
  const isRedesignOnlyApi = isRedesignOnlyApiDeployment()
  const isIndependentNativeView = isRedesignOnlyApi && (activeView === 'commitments' || (activeView === 'ins' && onInsSearchChange !== undefined))
  const queryClient = useQueryClient()
  const entityTypeLabel = useEntityTypeLabel()
  const selectedMapPreviewDefinition = useMemo(
    () => getChallengeEntityMapPreviewDefinition(mapPreviewKey),
    [mapPreviewKey],
  )
  const selectedMapPreviewFallbackViewport = useMemo(
    () => clonePublicMapViewport(selectedMapPreviewDefinition.fallbackViewport),
    [selectedMapPreviewDefinition],
  )
  const selectedMapPreviewStateDefinition = useMemo(
    () =>
      localizeMapPreviewState(
        selectedMapPreviewDefinition.key,
        selectedMapPreviewDefinition.mapState,
        languageQuery,
      ),
    [languageQuery, selectedMapPreviewDefinition],
  )
  const [isMapPreviewSelectorExpanded, setIsMapPreviewSelectorExpanded] =
    useState(false)
  const [isTreemapControlsExpanded, setIsTreemapControlsExpanded] =
    useState(false)
  const lineItemsFrameRef = useRef<HTMLDivElement>(null)
  const lineItemsHeightRef = useRef<{ cui: string; height: number }>(undefined)
  const [publicMapViewport, setPublicMapViewport] =
    useState<PublicMapViewport>()
  const seededPublicMapEntityCuiRef = useRef<string | null>(null)
  const seededPublicMapViewportSourceRef = useRef<'fallback' | 'entity' | null>(
    null,
  )
  const lastAutoSeededPublicMapViewportRef = useRef<
    PublicMapViewport | undefined
  >(undefined)
  const rememberedAggregateReportTypeRef = useRef<{
    readonly entityCui: string
    readonly reportType: ChallengeEntityAggregateReportType
  } | null>(null)
  const [
    resolvedEntityDefaultReportTypeState,
    setResolvedEntityDefaultReportTypeState,
  ] = useState<ResolvedEntityDefaultReportType | null>(null)
  const {
    currency: requestedCurrency,
    inflationAdjusted: requestedInflationAdjusted,
    source: settingsSource,
    setSettings,
  } = useGlobalSettings(initialSettings ?? {
    currency: DEFAULT_CURRENCY,
    inflationAdjusted: DEFAULT_INFLATION_ADJUSTED,
  }, forcedSettings)
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrationSnapshot,
    getServerHydrationSnapshot,
  )
  const currency = !isHydrated && settingsSource?.currency === 'persisted'
    ? initialSettings?.currency ?? DEFAULT_CURRENCY
    : requestedCurrency
  const inflationAdjusted = !isHydrated && settingsSource?.inflationAdjusted === 'persisted'
    ? initialSettings?.inflationAdjusted ?? DEFAULT_INFLATION_ADJUSTED
    : requestedInflationAdjusted
  const displayCurrency = currency
  const displayInflationAdjusted = inflationAdjusted
  const resolvedSsrEntityDetailsParams =
    ssrLoaderPayload?.ssrEntityDetailsParams ?? ssrEntityDetailsParams
  const resolvedSsrEntityExecutionLineItemsParams =
    ssrLoaderPayload?.ssrEntityExecutionLineItemsParams ??
    ssrEntityExecutionLineItemsParams
  const ssrEntityDetailsCacheData = useMemo(() => {
    if (!resolvedSsrEntityDetailsParams) {
      return undefined
    }

    const ssrQueryOptions = entityDetailsQueryOptions(
      resolvedSsrEntityDetailsParams,
    )

    return queryClient.getQueryData<EntityDetailsData>(ssrQueryOptions.queryKey)
  }, [queryClient, resolvedSsrEntityDetailsParams])
  const ssrEntityExecutionLineItemsCacheData = useMemo(() => {
    if (!resolvedSsrEntityExecutionLineItemsParams) {
      return undefined
    }

    const ssrQueryOptions = entityExecutionLineItemsQueryOptions(
      resolvedSsrEntityExecutionLineItemsParams,
    )

    return queryClient.getQueryData<EntityExecutionLineItemsData>(
      ssrQueryOptions.queryKey,
    )
  }, [queryClient, resolvedSsrEntityExecutionLineItemsParams])
  const reportPeriod = useMemo(
    () =>
      buildChallengeEntityAnalysisReportPeriod({
        periodType,
        selectedYear,
        quarter,
        month,
      }),
    [month, periodType, quarter, selectedYear],
  )
  const trendPeriod = useMemo(
    () =>
      buildChallengeEntityAnalysisTrendPeriod({
        periodType,
        selectedYear,
      }),
    [periodType, selectedYear],
  )
  const periodLabel = usePeriodLabel(reportPeriod) || String(selectedYear)
  const showPeriodGrowth =
    state.showPeriodGrowth ?? CHALLENGE_SHOW_PERIOD_GROWTH
  const queryNormalizationOptions = useMemo<NormalizationOptions>(
    () => ({
      normalization: normalizationMode,
      show_period_growth: showPeriodGrowth,
      currency,
      inflation_adjusted: inflationAdjusted,
    }),
    [currency, inflationAdjusted, normalizationMode, showPeriodGrowth],
  )
  // Resolve the requested settings once. Every label, formatter and export
  // below uses the APPLIED values, so the page never claims an adjustment or a
  // currency the numbers do not carry; the caveats drive the notice.
  const appliedNormalization = useMemo(
    () =>
      resolveAppliedNormalization({
        normalization: normalizationMode,
        show_period_growth: showPeriodGrowth,
        currency: displayCurrency,
        inflation_adjusted: displayInflationAdjusted,
      }),
    [displayCurrency, displayInflationAdjusted, normalizationMode, showPeriodGrowth],
  )
  const appliedCurrency = appliedNormalization.currency
  const appliedInflationAdjusted = appliedNormalization.inflationAdjusted
  const displayNormalizationOptions = useMemo<NormalizationOptions>(
    () => ({
      normalization: normalizationMode,
      show_period_growth: showPeriodGrowth,
      currency: appliedCurrency,
      inflation_adjusted: appliedInflationAdjusted,
    }),
    [appliedCurrency, appliedInflationAdjusted, normalizationMode, showPeriodGrowth],
  )
  const localizedSelectedMapPreviewName = useMemo(
    () =>
      formatLocalizedMapPreviewName(
        selectedMapPreviewDefinition.key,
        languageQuery,
        periodLabel,
      ),
    [languageQuery, periodLabel, selectedMapPreviewDefinition.key],
  )
  const entityRelationshipsQuery = useEntityRelationships({
    cui: entityCui,
  })
  const relationshipChildren = entityRelationshipsQuery.data?.children ?? []
  const preloadedParentMainCreditors = useMemo(
    () =>
      uniqueEntityRelations(
        ssrEntityDetailsCacheData?.parents ?? [],
        entityCui,
      ),
    [entityCui, ssrEntityDetailsCacheData?.parents],
  )
  const relationshipParentMainCreditors = useMemo(
    () =>
      uniqueEntityRelations(
        entityRelationshipsQuery.data?.parents ?? [],
        entityCui,
      ),
    [entityCui, entityRelationshipsQuery.data?.parents],
  )
  const shouldUseEntityDefaultReportType =
    !isIndependentNativeView && pageVariant === 'entities' &&
    !hasExplicitReportType &&
    stateReportType === DEFAULT_TREEMAP_FILTER_STATE.reportType
  const shouldInferMainCreditorFromParent =
    !isIndependentNativeView && pageVariant !== 'entities' && !shouldUseEntityDefaultReportType
  const inferredMainCreditorCui =
    mainCreditorCui ??
    (
      shouldInferMainCreditorFromParent
        ? (
            getSingleEntityRelationCui(relationshipParentMainCreditors) ??
            getSingleEntityRelationCui(preloadedParentMainCreditors)
          )
        : undefined
    )
  const hasPreloadedOrRelationshipParentMainCreditor =
    preloadedParentMainCreditors.length > 0 ||
    relationshipParentMainCreditors.length > 0
  const shouldForceDetailedForParentOnlyEntity =
    shouldInferMainCreditorFromParent &&
    hasPreloadedOrRelationshipParentMainCreditor &&
    relationshipChildren.length === 0
  const preloadedEntityDefaultReportType = useMemo(
    () =>
      ssrEntityDetailsCacheData?.cui === entityCui
        ? toChallengeEntityReportType(
            ssrEntityDetailsCacheData.default_report_type,
          )
        : toChallengeEntityReportType(
            ssrLoaderPayload?.entitySeoSnapshot?.defaultReportType as
              | GqlReportType
              | null
              | undefined,
          ),
    [
      entityCui,
      ssrEntityDetailsCacheData?.cui,
      ssrEntityDetailsCacheData?.default_report_type,
      ssrLoaderPayload?.entitySeoSnapshot?.defaultReportType,
    ],
  )
  const resolvedEntityDefaultReportType =
    resolvedEntityDefaultReportTypeState?.entityCui === entityCui
      ? resolvedEntityDefaultReportTypeState.reportType
      : undefined
  const entityDefaultReportTypeForQuery =
    shouldUseEntityDefaultReportType
      ? resolvedEntityDefaultReportType ?? preloadedEntityDefaultReportType
      : undefined
  const entityDetailsReportType =
    shouldForceDetailedForParentOnlyEntity
      ? 'DETAILED'
      : shouldUseEntityDefaultReportType
        ? entityDefaultReportTypeForQuery
        : stateReportType
  const entityDetailsQueryParams = useMemo(
    () => ({
      cui: entityCui,
      reportPeriod,
      reportType: entityDetailsReportType,
      trendPeriod,
      mainCreditorCui: inferredMainCreditorCui,
      ...queryNormalizationOptions,
    }),
    [
      entityCui,
      entityDetailsReportType,
      inferredMainCreditorCui,
      queryNormalizationOptions,
      reportPeriod,
      trendPeriod,
    ],
  )
  const ssrEntityDetailsPlaceholder = useMemo(() => {
    if (!ssrEntityDetailsCacheData || !resolvedSsrEntityDetailsParams) {
      return undefined
    }

    const ssrQueryOptions = entityDetailsQueryOptions(
      resolvedSsrEntityDetailsParams,
    )
    const currentQueryOptions = entityDetailsQueryOptions(
      entityDetailsQueryParams,
    )

    return areQueryKeysEqual(
      ssrQueryOptions.queryKey,
      currentQueryOptions.queryKey,
    )
      ? ssrEntityDetailsCacheData
      : undefined
  }, [
    entityDetailsQueryParams,
    resolvedSsrEntityDetailsParams,
    ssrEntityDetailsCacheData,
  ])
  const budgetEntityDetailsResult = useEntityDetails(entityDetailsQueryParams, {
    ssrPlaceholder: ssrEntityDetailsPlaceholder,
    ...(isIndependentNativeView ? { enabled: false } : {}),
  })
  const budgetEntityDetailsQuery = {
    ...budgetEntityDetailsResult,
    data: budgetEntityDetailsResult.isPlaceholderData ? undefined : budgetEntityDetailsResult.data,
  }
  const entityIdentityQuery = useQuery({
    ...entityIdentityQueryOptions(entityCui, selectedYear),
    enabled: isIndependentNativeView && /^[0-9]{1,10}$/.test(entityCui),
    // Header controls retain user state; this projection asserts no fiscal report default.
    select: (identity): EntityDetailsData | null => identity === null ? null : {
      ...identity, default_report_type: stateReportType,
    },
  })
  const entityDetailsQuery = isIndependentNativeView ? entityIdentityQuery : budgetEntityDetailsQuery
  useRecentEntities(
    !isIndependentNativeView && pageVariant === 'entities' && entityDetailsQuery.data
      ? entityDetailsQuery.data
      : null,
  )
  const previousOverviewRef = useRef<{
    readonly data: EntityDetailsData
    readonly period: ReportPeriodInput
    readonly normalization: NormalizationOptions
    readonly reportType: ChallengeEntityReportType | undefined
    readonly creditor: string | undefined
  } | undefined>(undefined)
  const confirmedBudget = budgetEntityDetailsQuery.data
  // The views that keep the last confirmed overview on screen while another period loads: the budget's, and the
  // procurement view, whose year bars change the page's year (owner, 1 December 2026).
  const canRetainOverview = pageVariant === 'entities' && (activeView === 'main-info' || activeView === 'contracts')
  useEffect(() => {
    if (canRetainOverview && confirmedBudget?.cui === entityCui) {
      previousOverviewRef.current = {
        data: confirmedBudget,
        period: reportPeriod,
        normalization: displayNormalizationOptions,
        reportType: entityDetailsReportType ?? toChallengeEntityReportType(confirmedBudget.default_report_type),
        creditor: inferredMainCreditorCui,
      }
    } else if (!canRetainOverview || confirmedBudget === null || previousOverviewRef.current?.data.cui !== entityCui) {
      previousOverviewRef.current = undefined
    }
  }, [canRetainOverview, confirmedBudget, displayNormalizationOptions, entityCui, entityDetailsReportType, inferredMainCreditorCui, reportPeriod])

  // Keep the displayed period and units tied to the result that supplied them.
  const previousOverview = previousOverviewRef.current
  const retainedOverview =
    canRetainOverview && confirmedBudget === undefined && previousOverview?.data.cui === entityCui
      ? previousOverview
      : undefined
  const overviewEntity = entityDetailsQuery.data ?? retainedOverview?.data
  const requestedReportType = entityDetailsReportType ?? stateReportType
  const displayedOverview = retainedOverview &&
    retainedOverview.reportType === requestedReportType &&
    retainedOverview.creditor === inferredMainCreditorCui &&
    retainedOverview.normalization.inflation_adjusted === appliedInflationAdjusted
      ? retainedOverview
      : undefined
  const overviewBudget = entityDetailsQuery.data ?? displayedOverview?.data
  const overviewPeriod = displayedOverview?.period ?? reportPeriod
  const overviewNormalization = displayedOverview?.normalization ?? displayNormalizationOptions
  // The API's CPI base year: real values' unit names it, and real values are offered only for a year it covers.
  // Real values carry it in their details; for nominal ones the browser reads it, never holding the render.
  const offeredCpiBaseYear = useCpiBaseYear({
    cui: entityCui,
    year: selectedYear,
    reportType: 'PRINCIPAL_AGGREGATED',
    enabled: !appliedInflationAdjusted && forcedSettings?.inflationAdjusted === undefined && Boolean(entityCui),
  })
  const cpiBaseYear = overviewBudget?.cpiBaseYear ?? (appliedInflationAdjusted ? null : offeredCpiBaseYear)
  // The selected year has no price index yet: the cards show its nominal amounts, labelled so.
  const notAdjustedYear = overviewBudget?.notInflationAdjustedYear ?? null
  const summaryNormalization = notAdjustedYear === null ? overviewNormalization : { ...overviewNormalization, inflation_adjusted: false }
  // The years the real chart leaves out: past the API's CPI base year (the details say which, from that one year).
  const unadjustedTrendYears = overviewNormalization.inflation_adjusted ? overviewBudget?.yearsWithoutPriceIndex ?? [] : []
  const overviewPeriodLabel = usePeriodLabel(overviewPeriod) || periodLabel
  const overviewAnchor = overviewPeriod.selection.interval?.start
  const overviewYear = overviewAnchor ? Number(overviewAnchor.slice(0, 4)) : selectedYear
  const isCountyLevelMapEntity = isCountyCouncilEntity(overviewEntity)
  const isBucharestMunicipality = Boolean(
    overviewEntity?.cui === '4267117',
  )
  const isUatEntity = Boolean(overviewEntity?.is_uat)
  const hasResolvedEntityDetails = !isIndependentNativeView && Boolean(budgetEntityDetailsQuery.data)
  const canUsePerCapitaNormalization = supportsEntityPopulation(overviewEntity)
  const supportsEntityMapPreview = Boolean(
    overviewEntity &&
    (isUatEntity || isCountyLevelMapEntity || isBucharestMunicipality),
  )
  const entityMapViewType = useMemo<'UAT' | 'County'>(() => {
    if (isCountyLevelMapEntity) {
      return 'County'
    }

    return 'UAT'
  }, [isCountyLevelMapEntity])
  const entityGeoJsonQuery = useGeoJsonData(entityMapViewType, {
    enabled: supportsEntityMapPreview,
  })
  const entityGeoJsonData = entityGeoJsonQuery.data
  const parentMainCreditorEntities = useMemo(
    () => {
      return uniqueEntityRelations(
        [
          ...preloadedParentMainCreditors,
          ...relationshipParentMainCreditors,
          ...(entityDetailsQuery.data?.parents ?? []),
        ],
        entityCui,
      )
    },
    [
      entityCui,
      entityDetailsQuery.data?.parents,
      preloadedParentMainCreditors,
      relationshipParentMainCreditors,
    ],
  )
  const hasParentMainCreditors = parentMainCreditorEntities.length > 0
  const hasLinkedSubordinates = relationshipChildren.length > 0
  const showParentMainCreditorSection =
    hasParentMainCreditors && !hasLinkedSubordinates
  const shouldForceDetailedForParentMainCreditorSection =
    showParentMainCreditorSection && shouldInferMainCreditorFromParent
  const queriedEntityDefaultReportType = toChallengeEntityReportType(
    entityDetailsQuery.data?.default_report_type,
  )
  const isSecondaryCreditorEntity =
    entityDetailsQuery.data?.entity_type === 'secondary_creditor' ||
    ssrLoaderPayload?.entitySeoSnapshot?.entityType === 'secondary_creditor'
  const selectedReportType =
    isIndependentNativeView ? stateReportType : shouldForceDetailedForParentMainCreditorSection
      ? 'DETAILED'
      : shouldUseEntityDefaultReportType
        ? (
            queriedEntityDefaultReportType ??
            entityDefaultReportTypeForQuery ??
            stateReportType
          )
        : stateReportType
  const isResolvingEntityDefaultReportType =
    shouldUseEntityDefaultReportType &&
    queriedEntityDefaultReportType !== undefined &&
    entityDetailsReportType !== queriedEntityDefaultReportType
  const rememberedAggregateReportType =
    rememberedAggregateReportTypeRef.current?.entityCui === entityCui
      ? rememberedAggregateReportTypeRef.current.reportType
      : 'PRINCIPAL_AGGREGATED'
  const shouldUseSecondaryAggregateReportType =
    selectedReportType === 'SECONDARY_AGGREGATED' ||
    queriedEntityDefaultReportType === 'SECONDARY_AGGREGATED' ||
    preloadedEntityDefaultReportType === 'SECONDARY_AGGREGATED' ||
    entityDefaultReportTypeForQuery === 'SECONDARY_AGGREGATED' ||
    stateReportType === 'SECONDARY_AGGREGATED' ||
    isSecondaryCreditorEntity ||
    (hasParentMainCreditors && hasLinkedSubordinates)
  const aggregateReportType: ChallengeEntityAggregateReportType =
    shouldUseSecondaryAggregateReportType
      ? 'SECONDARY_AGGREGATED'
      : selectedReportType === 'DETAILED'
        ? rememberedAggregateReportType
        : 'PRINCIPAL_AGGREGATED'
  const reportTypeOptions = useMemo(
    () => [aggregateReportType, CHALLENGE_ENTITY_DETAILED_REPORT_TYPE] as const,
    [aggregateReportType],
  )
  const canChangeReportType = !shouldForceDetailedForParentMainCreditorSection
  useEffect(() => {
    if (isIndependentNativeView) return
    rememberedAggregateReportTypeRef.current = {
      entityCui,
      reportType: aggregateReportType,
    }
  }, [aggregateReportType, entityCui, isIndependentNativeView])
  const mainCreditorOptions = useMemo<readonly ChallengeEntityMainCreditorOption[]>(
    () =>
      parentMainCreditorEntities.map((parentEntity) => ({
        id: parentEntity.cui,
        label: parentEntity.name,
      })),
    [parentMainCreditorEntities],
  )
  // The procurement view shows no budget line: its items are read when a view that shows them opens.
  // One decision for the page: the details say whether the selected year has a price index
  // (`notInflationAdjustedYear`); with real values asked for, the line items wait for it and follow it.
  const lineItemsNominalYear = confirmedBudget?.notInflationAdjustedYear ?? null
  const shouldEnableEntityLineItemsQuery =
    !isIndependentNativeView && activeView !== 'contracts' && (!shouldUseEntityDefaultReportType ||
    entityDetailsReportType === selectedReportType) &&
    (!queryNormalizationOptions.inflation_adjusted || confirmedBudget !== undefined)
  const entityLineItemsQueryParams = useMemo(
    () => ({
      cui: entityCui,
      reportPeriod,
      reportType: selectedReportType,
      mainCreditorCui: inferredMainCreditorCui,
      enabled: shouldEnableEntityLineItemsQuery,
      ...queryNormalizationOptions,
      inflation_adjusted: Boolean(queryNormalizationOptions.inflation_adjusted) && lineItemsNominalYear === null,
    }),
    [
      lineItemsNominalYear,
      entityCui,
      inferredMainCreditorCui,
      queryNormalizationOptions,
      reportPeriod,
      selectedReportType,
      shouldEnableEntityLineItemsQuery,
    ],
  )
  const ssrEntityExecutionLineItemsPlaceholder = useMemo(() => {
    if (
      !ssrEntityExecutionLineItemsCacheData ||
      !resolvedSsrEntityExecutionLineItemsParams
    ) {
      return undefined
    }

    const ssrQueryOptions = entityExecutionLineItemsQueryOptions(
      resolvedSsrEntityExecutionLineItemsParams,
    )
    const currentQueryOptions = entityExecutionLineItemsQueryOptions(
      entityLineItemsQueryParams,
    )

    return areQueryKeysEqual(
      ssrQueryOptions.queryKey,
      currentQueryOptions.queryKey,
    )
      ? ssrEntityExecutionLineItemsCacheData
      : undefined
  }, [
    entityLineItemsQueryParams,
    resolvedSsrEntityExecutionLineItemsParams,
    ssrEntityExecutionLineItemsCacheData,
  ])
  const entityLineItemsResult = useEntityExecutionLineItems(
    entityLineItemsQueryParams,
    {
      ssrPlaceholder: ssrEntityExecutionLineItemsPlaceholder,
    },
  )
  const entityLineItemsQuery = {
    ...entityLineItemsResult,
    data: entityLineItemsResult.isPlaceholderData ? undefined : entityLineItemsResult.data,
  }
  const isLineItemsUnavailable =
    entityLineItemsQuery.isError || entityLineItemsQuery.data === undefined || Boolean(retainedOverview)
  // The line items' amounts are nominal when their year has no price index yet (`notInflationAdjustedYear`).
  const lineItemsNormalizationOptions = useMemo<NormalizationOptions>(
    () => lineItemsNominalYear === null
      ? displayNormalizationOptions
      : { ...displayNormalizationOptions, inflation_adjusted: false },
    [displayNormalizationOptions, lineItemsNominalYear],
  )
  useEffect(() => {
    if (
      !shouldUseEntityDefaultReportType ||
      queriedEntityDefaultReportType === undefined ||
      resolvedEntityDefaultReportType === queriedEntityDefaultReportType
    ) {
      return
    }

    setResolvedEntityDefaultReportTypeState({
      entityCui,
      reportType: queriedEntityDefaultReportType,
    })
  }, [
    entityCui,
    queriedEntityDefaultReportType,
    resolvedEntityDefaultReportType,
    shouldUseEntityDefaultReportType,
  ])
  const selectedMapPreviewCopy = useMemo(
    () =>
      selectedMapPreviewDefinition.buildPreviewCopy({
        selectedPeriodLabel: periodLabel,
        normalization: normalizationMode,
        currency,
        inflationAdjusted,
        reportType: selectedReportType,
      }),
    [
      currency,
      inflationAdjusted,
      normalizationMode,
      periodLabel,
      selectedReportType,
      selectedMapPreviewDefinition,
    ],
  )
  useEffect(() => {
    if (
      !shouldForceDetailedForParentMainCreditorSection ||
      !hasExplicitReportType ||
      stateReportType === 'DETAILED'
    ) {
      return
    }

    onStateChange({
      reportType: 'DETAILED',
      treemapPath: [],
    })
  }, [
    hasExplicitReportType,
    onStateChange,
    shouldForceDetailedForParentMainCreditorSection,
    stateReportType,
  ])
  useEffect(() => {
    if (
      !hasResolvedEntityDetails ||
      supportsEntityPopulation(confirmedBudget) ||
      normalizationMode !== 'per_capita'
    ) {
      return
    }

    onStateChange({ normalization: 'total' })
  }, [
    confirmedBudget,
    hasResolvedEntityDetails,
    normalizationMode,
    onStateChange,
  ])
  const subordinateRankingQuery = useQuery({
    ...challengeEntitySubordinateRankingQueryOptions({
      entityCui,
      reportPeriod,
      normalizationOptions: {
        currency,
        // A year with no price index yet is read nominal, as the rest of the page shows it.
        inflation_adjusted: inflationAdjusted && notAdjustedYear === null,
      },
      enabled:
        !isIndependentNativeView && !showParentMainCreditorSection &&
        (
          Boolean(entityRelationshipsQuery.data) ||
          entityRelationshipsQuery.isError
        ),
    }),
  })

  const isInitialLoading =
    ((entityDetailsQuery.isLoading || entityDetailsQuery.isPlaceholderData) && !overviewEntity) ||
    (!isIndependentNativeView && isResolvingEntityDefaultReportType)
  const canMeasureLineItems = activeView === 'main-info' && !isInitialLoading &&
    Boolean(overviewEntity) && !isLineItemsUnavailable
  useLayoutEffect(() => {
    const frame = lineItemsFrameRef.current
    if (!frame || !canMeasureLineItems) return
    const measure = () => {
      lineItemsHeightRef.current = { cui: entityCui, height: frame.offsetHeight }
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [entityCui, canMeasureLineItems])

  const treemapLineItems = useMemo(
    () =>
      (entityLineItemsQuery.data?.nodes ?? []).filter(
        (lineItem) =>
          lineItem.account_category === treemapAccountCategory &&
          (
            treemapAccountCategory !== 'ch' ||
            matchesSelectedExpenseType(lineItem, expenseType)
          ),
      ),
    [entityLineItemsQuery.data?.nodes, expenseType, treemapAccountCategory],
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
    normalization: displayNormalizationOptions.normalization,
    currency: displayNormalizationOptions.currency,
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
  const visibleSubordinateRankings = useMemo(
    () => subordinateRankingQuery.data?.nodes ?? [],
    [subordinateRankingQuery.data?.nodes],
  )
  const totalSubordinateCount =
    subordinateRankingQuery.data?.pageInfo?.totalCount ?? 0

  const summaryTrends = useMemo(
    () => ({
      income: toTrendValues(overviewBudget?.incomeTrend, overviewPeriod),
      expenses: toTrendValues(overviewBudget?.expenseTrend, overviewPeriod),
      balance: toTrendValues(overviewBudget?.balanceTrend, overviewPeriod),
    }),
    [
      overviewPeriod,
      overviewBudget,
    ],
  )

  const parentMainCreditorCards = useMemo<ChallengeEntitySubordinateCardItem[]>(
    () =>
      parentMainCreditorEntities.map((parentEntity) => ({
        entityCui: parentEntity.cui,
        entityName: parentEntity.name,
        entityTypeLabel:
          locale === 'en' ? 'Main budget creditor' : 'Ordonator principal',
        entitySearch: {
          year: selectedYear,
          period: periodType,
          ...(periodType === 'QUARTER' ? { quarter } : {}),
          ...(periodType === 'MONTH' ? { month } : {}),
          report_type: 'PRINCIPAL_AGGREGATED',
          normalization: normalizationMode,
          currency: displayCurrency,
          inflation_adjusted: displayInflationAdjusted,
          ...(languageQuery === 'en' ? { lang: 'en' as const } : {}),
        },
      })),
    [
      displayCurrency,
      displayInflationAdjusted,
      languageQuery,
      locale,
      month,
      normalizationMode,
      parentMainCreditorEntities,
      periodType,
      quarter,
      selectedYear,
    ],
  )

  const subordinateCards = useMemo<ChallengeEntitySubordinateCardItem[]>(
    () =>
      visibleSubordinateRankings.map((subordinateEntity) => {
        const rawEntityTypeLabel = subordinateEntity.entity_type
          ? entityTypeLabel.map(subordinateEntity.entity_type)
          : null
        const subordinateEntityTypeLabel =
          rawEntityTypeLabel && !rawEntityTypeLabel.startsWith('id::')
            ? rawEntityTypeLabel
            : null
        const rawAmount = Number(
          subordinateEntity.total_amount ?? subordinateEntity.amount ?? 0,
        )
        const totalSpending =
          normalizationMode === 'per_capita'
            ? subordinateEntity.per_capita_amount == null
              ? null
              : Number(subordinateEntity.per_capita_amount)
            : rawAmount

        return {
          entityCui: subordinateEntity.entity_cui,
          entityName: subordinateEntity.entity_name,
          entityTypeLabel: subordinateEntityTypeLabel,
          totalSpending,
          entitySearch: {
            year: selectedYear,
            period: periodType,
            ...(periodType === 'QUARTER' ? { quarter } : {}),
            ...(periodType === 'MONTH' ? { month } : {}),
            report_type: 'DETAILED',
            main_creditor_cui: inferredMainCreditorCui ?? entityCui,
            normalization: normalizationMode,
            currency: displayCurrency,
            inflation_adjusted: displayInflationAdjusted,
            ...(languageQuery === 'en' ? { lang: 'en' as const } : {}),
          },
        }
      }),
    [
      displayCurrency,
      displayInflationAdjusted,
      entityCui,
      entityTypeLabel,
      inferredMainCreditorCui,
      languageQuery,
      month,
      normalizationMode,
      periodType,
      quarter,
      selectedYear,
      visibleSubordinateRankings,
    ],
  )

  const entityPublicMapViewport = useMemo(() => {
    if (
      !supportsEntityMapPreview ||
      !entityDetailsQuery.data ||
      !entityGeoJsonData
    ) {
      return undefined
    }

    return toPublicMapViewport(
      getEntityFeatureInfo(entityDetailsQuery.data, entityGeoJsonData),
    )
  }, [entityDetailsQuery.data, entityGeoJsonData, supportsEntityMapPreview])
  const isEntityPublicMapViewportReady = useMemo(
    () =>
      supportsEntityMapPreview &&
      Boolean(entityDetailsQuery.data) &&
      !entityDetailsQuery.isFetching &&
      (
        Boolean(entityGeoJsonData) ||
        Boolean(entityGeoJsonQuery.error) ||
        !entityGeoJsonQuery.isLoading
      ),
    [
      entityDetailsQuery.data,
      entityDetailsQuery.isFetching,
      entityGeoJsonData,
      entityGeoJsonQuery.error,
      entityGeoJsonQuery.isLoading,
      supportsEntityMapPreview,
    ],
  )
  const isPublicMapPreviewReady =
    publicMapViewport !== undefined &&
    seededPublicMapEntityCuiRef.current === entityCui &&
    seededPublicMapViewportSourceRef.current !== null

  const seedPublicMapViewport = useCallback(
    (nextViewport: PublicMapViewport, source: 'fallback' | 'entity') => {
      setPublicMapViewport((previousViewport) =>
        arePublicMapViewportsEqual(previousViewport, nextViewport)
          ? previousViewport
          : nextViewport,
      )
      seededPublicMapEntityCuiRef.current = entityCui
      seededPublicMapViewportSourceRef.current = source
      lastAutoSeededPublicMapViewportRef.current =
        clonePublicMapViewport(nextViewport)
    },
    [entityCui],
  )

  const showAllSubordinatesSearch = useMemo(
    () => ({
      ...(languageQuery === 'en' ? { lang: 'en' as const } : {}),
      view: 'table',
      sortBy: 'total_amount',
      sortOrder: 'desc',
      filter: {
        account_category: 'ch',
        main_creditor_cui: entityCui,
        report_period: reportPeriod,
        report_type: toReportTypeValue('DETAILED'),
        normalization: normalizationMode,
        currency: displayCurrency,
        inflation_adjusted: displayInflationAdjusted,
        show_period_growth: showPeriodGrowth,
        exclude: {
          entity_cuis: [entityCui],
        },
      },
    }),
    [
      displayCurrency,
      displayInflationAdjusted,
      entityCui,
      languageQuery,
      normalizationMode,
      reportPeriod,
      showPeriodGrowth,
    ],
  )
  const handleSelectedPeriodChange = useCallback(
    (nextPeriodLabel: string) => {
      if (periodType === 'MONTH') {
        const nextMonth = nextPeriodLabel as TMonth
        if (nextMonth !== month) {
          onStateChange({ month: nextMonth })
        }
        return
      }

      if (periodType === 'QUARTER') {
        const nextQuarter = nextPeriodLabel as TQuarter
        if (nextQuarter !== quarter) {
          onStateChange({ quarter: nextQuarter })
        }
      }
    },
    [month, onStateChange, periodType, quarter],
  )

  const handleYearChange = useCallback(
    (nextYear: number) => {
      if (!Number.isFinite(nextYear) || nextYear === selectedYear) {
        return
      }

      onStateChange({ selectedYear: nextYear })
    },
    [onStateChange, selectedYear],
  )
  const canPrefetchPeriod =
    activeView === 'main-info' && canRetainOverview && isHydrated && Boolean(overviewEntity) &&
    (!shouldUseEntityDefaultReportType || entityDetailsReportType !== undefined)
  const prefetchPeriod = useDebouncedCallback((target: ReturnType<typeof entityDetailsQueryOptions>) => {
    // Keep speculative summary reads from competing with an active read.
    if (!queryClient.isFetching({ queryKey: ['entityDetails'] })) {
      void queryClient.prefetchQuery(target)
    }
  }, PERIOD_PREFETCH_DELAY_MS)
  const cancelPeriodPrefetch = prefetchPeriod.cancel
  useEffect(() => cancelPeriodPrefetch, [cancelPeriodPrefetch, entityDetailsQueryParams, canPrefetchPeriod])
  const handlePeriodIntent = useCallback((patch: ChallengeEntityReportControlsChange) => {
    cancelPeriodPrefetch()
    if (!canPrefetchPeriod) return
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData) return

    const next = {
      periodType,
      selectedYear: patch.selectedYear ?? selectedYear,
      quarter: patch.quarter ?? quarter,
      month: patch.month ?? month,
    }
    const targetPeriod = buildChallengeEntityAnalysisReportPeriod(next)
    if (areQueryKeysEqual([targetPeriod], [reportPeriod])) return
    prefetchPeriod(entityDetailsQueryOptions({
      ...entityDetailsQueryParams,
      reportPeriod: targetPeriod,
      trendPeriod: buildChallengeEntityAnalysisTrendPeriod(next),
    }))
  }, [canPrefetchPeriod, cancelPeriodPrefetch, entityDetailsQueryParams, month, periodType, prefetchPeriod, quarter, reportPeriod, selectedYear])
  const handleChartPeriodIntent = useCallback((label: string) => {
    if (overviewPeriod.type !== periodType) return
    if (periodType === 'YEAR' && CHALLENGE_AVAILABLE_YEARS.includes(Number(label))) {
      handlePeriodIntent({ selectedYear: Number(label) })
    } else if (periodType === 'QUARTER' && /^Q[1-4]$/.test(label)) {
      handlePeriodIntent({ selectedYear: overviewYear, quarter: label as TQuarter })
    } else if (periodType === 'MONTH' && /^(0[1-9]|1[0-2])$/.test(label)) {
      handlePeriodIntent({ selectedYear: overviewYear, month: label as TMonth })
    } else {
      cancelPeriodPrefetch()
    }
  }, [cancelPeriodPrefetch, handlePeriodIntent, overviewPeriod.type, overviewYear, periodType])
  const handleChartPeriodChange = useCallback((label: string) => {
    if (overviewPeriod.type !== periodType) return
    if (overviewYear === selectedYear) {
      handleSelectedPeriodChange(label)
    } else if (periodType === 'QUARTER') {
      onStateChange({ selectedYear: overviewYear, quarter: label as TQuarter })
    } else if (periodType === 'MONTH') {
      onStateChange({ selectedYear: overviewYear, month: label as TMonth })
    }
  }, [handleSelectedPeriodChange, onStateChange, overviewPeriod.type, overviewYear, periodType, selectedYear])

  const handleCategoryPeriodChange = useCallback((patch: ChallengeEntityReportControlsChange) => {
    if (
      (patch.selectedYear === undefined || patch.selectedYear === selectedYear) &&
      (patch.month === undefined || patch.month === month) &&
      (patch.quarter === undefined || patch.quarter === quarter)
    ) return

    onStateChange(patch)
  }, [month, onStateChange, quarter, selectedYear])

  const analyticsView = analyticsTarget?.view ?? getDefaultBudgetItemAnalyticsViewState()
  const selectedBudgetItemAnalyticsProps =
    useMemo<BudgetItemAnalyticsProps | null>(() => {
      if (!analyticsTarget) {
        return null
      }

      const analyticsSelection = getBudgetItemAnalyticsSelection(
        analyticsTarget.target.path,
      )

      return {
        context: {
          entityCui,
          mainCreditorCui: inferredMainCreditorCui,
          supportsCommitments: !isRedesignOnlyApi,
          selectedYear,
          accountCategory: treemapAccountCategory,
          expenseType,
          reportType: selectedReportType,
          reportTypeOptions,
          reportCopyVariant:
            pageVariant === 'entities' ? 'entity' : 'city-hall',
          canChangeReportType,
          canChangeNormalization: canUsePerCapitaNormalization,
          currentReportPeriod: reportPeriod,
          historyReportPeriod: trendPeriod,
          normalization: normalizationMode,
          currency: isRedesignOnlyApi ? appliedCurrency : currency,
          inflationAdjusted: isRedesignOnlyApi ? appliedInflationAdjusted : inflationAdjusted,
          subjectLabel: analyticsTarget.target.subjectLabel ?? '',
          language: languageQuery,
          functionalCode: analyticsSelection.functionalCode,
          economicCode: analyticsSelection.economicCode,
        },
        analyticsView,
        onAnalyticsViewChange: (patch) => {
          if (!analyticsTarget) {
            return
          }

          onAnalyticsTargetChange?.({
            ...analyticsTarget,
            view: {
              ...analyticsView,
              ...patch,
            },
          })
        },
        onSelectionChange: (selection) => {
          if (selection === null) {
            onAnalyticsTargetChange?.(null)
            return
          }

          const nextPath = buildBudgetItemAnalyticsPath(selection)

          onAnalyticsTargetChange?.({
            target: {
              path: nextPath,
            },
            view: analyticsView,
          })
        },
        onReportTypeChange: (nextReportType) => {
          if (!canChangeReportType) {
            return
          }

          if (nextReportType !== selectedReportType) {
            onStateChange({ reportType: nextReportType })
          }
        },
        onNormalizationChange: (nextNormalization) => {
          if (
            nextNormalization === 'per_capita' &&
            !canUsePerCapitaNormalization
          ) {
            return
          }

          if (nextNormalization !== normalizationMode) {
            onStateChange({ normalization: nextNormalization })
          }
        },
        onInflationAdjustedChange: (nextInflationAdjusted) => {
          if (nextInflationAdjusted !== displayInflationAdjusted) {
            setSettings({ inflationAdjusted: nextInflationAdjusted })
          }
        },
        onExpenseTypeChange: (nextExpenseType) => {
          if (nextExpenseType !== expenseType) {
            onStateChange({
              expenseType: nextExpenseType,
              treemapPath: [],
            })
          }
        },
        onYearChange: handleYearChange,
        onPeriodChange: handleSelectedPeriodChange,
        onEntityCuiChange,
      }
    }, [
      analyticsTarget,
      analyticsView,
      canChangeReportType,
      canUsePerCapitaNormalization,
      displayInflationAdjusted,
      expenseType,
      entityCui,
      inferredMainCreditorCui,
      isRedesignOnlyApi,
      appliedCurrency,
      currency,
      inflationAdjusted,
      appliedInflationAdjusted,
      handleSelectedPeriodChange,
      handleYearChange,
      languageQuery,
      normalizationMode,
      onAnalyticsTargetChange,
      onEntityCuiChange,
      onStateChange,
      pageVariant,
      reportPeriod,
      reportTypeOptions,
      selectedReportType,
      selectedYear,
      setSettings,
      treemapAccountCategory,
      trendPeriod,
    ])
  const isBudgetItemAnalyticsOpen = Boolean(selectedBudgetItemAnalyticsProps)

  const handleBudgetItemAnalyticsRequest = useCallback(
    (request: BudgetItemAnalyticsRequest) => {
      onAnalyticsTargetChange?.({
        target: request,
        view: analyticsView,
      })
    },
    [analyticsView, onAnalyticsTargetChange],
  )

  const handleBudgetItemAnalyticsOpenChange = useCallback((open: boolean) => {
    if (!open) {
      onAnalyticsTargetChange?.(null)
    }
  }, [onAnalyticsTargetChange])

  useEffect(() => {
    if (entityDetailsQuery.data && !entityDetailsQuery.isFetching) {
      onEntityResolved?.()
    }
  }, [
    entityDetailsQuery.data,
    entityDetailsQuery.isFetching,
    onEntityResolved,
  ])


  useEffect(() => {
    if (!supportsEntityMapPreview) {
      return
    }

    if (seededPublicMapEntityCuiRef.current !== entityCui) {
      if (!isEntityPublicMapViewportReady) {
        return
      }

      const nextViewport =
        entityPublicMapViewport ?? selectedMapPreviewFallbackViewport

      seedPublicMapViewport(
        nextViewport,
        entityPublicMapViewport ? 'entity' : 'fallback',
      )
      return
    }

    if (seededPublicMapViewportSourceRef.current !== 'fallback') {
      return
    }

    const lastAutoSeededViewport = lastAutoSeededPublicMapViewportRef.current
    const isUsingAutoSeededFallbackViewport = arePublicMapViewportsEqual(
      publicMapViewport,
      lastAutoSeededViewport,
    )

    if (!isUsingAutoSeededFallbackViewport) {
      return
    }

    if (entityPublicMapViewport) {
      seedPublicMapViewport(entityPublicMapViewport, 'entity')
      return
    }

    if (
      !arePublicMapViewportsEqual(
        lastAutoSeededViewport,
        selectedMapPreviewFallbackViewport,
      )
    ) {
      seedPublicMapViewport(selectedMapPreviewFallbackViewport, 'fallback')
    }
  }, [
    entityCui,
    isEntityPublicMapViewportReady,
    entityPublicMapViewport,
    publicMapViewport,
    seedPublicMapViewport,
    selectedMapPreviewFallbackViewport,
    supportsEntityMapPreview,
  ])

  const handlePublicMapViewportChange = useCallback(
    (nextViewport: PublicMapViewport) => {
      setPublicMapViewport((previousViewport) => {
        const mergedViewport: PublicMapViewport = {
          mapZoom: nextViewport.mapZoom ?? previousViewport?.mapZoom,
          mapCenter: nextViewport.mapCenter ?? previousViewport?.mapCenter,
        }

        return arePublicMapViewportsEqual(previousViewport, mergedViewport)
          ? previousViewport
          : mergedViewport
      })
    },
    [],
  )

  const handleReportControlsChange = useCallback(
    (patch: {
      readonly periodType?: ReportPeriodType
      readonly selectedYear?: number
      readonly quarter?: TQuarter
      readonly month?: TMonth
      readonly reportType?: ChallengeEntityReportType
      readonly mainCreditorCui?: string
    }) => {
      onStateChange({
        ...patch,
        ...(patch.reportType !== undefined ? { treemapPath: [] } : {}),
      })
    },
    [onStateChange],
  )

  // The procurement view follows the page's year; a year picked there is the page's year, as a year (owner, 1 December 2026).
  const handleProcurementYearChange = useCallback(
    (year: number) => {
      if (!CHALLENGE_AVAILABLE_YEARS.includes(year)) return
      if (periodType === 'YEAR' && year === selectedYear) return
      handleReportControlsChange({ periodType: 'YEAR', selectedYear: year })
    },
    [handleReportControlsChange, periodType, selectedYear],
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
      reportType: canChangeReportType
        ? aggregateReportType
        : selectedReportType,
      normalization: DEFAULT_TREEMAP_FILTER_STATE.normalization,
      treemapAccountCategory:
        DEFAULT_TREEMAP_FILTER_STATE.treemapAccountCategory,
      expenseType: DEFAULT_TREEMAP_FILTER_STATE.expenseType,
      treemapPrimary: DEFAULT_TREEMAP_FILTER_STATE.treemapPrimary,
      treemapDepth: DEFAULT_TREEMAP_FILTER_STATE.treemapDepth,
      treemapPath: [],
    })
  }

  const handleReportTypeToggle = () => {
    if (!canChangeReportType) {
      return
    }

    const nextReportType =
      selectedReportType === CHALLENGE_ENTITY_DETAILED_REPORT_TYPE
        ? aggregateReportType
        : CHALLENGE_ENTITY_DETAILED_REPORT_TYPE

    onStateChange({
      reportType: nextReportType,
      treemapPath: [],
    })
  }

  const handleNormalizationToggle = () => {
    if (!canUsePerCapitaNormalization) {
      return
    }

    onStateChange({
      normalization: normalizationMode === 'total' ? 'per_capita' : 'total',
    })
  }

  // Real values are offered only for a year the API's CPI covers (none for 2026 yet), and never against a route's
  // forced setting; the way back to nominal stays open. Sets `inflation_adjusted`, as the sidebar's toggle does.
  const canChangeInflation = forcedSettings?.inflationAdjusted === undefined
  const realValuesYear = cpiBaseYear !== null && selectedYear <= cpiBaseYear ? cpiBaseYear : null
  const leftOutYears = unadjustedTrendYears.join(', ')
  const inflationCta = !canChangeInflation
    ? null
    : appliedInflationAdjusted
      ? {
          Icon: Tag,
          // Says what the switch adds: the year real values leave out.
          label: unadjustedTrendYears.length > 0
            ? t`Arată valori nominale, cu ${leftOutYears}`
            : t`Arată valori nominale`,
        }
      : realValuesYear !== null
        ? { Icon: ShoppingBasket, label: t`Arată valori reale (${realValuesYear})` }
        : null
  const showNominalValues = () => setSettings({ inflationAdjusted: false })
  const handleInflationToggle = () => setSettings({ inflationAdjusted: !appliedInflationAdjusted })

  const handleNormalizationOptionsChange = useCallback(
    (next: NormalizationOptions) => {
      const statePatch: {normalization?: 'total'|'per_capita';showPeriodGrowth?:boolean} = {};
      if(next.show_period_growth !== undefined && next.show_period_growth !== showPeriodGrowth) statePatch.showPeriodGrowth=next.show_period_growth;
      if (
        (
          next.normalization === 'total' ||
          (
            next.normalization === 'per_capita' &&
            canUsePerCapitaNormalization
          )
        ) &&
        next.normalization !== normalizationMode
      ) {
        statePatch.normalization = next.normalization
      }

      if(Object.keys(statePatch).length) onStateChange(statePatch);
      const nextGlobalSettingsPatch: {
        currency?: 'RON' | 'EUR' | 'USD'
        inflationAdjusted?: boolean
      } = {}

      if (
        next.currency !== undefined &&
        next.currency !== displayCurrency
      ) {
        nextGlobalSettingsPatch.currency = next.currency
      }

      if (
        next.inflation_adjusted !== undefined &&
        next.inflation_adjusted !== displayInflationAdjusted
      ) {
        nextGlobalSettingsPatch.inflationAdjusted = next.inflation_adjusted
      }

      if (Object.keys(nextGlobalSettingsPatch).length > 0) {
        setSettings(nextGlobalSettingsPatch)
      }
    },
    [
      canUsePerCapitaNormalization,
      displayCurrency,
      displayInflationAdjusted,
      normalizationMode,
      onStateChange,
      setSettings,
      showPeriodGrowth,
    ],
  )

  const handleViewChange = useCallback(
    (nextView: ChallengeEntityAnalysisView) => {
      if (nextView === activeView) {
        return
      }

      onStateChange({
        activeView: nextView,
      })
    },
    [activeView, onStateChange],
  )

  const handleMapPreviewSelection = (nextMapPreviewKey: ChallengeEntityMapPreviewKey) => {
    if (nextMapPreviewKey === mapPreviewKey) {
      return
    }

    onStateChange({
      mapPreviewKey: nextMapPreviewKey,
    })
  }

  const handleMapPreviewSelectorToggle = useCallback(() => {
    setIsMapPreviewSelectorExpanded((previousState) => !previousState)
  }, [])

  const handleTreemapControlsToggle = useCallback(() => {
    setIsTreemapControlsExpanded((previousState) => !previousState)
  }, [])

  const visibleMapPreviewDefinitions = useMemo(
    () =>
      isMapPreviewSelectorExpanded
        ? CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS
        : [selectedMapPreviewDefinition],
    [isMapPreviewSelectorExpanded, selectedMapPreviewDefinition],
  )
  const connected = useEntityConnectedPresence(entityCui)
  const availableViews = useMemo<readonly ChallengeEntityViewOption[]>(
    () => {
      const views: ChallengeEntityViewOption[] = [
        {
          id: 'main-info',
          label: CHALLENGE_ENTITY_VIEW_LABELS[locale]['main-info'],
        },
        {
          id: 'contracts',
          label: CHALLENGE_ENTITY_VIEW_LABELS[locale].contracts,
        },
      ]

      views.push({
        id: 'commitments',
        label: CHALLENGE_ENTITY_VIEW_LABELS[locale].commitments,
      })

      if (isRedesignOnlyApi ? (onInsSearchChange !== undefined && overviewEntity?.cui === entityCui && overviewEntity.uat != null) : isUatEntity) {
        views.push({
          id: 'ins',
          label: CHALLENGE_ENTITY_VIEW_LABELS[locale].ins,
        })
      }

      // What the institution is connected to, offered only where there is some (owner, 3 Dec); the view a link opened is
      // always listed, so the header names it (its body says when there is nothing to show).
      if (connected.enterprises || activeView === 'public-enterprises') {
        views.push({
          id: 'public-enterprises',
          label: CHALLENGE_ENTITY_VIEW_LABELS[locale]['public-enterprises'],
        })
      }

      if (connected.pnrr || activeView === 'pnrr') {
        views.push({
          id: 'pnrr',
          label: CHALLENGE_ENTITY_VIEW_LABELS[locale].pnrr,
        })
      }

      views.push({
        id: 'profile',
        label: CHALLENGE_ENTITY_VIEW_LABELS[locale].profile,
      })

      return views
    },
    [
      isUatEntity,
      isRedesignOnlyApi,
      onInsSearchChange,
      overviewEntity,
      entityCui,
      locale,
      connected.enterprises,
      connected.pnrr,
      activeView,
    ],
  )

  const handleRetry = () => {
    void entityDetailsQuery.refetch()
  }

  const handleSubordinatesRetry = () => {
    if (!showParentMainCreditorSection) {
      void subordinateRankingQuery.refetch()
    }

    void entityRelationshipsQuery.refetch()
  }

  const handleCategoryEvolutionPrefetch = useCallback(() => {
    void loadChallengeEntityCategoryEvolution()
  }, [])

  const handleReportsSectionPrefetch = useCallback(() => {
    const {
      start: reportDateStart,
      end: reportDateEnd,
    } = getReportDateRange(reportPeriod)

    void loadChallengeEntityReportsSection()
    void queryClient.prefetchQuery(
      reportsConnectionQueryOptions({
        filter: {
          entity_cui: entityCui,
          report_type: selectedReportType,
          report_date_start: reportDateStart || undefined,
          report_date_end: reportDateEnd || undefined,
          main_creditor_cui: inferredMainCreditorCui,
        },
        limit: 24,
        offset: 0,
        enabled: entityCui.length > 0,
      }),
    )
  }, [
    entityCui,
    inferredMainCreditorCui,
    queryClient,
    reportPeriod,
    selectedReportType,
  ])

  if (isInitialLoading) {
    return <ChallengeEntityAnalysisLoadingShell />
  }

  if (entityDetailsQuery.data === null) {
    return (
      <Alert className="rounded-[28px] border-border/60 bg-muted/30">
        <AlertTriangle className="h-5 w-5" />
        <AlertTitle>{t`Entity not found`}</AlertTitle>
        <AlertDescription className="space-y-4">
          <p>
            {t`We could not find an entity for this CUI. Check the identifier or search for another entity.`}
          </p>
        </AlertDescription>
      </Alert>
    )
  }

  if (!overviewEntity || (entityDetailsQuery.isError && !canRetainOverview)) {
    return (
      <Alert className="rounded-[28px] border-status-blocked-fg/30 bg-status-blocked-bg text-status-blocked-fg [&>svg]:text-status-blocked-fg">
        <AlertTriangle className="h-5 w-5" />
        <AlertTitle>{t`We could not load the analysis.`}</AlertTitle>
        <AlertDescription className="space-y-4">
          <p>
            {resolveErrorMessage(
              entityDetailsQuery.error,
            )}
          </p>
          <Button type="button" variant="outline" onClick={handleRetry}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            {t`Try Again`}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  const entity = overviewEntity
  // Prefer the caveat carried by the data when the API reports one (it will
  // describe unavailable transformations); fall back to the
  // client-side capability rule, which is what the API applies today.
  const normalizationCaveats =
    entity.normalizationCaveats !== undefined
      ? entity.normalizationCaveats
      : appliedNormalization.caveats
  const allowPerCapita = canUsePerCapitaNormalization
  const allowAdministrativeExpenseShortcut = isUatEntity
  const pageLocale = resolveChallengePageLocale(languageQuery)
  const resolvedBelowHeader =
    typeof belowHeader === 'function'
      ? belowHeader({
          entity,
          isUatEntity,
          locale: pageLocale,
        })
      : belowHeader

  const pageCopy = MAP_PREVIEW_MISC_COPY[pageLocale]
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
  const reportTypeCtaLabel = getReportTypeCtaLabel(
    languageQuery,
    selectedReportType,
    pageVariant,
    aggregateReportType,
  )
  const normalizationCtaLabel = getNormalizationCtaLabel(
    languageQuery,
    normalizationMode,
  )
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
      inflationAdjusted: Boolean(lineItemsNormalizationOptions.inflation_adjusted) && notAdjustedYear === null,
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
  const hasVisibleSubordinateCards = subordinateCards.length > 0
  const hasVisibleParentMainCreditorCards = parentMainCreditorCards.length > 0
  const summaryTrendLabel =
    overviewPeriod.type === 'QUARTER'
      ? 'QoQ'
      : overviewPeriod.type === 'MONTH'
        ? 'MoM'
        : undefined
  const isSubordinatesSectionLoading =
    showParentMainCreditorSection
      ? (
          !hasVisibleParentMainCreditorCards &&
          entityRelationshipsQuery.isLoading &&
          !entityRelationshipsQuery.data
        )
      : (
          (
            subordinateRankingQuery.isLoading &&
            !subordinateRankingQuery.data
          ) ||
          (
            !hasVisibleSubordinateCards &&
            entityRelationshipsQuery.isLoading &&
            !entityRelationshipsQuery.data
          )
        )
  const isSubordinatesSectionError =
    showParentMainCreditorSection
      ? (
          !hasVisibleParentMainCreditorCards &&
          entityRelationshipsQuery.isError
        )
      : (
          subordinateRankingQuery.isError ||
          (
            !hasVisibleSubordinateCards &&
            entityRelationshipsQuery.isError
          )
        )

  const lineItemsFallback = entityLineItemsQuery.isError ? (
    <Alert className="rounded-[28px] border-status-blocked-fg/30 bg-status-blocked-bg text-status-blocked-fg [&>svg]:text-status-blocked-fg" data-testid="entity-line-items-error">
      <AlertTriangle className="h-5 w-5" />
      <AlertTitle>{t`Error loading data`}</AlertTitle>
      <AlertDescription className="space-y-4">
        <p>{resolveErrorMessage(entityLineItemsQuery.error)}</p>
        <Button type="button" variant="outline" onClick={() => void entityLineItemsQuery.refetch()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          {t`Try Again`}
        </Button>
      </AlertDescription>
    </Alert>
  ) : retainedOverview && entityDetailsQuery.isError ? (
    <div className="min-h-[360px] text-sm text-muted-foreground">
      {t`We could not load the analysis.`}
    </div>
  ) : entityLineItemsQuery.data === undefined || retainedOverview ? (
    <div data-testid="entity-line-items-loading" aria-busy="true">
      <DeferredSectionFallback bodyHeightClassName="h-[360px]" showControls />
    </div>
  ) : null

  const SelectedCommitmentsView = isRedesignOnlyApi ? DeferredNativeCommitmentsView : DeferredCommitmentsView
  const renderActiveView = () => {
    switch (activeView) {
      case 'contracts':
        return (
          <Suspense fallback={<EntityViewContentFallback />}>
            <DeferredContractsView entity={entity} year={selectedYear} onYearChange={handleProcurementYearChange} />
          </Suspense>
        )

      case 'commitments':
        return (
          <Suspense fallback={<EntityViewContentFallback />}>
            <SelectedCommitmentsView
              entity={entity}
              mainCreditorCui={inferredMainCreditorCui}
              currentYear={selectedYear}
              reportPeriod={reportPeriod}
              trendPeriod={trendPeriod}
              reportType={selectedReportType}
              normalizationOptions={queryNormalizationOptions}
              onNormalizationChange={handleNormalizationOptionsChange}
              commitmentsGrouping={commitmentsGrouping}
              commitmentsDetailLevel={commitmentsDetailLevel}
              onCommitmentsGroupingChange={onCommitmentsViewStateChange}
              onYearChange={handleYearChange}
              onSelectPeriod={handleSelectedPeriodChange}
              selectedQuarter={quarter}
              selectedMonth={month}
              onReportTypeToggle={
                canChangeReportType ? handleReportTypeToggle : undefined
              }
              onNormalizationToggle={
                allowPerCapita ? handleNormalizationToggle : undefined
              }
              reportTypeLabel={reportTypeCtaLabel}
              normalizationLabel={normalizationCtaLabel}
              allowPerCapita={allowPerCapita}
              headerSlot={
                <ChallengeCommitmentsExplainer
                  periodMovements={isRedesignOnlyApi && reportPeriod.type !== "YEAR"}
                  locale={locale}
                  reportType={selectedReportType}
                  inflationAdjusted={appliedInflationAdjusted}
                  isPerCapita={normalizationMode === 'per_capita'}
                />
              }
              reportsSlot={<>
                {isRedesignOnlyApi && <details className="rounded-[28px] border border-border/50 bg-card p-6"><summary className="cursor-pointer font-semibold">{locale === 'ro' ? 'Detalii despre perioadele raportate' : 'Reported period details'}</summary><DeferredCommitmentIntervalTable cui={entityCui} year={selectedYear} reportType={selectedReportType} reportPeriod={reportPeriod} selection={commitmentPeriodSelection} onSelectionChange={onCommitmentPeriodSelectionChange} /></details>}
                <DeferredChallengeEntityReportsSection
                  locale={locale}
                  entityCui={entityCui}
                  reportPeriod={reportPeriod}
                  reportType={toCommitmentReportType(selectedReportType) ?? selectedReportType}
                  mainCreditorCui={inferredMainCreditorCui}
                />
              </>}
            />
          </Suspense>
        )

      case 'ins':
        if (isRedesignOnlyApi && onInsSearchChange) {
          return <Suspense fallback={<EntityViewContentFallback />}>
            <DeferredNativeEntityInsView cui={entityCui} metadata={entity}
              metadataReady={entityDetailsQuery.isSuccess && !entityDetailsQuery.isPlaceholderData}
              search={insSearch} onChange={onInsSearchChange} reportPeriod={reportPeriod} />
          </Suspense>
        }
        if (isRedesignOnlyApi) {
          return (
            <EntityViewUnavailable
              feature={CHALLENGE_ENTITY_VIEW_LABELS[locale].ins}
              locale={locale}
            />
          )
        }
        return (
          <Suspense fallback={<EntityViewContentFallback />}>
            <DeferredInsStatsView
              entity={entity}
              reportPeriod={reportPeriod}
            />
          </Suspense>
        )

      case 'public-enterprises':
        return (
          <Suspense fallback={<EntityViewContentFallback />}>
            <DeferredEntityEnterprisesView cui={entityCui} locale={locale} onMainView={() => handleViewChange('main-info')} />
          </Suspense>
        )

      case 'pnrr':
        return (
          <Suspense fallback={<EntityViewContentFallback />}>
            <DeferredEntityPnrrView cui={entityCui} locale={locale} onMainView={() => handleViewChange('main-info')} />
          </Suspense>
        )

      case 'profile':
        return (
          <Suspense fallback={<EntityViewContentFallback />}>
            <DeferredEntityProfileView entity={entity} />
          </Suspense>
        )

      case 'main-info':
      default:
        return (
          <>
            <ChallengeEntityAnalysisExplainer
              locale={locale}
              reportType={selectedReportType}
              inflationAdjusted={appliedInflationAdjusted}
              realBaseYear={cpiBaseYear}
              notAdjustedYear={notAdjustedYear}
              onShowNominal={canChangeInflation ? showNominalValues : undefined}
              copyVariant={isUatEntity ? 'city-hall' : 'entity'}
            />

            <EntityFinancialSummary
              totalIncome={overviewBudget?.totalIncome}
              totalExpenses={overviewBudget?.totalExpenses}
              budgetBalance={overviewBudget?.budgetBalance}
              periodLabel={overviewPeriodLabel}
              normalizationOptions={summaryNormalization}
              realBaseYear={cpiBaseYear}
              trends={summaryTrends}
              trendLabel={summaryTrendLabel}
              // The shown overview's period, not the requested one: a retained overview can be another year (QA SEO-036).
              partial={isPartialYear(String(overviewYear), overviewPeriod.type, undefined, overviewBudget?.latestCompleteYear)}
              density="compact-desktop"
              isRefreshing={Boolean(retainedOverview) && !entityDetailsQuery.isError}
            />
            {canRetainOverview && entityDetailsQuery.isError && (
              <div role="status" className="text-sm text-muted-foreground">
                {displayedOverview
                  ? t`Could not load ${periodLabel}. Showing ${overviewPeriodLabel}.`
                  : t`We could not load the analysis.`}
                <Button type="button" size="sm" variant="link" className="h-auto py-0" onClick={handleRetry}>
                  {t`Try Again`}
                </Button>
              </div>
            )}

            <EntityFinancialTrends
              entityCui={entityCui}
              incomeTrend={overviewBudget?.incomeTrend ?? null}
              expenseTrend={overviewBudget?.expenseTrend ?? null}
              balanceTrend={overviewBudget?.balanceTrend ?? null}
              isLoading={Boolean(retainedOverview && !displayedOverview && !entityDetailsQuery.isError)}
              currentYear={overviewYear}
              entityName={entity.name}
              normalizationOptions={overviewNormalization}
              realBaseYear={cpiBaseYear}
              onYearChange={overviewPeriod.type === periodType ? handleYearChange : undefined}
              onSelectPeriod={handleChartPeriodChange}
              periodType={overviewPeriod.type}
              selectedQuarter={overviewPeriod.type === 'QUARTER' ? overviewAnchor?.slice(5) ?? quarter : quarter}
              selectedMonth={overviewPeriod.type === 'MONTH' ? overviewAnchor?.slice(5) ?? month : month}
              onPrefetchPeriod={canPrefetchPeriod ? handleChartPeriodIntent : undefined}
              onCancelPrefetchPeriod={canPrefetchPeriod ? cancelPeriodPrefetch : undefined}
              showControls={false}
              showChartEditorLink={false}
              latestCompleteYear={overviewBudget?.latestCompleteYear}
            />
            {/* The chart's figures as a table, in the server's HTML (SEO pilot, SEO-013). */}
            <EntityFinancialTrendsTable
              incomeTrend={overviewBudget?.incomeTrend ?? null}
              expenseTrend={overviewBudget?.expenseTrend ?? null}
              balanceTrend={overviewBudget?.balanceTrend ?? null}
              normalizationOptions={overviewNormalization}
              realBaseYear={cpiBaseYear}
              latestCompleteYear={overviewBudget?.latestCompleteYear}
            />
            {unadjustedTrendYears.map((year) => (
              <WarningLine key={year} testId="chart-unadjusted-year-note" text={unadjustedYearMessage(year)} />
            ))}

            <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
              {canChangeReportType ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                  onClick={handleReportTypeToggle}
                >
                  {reportTypeCtaLabel}
                </Button>
              ) : null}
              {allowPerCapita ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                  onClick={handleNormalizationToggle}
                >
                  <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {normalizationCtaLabel}
                </Button>
              ) : null}
              {inflationCta ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                  onClick={handleInflationToggle}
                  data-testid="entity-inflation-toggle"
                >
                  <inflationCta.Icon className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {inflationCta.label}
                </Button>
              ) : null}
            </div>

            {supportsEntityMapPreview ? (
              <div className="space-y-3">
                {isPublicMapPreviewReady ? (
                  <Suspense fallback={<MapPreviewSectionFallback description={locale === 'ro' ? selectedMapPreviewCopy.mapDescription : undefined} />}>
                    <DeferredMapAnalyticsPublicPreviewCard
                      mapKey={selectedMapPreviewDefinition.key}
                      mapDescription={selectedMapPreviewCopy.mapDescription}
                      mapStateDefinition={selectedMapPreviewStateDefinition}
                      reportPeriodOverride={reportPeriod}
                      selectedYearOverride={selectedYear}
                      reportTypeOverride={toReportTypeValue(selectedReportType)}
                      normalizationOverride={normalizationMode}
                      currencyOverride={isRedesignOnlyApi ? appliedCurrency : currency}
                      inflationAdjustedOverride={isRedesignOnlyApi ? appliedInflationAdjusted : inflationAdjusted}
                      mapNameOverride={localizedSelectedMapPreviewName}
                      mapZoomOverride={publicMapViewport.mapZoom}
                      mapCenterOverride={publicMapViewport.mapCenter}
                      mapViewType={entityMapViewType}
                      onMapViewportChange={handlePublicMapViewportChange}
                      onEntityCuiSelect={onEntityCuiChange}
                    />
                  </Suspense>
                ) : (
                  <MapPreviewSectionFallback description={locale === 'ro' ? selectedMapPreviewCopy.mapDescription : undefined} />
                )}

                <div
                  id="challenge-entity-map-preview-switcher"
                  className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}
                >
                  {visibleMapPreviewDefinitions.map((mapPreviewDefinition) => (
                    <Button
                      key={mapPreviewDefinition.key}
                      type="button"
                      variant={
                        mapPreviewDefinition.key === selectedMapPreviewDefinition.key
                          ? 'default'
                          : 'outline'
                      }
                      size="sm"
                      className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                      onClick={() =>
                        handleMapPreviewSelection(mapPreviewDefinition.key)
                      }
                    >
                      {getLocalizedMapPreviewLabel(
                        mapPreviewDefinition.key,
                        languageQuery,
                      )}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="w-full rounded-full sm:w-9"
                    onClick={handleMapPreviewSelectorToggle}
                    aria-controls="challenge-entity-map-preview-switcher"
                    aria-expanded={isMapPreviewSelectorExpanded}
                    aria-label={
                      isMapPreviewSelectorExpanded
                        ? pageCopy.hideMapPreviewOptions
                        : pageCopy.showMapPreviewOptions
                    }
                  >
                    {isMapPreviewSelectorExpanded ? <Minus /> : <Plus />}
                  </Button>
                </div>
              </div>
            ) : null}

            <div
              ref={lineItemsFrameRef}
              style={isLineItemsUnavailable && lineItemsHeightRef.current?.cui === entityCui
                ? { minHeight: lineItemsHeightRef.current.height }
                : undefined}
            >
            {lineItemsFallback ?? (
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
                      <BudgetTreemap
                        data={treemapData}
                        primary={activePrimary}
                        onNodeClick={onNodeClick}
                        onBreadcrumbClick={onBreadcrumbClick}
                        path={breadcrumbs}
                        normalization={displayNormalizationOptions.normalization}
                        currency={displayNormalizationOptions.currency}
                        inflationAdjusted={lineItemsNormalizationOptions.inflation_adjusted}
                        realBaseYear={cpiBaseYear}
                        excludedItemsSummary={excludedItemsSummary}
                        amountFilter={amountFilter}
                        onAnalyticsRequest={handleBudgetItemAnalyticsRequest}
                      />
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
                        onClick={handleTreemapControlsToggle}
                        aria-controls={treemapSecondaryControlsId}
                        aria-expanded={isTreemapControlsExpanded}
                        aria-label={
                          isTreemapControlsExpanded
                            ? pageCopy.hideExtraOptions
                            : pageCopy.showExtraOptions
                        }
                      >
                        {isTreemapControlsExpanded ? <Minus /> : <Plus />}
                      </Button>
                    </div>
                    <Collapsible
                      open={isTreemapControlsExpanded}
                      onOpenChange={setIsTreemapControlsExpanded}
                    >
                      <CollapsibleContent
                        id={treemapSecondaryControlsId}
                        className="space-y-2"
                      >
                        <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
                          {allowPerCapita ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
                              onClick={handleNormalizationToggle}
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
                          ) : allowAdministrativeExpenseShortcut ? (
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
                    onAnalyticsRequest={handleBudgetItemAnalyticsRequest}
                    exportContext={markdownExportContext}
                  />
                </CardContent>
              </Card>
            </div>
            )}
            </div>

            <DeferredSectionGate
                className="min-h-[520px] sm:min-h-[540px]"
                fallback={
                  <DeferredSectionFallback
                    titleWidthClassName="w-52"
                    bodyHeightClassName="h-[360px]"
                    showControls
                  />
                }
                onPrefetch={handleCategoryEvolutionPrefetch}
              >
                <DeferredChallengeEntityCategoryEvolution
                  key={entityCui}
                  locale={locale}
                  entityCui={entityCui}
                  mainCreditorCui={inferredMainCreditorCui}
                  lineItems={entityLineItemsQuery.data?.nodes}
                  reportPeriod={reportPeriod}
                  lineItemsFallback={entityLineItemsQuery.data === undefined || entityLineItemsQuery.isError
                    ? lineItemsFallback
                    : null}
                  hasLineItemsError={entityLineItemsQuery.isError}
                  currentYear={selectedYear}
                  reportType={selectedReportType}
                  periodType={periodType}
                  trendPeriod={trendPeriod}
                  queryNormalizationOptions={isRedesignOnlyApi ? displayNormalizationOptions : queryNormalizationOptions}
                  displayNormalizationOptions={displayNormalizationOptions}
                  onPeriodChange={handleCategoryPeriodChange}
                  onPrefetchPeriod={canPrefetchPeriod ? handlePeriodIntent : undefined}
                  onCancelPrefetchPeriod={canPrefetchPeriod ? cancelPeriodPrefetch : undefined}
                  selectedQuarter={quarter}
                  selectedMonth={month}
                  accountCategory={evolutionAccountCategory}
                  primary={evolutionPrimary}
                  onStateChange={onStateChange}
                />
              </DeferredSectionGate>

            <ChallengeEntitySubordinatesSection
              locale={locale}
              subject={isUatEntity ? 'city-hall' : 'entity'}
              items={
                showParentMainCreditorSection
                  ? parentMainCreditorCards
                  : subordinateCards
              }
              totalResultsCount={
                showParentMainCreditorSection
                  ? parentMainCreditorCards.length
                  : totalSubordinateCount
              }
              isLoading={isSubordinatesSectionLoading}
              isError={isSubordinatesSectionError}
              onRetry={handleSubordinatesRetry}
              // As their query: nominal in a year with no price index yet.
              normalizationOptions={notAdjustedYear === null ? displayNormalizationOptions : { ...displayNormalizationOptions, inflation_adjusted: false }}
              realBaseYear={cpiBaseYear}
              showAllSearch={
                isRedesignOnlyApi || showParentMainCreditorSection
                  ? undefined
                  : showAllSubordinatesSearch
              }
              emptyStateKind={hasLinkedSubordinates ? 'spending' : 'children'}
              variant={
                showParentMainCreditorSection
                  ? 'parent-main-creditors'
                  : 'subordinates'
              }
            />

            {/* Its enterprises and PNRR projects, each its own card after the subordinates; none without data. The gate
                adds no gap of its own (the cards bring theirs) and starts the reads well ahead, so they have settled
                before the reader gets there. */}
            {connected.enterprises || connected.pnrr ? (
              <DeferredSectionGate fallback={null} className="!mt-0" renderMargin="0px 0px 4000px 0px">
                <DeferredEntityConnectedCards cui={entityCui} locale={locale} onOpenView={handleViewChange} />
              </DeferredSectionGate>
            ) : null}

            <DeferredSectionGate
              fallback={
                <DeferredSectionFallback
                  titleWidthClassName="w-44"
                  bodyHeightClassName="h-[220px]"
                />
              }
              onPrefetch={handleReportsSectionPrefetch}
            >
              <DeferredChallengeEntityReportsSection
                locale={locale}
                entityCui={entityCui}
                reportPeriod={reportPeriod}
                reportType={selectedReportType}
                mainCreditorCui={inferredMainCreditorCui}
              />
            </DeferredSectionGate>

            <ChallengeEntityViewNavigator
              views={availableViews}
              activeView={activeView}
              onViewChange={handleViewChange}
              locale={locale}
            />

            <ChallengeEntityFaqSection
              locale={locale}
              inflationAdjusted={appliedInflationAdjusted}
            />
          </>
        )
    }
  }

  return (
    <div className={CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME}>
      <ChallengeEntityAnalysisHeader
        entity={entity}
        reportControlsLabel={periodLabel}
        renderReportControls={() => (
          <ChallengeEntityReportControls
            locale={languageQuery}
            periodType={periodType}
            selectedYear={selectedYear}
            quarter={quarter}
            month={month}
            availableYears={CHALLENGE_AVAILABLE_YEARS}
            reportType={selectedReportType}
            reportTypeOptions={reportTypeOptions}
            reportCopyVariant={
              pageVariant === 'entities' ? 'entity' : 'city-hall'
            }
            showReportTypeControl={canChangeReportType}
            mainCreditorOptions={mainCreditorOptions}
            mainCreditorCui={inferredMainCreditorCui}
            onChange={handleReportControlsChange}
            onPeriodIntent={canPrefetchPeriod ? handlePeriodIntent : undefined}
            onCancelPeriodIntent={canPrefetchPeriod ? cancelPeriodPrefetch : undefined}
          />
        )}
        activeView={activeView}
        availableViews={availableViews}
        onViewChange={handleViewChange}
        showInflationBadge={appliedInflationAdjusted && notAdjustedYear === null}
        languageQuery={languageQuery}
        // The newest report of the kind the view's reports list shows: commitments on that view, execution elsewhere.
        reportType={activeView === 'commitments' ? (toCommitmentReportType(selectedReportType) ?? selectedReportType) : selectedReportType}
        mainCreditorCui={inferredMainCreditorCui}
      />

      {normalizationCaveats !== null ? (
        <Alert
          className="rounded-[28px] border-border/60 bg-muted/30"
          data-testid="normalization-caveats"
        >
          <AlertTriangle className="h-5 w-5" />
          <AlertTitle>{t`Some display settings are not available on this page yet.`}</AlertTitle>
          <AlertDescription className="space-y-1">
            {normalizationCaveats.inflationAdjustedUnavailable ? (
              <p>{t`Inflation-adjusted (real) values are not available yet; the amounts shown are nominal.`}</p>
            ) : null}
            {normalizationCaveats.currencyUnavailable !== null ? (
              <p>{t`USD values are not available yet; the amounts shown are in RON.`}</p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {resolvedBelowHeader}

      {renderActiveView()}

      {isBudgetItemAnalyticsOpen &&
      selectedBudgetItemAnalyticsProps ? (
        <Suspense fallback={null}>
          <DeferredBudgetItemAnalyticsModal
            open={isBudgetItemAnalyticsOpen}
            onOpenChange={handleBudgetItemAnalyticsOpenChange}
            analyticsProps={selectedBudgetItemAnalyticsProps}
          />
        </Suspense>
      ) : null}
    </div>
  )
}
