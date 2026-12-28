import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { renderToReadableStream, renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
  CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS,
} from './challenge-entity-public-maps'
import {
  DEFAULT_PREFETCH_MARGIN,
  DEFAULT_RENDER_MARGIN,
  MAP_START_MARGIN,
} from './challenge-entity-deferred-section-gate'
import type { MapEntitySelection } from '@/features/advanced-map-analytics/types/map-entity-selection'
import type { EntityDetailsData, ExecutionLineItem } from '@/lib/api/entities'
import type { ChallengeEntityAnalysisPageState } from './challenge-entity-analysis-page'
import type { BudgetItemAnalyticsSearchState } from './budget-item-analytics-search-state'

const runtimeApiMode = vi.hoisted(() => ({
  value: 'legacy' as 'legacy' | 'redesign',
}))

vi.mock('@/lib/api/api-mode', () => ({
  isRedesignOnlyApiDeployment: () => runtimeApiMode.value === 'redesign',
}))

const useEntityDetailsMock = vi.fn()
const useCpiBaseYearMock = vi.fn((_params: unknown): number | null => null)
const useEntityRelationshipsMock = vi.fn()
const useEntityExecutionLineItemsMock = vi.fn()
const useReportsConnectionMock = vi.fn()
const entityDetailsQueryOptionsMock = vi.fn()
const entityExecutionLineItemsQueryOptionsMock = vi.fn()
const useTreemapDrilldownMock = vi.fn()
const useTreemapChartLinkMock = vi.fn()
const useChartDataMock = vi.fn()
const convertToTimeSeriesDataMock = vi.fn()
const buildTreemapChartStateMock = vi.fn()
const useQueryMock = vi.fn()
const useQueryClientMock = vi.fn()
const useGlobalSettingsMock = vi.fn()
const settingsSearchMock = vi.fn(() => ({}))
const settingsRouterMock = { navigate: vi.fn() }
const fetchEntityAnalyticsMock = vi.fn()
const reportsConnectionQueryOptionsMock = vi.fn()
const budgetTreemapMock = vi.fn()
const challengeGroupedLineItemsMock = vi.fn()
const budgetItemAnalyticsModalMock = vi.fn()
const getEntityFeatureInfoMock = vi.fn()
const mapAnalyticsPublicPreviewCardMock = vi.fn()
const useGeoJsonDataMock = vi.fn()
const useRecentEntitiesMock = vi.fn()
const setPrimaryMock = vi.fn()
const setPathMock = vi.fn()
const resetTreemapMock = vi.fn()
const prefetchQueryMock = vi.fn()
const deferredSectionInViewState = {
  prefetch: true,
  render: true,
  map: true,
}
let mockGeoJsonData = {
  data: {
    type: 'FeatureCollection',
    features: [],
  },
  isLoading: false,
  error: null as Error | null,
}
let ChallengeEntityAnalysisPage:
  typeof import('./challenge-entity-analysis-page').ChallengeEntityAnalysisPage

function buildHref(to: unknown, params?: Record<string, string>) {
  if (typeof to !== 'string') return '#'

  return Object.entries(params ?? {}).reduce(
    (resolvedPath, [key, value]) =>
      resolvedPath.replace(`$${key}`, encodeURIComponent(value)),
    to,
  )
}

vi.mock('@tanstack/react-router', () => ({
  useSearch: () => settingsSearchMock(),
  useRouter: () => settingsRouterMock,
  // The page's language, for the links that keep it (`useLinkLanguage`): Romanian.
  useMatches: () => false,
  Link: ({ children, to, params, search, ...props }: any) => (
    <a
      href={buildHref(to, params)}
      data-search={search ? JSON.stringify(search) : undefined}
      {...props}
    >
      {children}
    </a>
  ),
}))

vi.mock('@tanstack/react-query', async () => {
  const actual = await vi.importActual('@tanstack/react-query')
  return {
    ...actual,
    useQuery: (...args: unknown[]) => useQueryMock(...args),
    useQueryClient: () => useQueryClientMock(),
  }
})

// The transfers reads (other report, year before) have their own tests; here they stay loading.
vi.mock('../../hooks/use-entity-transfer-figures', () => ({ useEntityTransferFigures: () => ({ kind: 'loading' }) }))

vi.mock('react-intersection-observer', () => ({
  useInView: ({
    rootMargin,
  }: {
    rootMargin?: string
  } = {}) => ({
    ref: vi.fn(),
    inView:
      rootMargin === DEFAULT_PREFETCH_MARGIN
        ? deferredSectionInViewState.prefetch
        : rootMargin === DEFAULT_RENDER_MARGIN
          ? deferredSectionInViewState.render
          : rootMargin === MAP_START_MARGIN
            ? deferredSectionInViewState.map
            : true,
  }),
}))

vi.mock('@/hooks/filters/useFilterLabels', () => ({
  useEntityTypeLabel: () => ({
    map: (value: string) => {
      if (value === 'admin_municipality') return 'Municipiu'
      if (value === 'school') return 'Școală'
      if (value === 'culture_institution') return 'Instituție culturală'
      return 'Instituție'
    },
    add: vi.fn(),
    fetch: vi.fn(),
  }),
}))

vi.mock('@/lib/hooks/useEntityDetails', () => ({
  entityDetailsQueryOptions: (...args: unknown[]) =>
    entityDetailsQueryOptionsMock(...args),
  entityExecutionLineItemsQueryOptions: (...args: unknown[]) =>
    entityExecutionLineItemsQueryOptionsMock(...args),
  useEntityDetails: (...args: unknown[]) => useEntityDetailsMock(...args),
  useCpiBaseYear: (params: unknown) => useCpiBaseYearMock(params),
  useEntityRelationships: (...args: unknown[]) =>
    useEntityRelationshipsMock(...args),
  useEntityExecutionLineItems: (...args: unknown[]) =>
    useEntityExecutionLineItemsMock(...args),
  useReportsConnection: (...args: unknown[]) =>
    useReportsConnectionMock(...args),
  reportsConnectionQueryOptions: (...args: unknown[]) =>
    reportsConnectionQueryOptionsMock(...args),
}))

vi.mock('@/lib/hooks/useGlobalSettings', () => ({
  useGlobalSettings: (...args: unknown[]) => useGlobalSettingsMock(...args),
}))

vi.mock('@/lib/api/entity-analytics', () => ({
  fetchEntityAnalytics: (...args: unknown[]) => fetchEntityAnalyticsMock(...args),
}))

vi.mock('@/lib/api/entity-ranking-redesign', () => ({
  fetchRedesignEntitySubordinateRanking: (...args: unknown[]) =>
    fetchEntityAnalyticsMock(...args),
}))

vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: (...args: unknown[]) => useGeoJsonDataMock(...args),
}))

vi.mock('@/hooks/useRecentEntities', () => ({
  useRecentEntities: (...args: unknown[]) => useRecentEntitiesMock(...args),
}))

vi.mock('@/components/entities/utils', () => ({
  getEntityFeatureInfo: (...args: unknown[]) => getEntityFeatureInfoMock(...args),
  getYearLabel: (
    year: number,
    month?: string,
    quarter?: string,
  ) => {
    if (month) {
      return `${year}-${month}`
    }

    if (quarter) {
      return `${year}-${quarter}`
    }

    return `${year}`
  },
}))

vi.mock('@/components/budget-explorer/useTreemapDrilldown', () => ({
  useTreemapDrilldown: (...args: unknown[]) => useTreemapDrilldownMock(...args),
}))

vi.mock('@/components/budget-explorer/useTreemapChartLink', () => ({
  useTreemapChartLink: (...args: unknown[]) => useTreemapChartLinkMock(...args),
}))

vi.mock('@/components/charts/hooks/useChartData', () => ({
  useChartData: (...args: unknown[]) => useChartDataMock(...args),
  convertToTimeSeriesData: (...args: unknown[]) =>
    convertToTimeSeriesDataMock(...args),
}))

vi.mock('@/lib/chart-links', () => ({
  buildTreemapChartState: (...args: unknown[]) =>
    buildTreemapChartStateMock(...args),
}))

vi.mock(
  '@/components/charts/components/chart-renderer/components/ChartRenderer',
  () => ({
    ChartRenderer: (props: any) => (
      <div data-testid="category-evolution">
        year:{String(props.xAxisMarker)}
        <button type="button" onClick={() => props.onXAxisClick?.(2023)}>
          Select 2023
        </button>
        <button type="button" onClick={() => props.onXAxisClick?.('2025-Q2')}>
          Select Q2 2025
        </button>
        <button type="button" onClick={() => props.onXAxisClick?.('2025-03')}>
          Select 2025-03
        </button>
      </div>
    ),
  }),
)

vi.mock('@/components/entities/EntityFinancialSummary', () => ({
  EntityFinancialSummary: (props: any) => (
    <div data-testid="financial-summary" data-partial={String(Boolean(props.partial))} data-real-base-year={String(props.realBaseYear)} aria-busy={props.isRefreshing || undefined}>
      {props.periodLabel}:{props.trendLabel ?? 'YoY'}:{props.totalIncome}:{props.totalExpenses}:{props.budgetBalance}:{props.normalizationOptions?.currency ?? 'no-currency'}:{String(props.normalizationOptions?.inflation_adjusted ?? 'no-inflation')}
    </div>
  ),
}))

vi.mock('@/components/entities/EntityFinancialTrends', () => ({
  EntityFinancialTrends: (props: any) => (
    <div data-testid="financial-trends">
      {props.entityCui}:{String(props.showControls)}:{String(props.showChartEditorLink)}:{props.currentYear}:{props.periodType ?? 'YEAR'}:{props.selectedQuarter ?? 'none'}:{props.selectedMonth ?? 'none'}
      <button type="button" onClick={() => props.onYearChange?.(2024)}>
        Select 2024
      </button>
      <button type="button" onClick={() => props.onSelectPeriod?.('Q2')}>
        Select quarter Q2
      </button>
      <button type="button" onClick={() => props.onSelectPeriod?.('03')}>
        Select month 03
      </button>
      <button
        type="button"
        onMouseEnter={() => props.onPrefetchPeriod?.('2024')}
        onMouseLeave={props.onCancelPrefetchPeriod}
      >
        Hover 2024
      </button>
    </div>
  ),
}))

vi.mock('@/components/budget-explorer/BudgetTreemap', () => ({
  BudgetTreemap: (props: any) => {
    budgetTreemapMock(props)
    return <div data-testid="budget-treemap">{props.primary}</div>
  },
}))

vi.mock('./challenge-entity-grouped-line-items', () => ({
  ChallengeEntityGroupedLineItems: (props: any) => {
    challengeGroupedLineItemsMock(props)
    return (
      <div data-testid="challenge-grouped-line-items">
        {`Grouped:${props.accountTitle}:${props.accountCategory}:${props.groupBy}:${props.depth}:${props.lineItems.length}`}
      </div>
    )
  },
}))

vi.mock('./budget-item-analytics-modal', () => ({
  BudgetItemAnalyticsModal: (props: any) => {
    budgetItemAnalyticsModalMock(props)

    if (!props.open || !props.analyticsProps) {
      return null
    }

    return (
      <div data-testid="budget-item-analytics-modal">
        {props.analyticsProps.context.subjectLabel}
      </div>
    )
  },
}))

vi.mock(
  '@/features/advanced-map-analytics/components/map-analytics-public-preview-card',
  () => ({
    MapAnalyticsPublicPreviewCard: (props: Record<string, unknown>) => {
      mapAnalyticsPublicPreviewCardMock(props)
      const onMapViewportChange = props.onMapViewportChange as
        | ((viewport: { mapZoom: number; mapCenter: [number, number] }) => void)
        | undefined
      const onEntityCuiSelect = props.onEntityCuiSelect as
        | ((selection: MapEntitySelection) => void)
        | undefined
      return (
        <div data-testid="public-map-preview">
          {String(props.mapKey)}:{String(props.selectedYearOverride)}:
          {String(props.reportTypeOverride)}:{String(props.normalizationOverride)}:{String(props.currencyOverride)}:{String(props.inflationAdjustedOverride)}:
          {String(props.mapZoomOverride)}:{(props.mapCenterOverride as number[] | undefined)?.join('|') ?? ''}:
          {String(props.mapNameOverride)}
          <button
            type="button"
            onClick={() =>
              onMapViewportChange?.({
                mapZoom: 9.6,
                mapCenter: [47.1, 26.2],
              })
            }
          >
            Pan preview map
          </button>
          <button
            type="button"
            onClick={() =>
              onEntityCuiSelect?.({
                entityCui: '87654321',
                entityName: 'Cluj-Napoca',
                countyName: 'Cluj',
              })
            }
          >
            Select entity from preview map
          </button>
        </div>
      )
    },
  }),
)

vi.mock('@/components/entities/views/ContractsView', () => ({
  ContractsView: (props: any) => (
    <div data-testid="contracts-view" data-year={props.year}>
      {props.entity?.cui}
      <button type="button" onClick={() => props.onYearChange(2022)}>Procurement year 2022</button>
      <button type="button" onClick={() => props.onYearChange(2015)}>Procurement year 2015</button>
    </div>
  ),
}))

vi.mock('@/components/commitments/IntervalTable', () => ({
  CommitmentIntervalTable: (props: { cui:string;year:number;reportType:string }) => <div data-testid="native-commitment-periods">{props.cui}:{props.year}:{props.reportType}</div>,
}))

vi.mock('@/components/entities/views/native-commitments-view', () => ({
 NativeCommitmentsView: (props: {entity?:{cui?:string};currentYear:number;reportType:string;reportTypeLabel?:string;onReportTypeToggle?:()=>void;headerSlot?:React.ReactNode}) => <div data-testid="native-commitments-dashboard" data-switch={props.onReportTypeToggle ? 'offered' : 'none'}>{props.entity?.cui}:{props.currentYear}:{props.reportType}<button type="button" onClick={props.onReportTypeToggle}>{props.reportTypeLabel}</button>{props.headerSlot}</div>,
}))
vi.mock('@/components/entities/views/Commitments', () => ({
  CommitmentsView: (props: any) => (
    <div data-testid="commitments-view">
      {props.entity?.cui}:{props.currentYear}:{props.reportPeriod?.type}:
      {props.commitmentsGrouping ?? 'none'}:{props.commitmentsDetailLevel ?? 'none'}:
      {props.normalizationOptions?.normalization}:{props.normalizationOptions?.currency}:
      {String(props.normalizationOptions?.inflation_adjusted)}
      <button
        type="button"
        onClick={() => props.onCommitmentsGroupingChange?.('ec', 'detailed')}
      >
        Set commitments grouping
      </button>
    </div>
  ),
}))

vi.mock('@/features/statistics/components/entity/native-entity-ins-view', () => ({
  NativeEntityInsView: ({ cui, metadataReady }: { cui: string; metadataReady: boolean }) => <div data-testid="native-ins-view">{cui}:{String(metadataReady)}</div>,
}))
vi.mock('@/components/entities/views/ins-stats-view', () => ({
  InsStatsView: (props: any) => (
    <div data-testid="ins-view">
      {!props.entity?.is_uat && props.entity?.entity_type !== 'admin_county_council'
        ? 'unsupported'
        : 'supported'}
      :{props.entity?.cui}:{props.reportPeriod?.type}
    </div>
  ),
}))

const connectedPresence = vi.hoisted(() => ({ current: { enterprises: false, pnrr: false, audits: false } }))
vi.mock('./connected/entity-audit-reports-view', () => ({
  EntityAuditReportsView: () => <div data-testid="entity-audit-reports-view" />,
}))
vi.mock('./connected/entity-pnrr-view', () => ({
  EntityPnrrView: () => <div data-testid="entity-pnrr-view" />,
}))
vi.mock('./connected/entity-enterprises-view', () => ({
  EntityEnterprisesView: () => <div data-testid="entity-enterprises-view" />,
}))
vi.mock('./connected/entity-connected-cards', () => ({
  EntityConnectedCards: ({ year }: { readonly year: number }) => <div data-testid="entity-connected-cards" data-year={year} />,
}))
vi.mock('./connected/use-entity-connected-presence', () => ({
  useEntityConnectedPresence: () => connectedPresence.current,
}))

vi.mock('./challenge-entity-analysis-header', () => ({
  ChallengeEntityAnalysisHeader: (props: any) => (
    <div data-testid="analysis-header" data-report-type={props.reportType ?? ''} data-main-creditor={props.mainCreditorCui ?? ''}>
      <div>{props.entity?.name}</div>
      <div>{props.reportControlsLabel}</div>
      <div>{props.activeView}</div>
      {props.renderReportControls?.()}
      {props.availableViews?.map((view: any) => (
        <button
          key={view.id}
          type="button"
          onClick={() => props.onViewChange?.(view.id)}
        >
          {view.label}
        </button>
      ))}
      {props.showInflationBadge ? (
        <div>
          {props.languageQuery === 'en'
            ? 'Inflation-adjusted values'
            : 'Valori ajustate cu inflația'}
        </div>
      ) : null}
    </div>
  ),
}))

vi.mock('./challenge-entity-faq-section', () => ({
  ChallengeEntityFaqSection: (props: any) => (
    <div data-testid="analysis-faq">
      {props.locale === 'en'
        ? 'Frequently asked questions'
        : 'Întrebări frecvente'}
      :{String(props.inflationAdjusted)}
    </div>
  ),
}))

const entityDetails: EntityDetailsData = {
  cui: '12345678',
  name: 'Primăria Sibiu',
  default_report_type: 'PRINCIPAL_AGGREGATED',
  entity_report_type: 'PRINCIPAL_AGGREGATED',
  entity_type: 'admin_municipality',
  is_uat: true,
  uat: {
    county_name: 'Județul Sibiu',
    county_code: 'SB',
    siruta_code: 143469,
    population: 134309,
  },
  cpiBaseYear: 2025,
  totalIncome: 150000000,
  totalExpenses: 145000000,
  budgetBalance: 5000000,
  incomeTrend: {
    seriesId: 'income',
    xAxis: { name: 'Year', type: 'STRING', unit: '' },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: [
      { x: '2024', y: 140000000 },
      { x: '2025', y: 150000000 },
    ],
  },
  expenseTrend: {
    seriesId: 'expense',
    xAxis: { name: 'Year', type: 'STRING', unit: '' },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: [
      { x: '2024', y: 130000000 },
      { x: '2025', y: 145000000 },
    ],
  },
  balanceTrend: {
    seriesId: 'balance',
    xAxis: { name: 'Year', type: 'STRING', unit: '' },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: [
      { x: '2024', y: 10000000 },
      { x: '2025', y: 5000000 },
    ],
  },
}

const detailedEntityDetails: EntityDetailsData = {
  ...entityDetails,
  totalIncome: 90000000,
  totalExpenses: 87000000,
  budgetBalance: 3000000,
  incomeTrend: {
    ...entityDetails.incomeTrend!,
    data: [
      { x: '2024', y: 82000000 },
      { x: '2025', y: 90000000 },
    ],
  },
  expenseTrend: {
    ...entityDetails.expenseTrend!,
    data: [
      { x: '2024', y: 79000000 },
      { x: '2025', y: 87000000 },
    ],
  },
  balanceTrend: {
    ...entityDetails.balanceTrend!,
    data: [
      { x: '2024', y: 3000000 },
      { x: '2025', y: 3000000 },
    ],
  },
}

const lineItems: ExecutionLineItem[] = [
  {
    line_item_id: 'expense-line',
    account_category: 'ch',
    expense_type: 'functionare',
    funding_source_id: 1,
    anomaly: 'YTD_ANOMALY',
    functionalClassification: {
      functional_code: '65.02',
      functional_name: 'Învățământ',
    },
    economicClassification: {
      economic_code: '20.01',
      economic_name: 'Bunuri și servicii',
    },
    ytd_amount: 1000000,
    quarterly_amount: 1000000,
    monthly_amount: 1000000,
    amount: 1000000,
  },
  {
    line_item_id: 'revenue-line',
    account_category: 'vn',
    funding_source_id: 1,
    anomaly: 'MISSING_LINE_ITEM',
    functionalClassification: {
      functional_code: '00.01',
      functional_name: 'Venituri',
    },
    economicClassification: {
      economic_code: '04.02',
      economic_name: 'Impozite',
    },
    ytd_amount: 2000000,
    quarterly_amount: 2000000,
    monthly_amount: 2000000,
    amount: 2000000,
  },
]

const detailedLineItems: ExecutionLineItem[] = [
  {
    line_item_id: 'detailed-expense-line',
    account_category: 'ch',
    expense_type: 'functionare',
    funding_source_id: 1,
    anomaly: 'YTD_ANOMALY',
    functionalClassification: {
      functional_code: '51.02',
      functional_name: 'Autorități executive',
    },
    economicClassification: {
      economic_code: '10.01',
      economic_name: 'Cheltuieli de personal',
    },
    ytd_amount: 650000,
    quarterly_amount: 650000,
    monthly_amount: 650000,
    amount: 650000,
  },
  {
    line_item_id: 'detailed-revenue-line',
    account_category: 'vn',
    funding_source_id: 1,
    anomaly: 'MISSING_LINE_ITEM',
    functionalClassification: {
      functional_code: '00.01',
      functional_name: 'Venituri',
    },
    economicClassification: {
      economic_code: '03.02',
      economic_name: 'Cote și sume defalcate',
    },
    ytd_amount: 1200000,
    quarterly_amount: 1200000,
    monthly_amount: 1200000,
    amount: 1200000,
  },
]

function buildExpenseTypeLineItems(): ExecutionLineItem[] {
  return [
    {
      line_item_id: 'expense-operations',
      account_category: 'ch',
      expense_type: 'functionare',
      funding_source_id: 1,
      functionalClassification: {
        functional_code: '51.02',
        functional_name: 'Autoritati executive',
      },
      economicClassification: {
        economic_code: '10.01',
        economic_name: 'Cheltuieli de personal',
      },
      ytd_amount: 650000,
      quarterly_amount: 650000,
      monthly_amount: 650000,
      amount: 650000,
    },
    {
      line_item_id: 'expense-development',
      account_category: 'ch',
      expense_type: 'dezvoltare',
      funding_source_id: 1,
      functionalClassification: {
        functional_code: '70.50',
        functional_name: 'Infrastructura',
      },
      economicClassification: {
        economic_code: '71.01',
        economic_name: 'Active fixe',
      },
      ytd_amount: 450000,
      quarterly_amount: 450000,
      monthly_amount: 450000,
      amount: 450000,
    },
    lineItems[1]!,
  ]
}

const subordinateRankingNodes: {entity_cui:string;entity_name:string;entity_type:string;amount:number;total_amount:number;per_capita_amount:number|null}[] = [
  {
    entity_cui: '99887766',
    entity_name: 'Liceul Teoretic Avram Iancu',
    entity_type: 'school',
    amount: 2500000,
    total_amount: 2500000,
    per_capita_amount: 0,
  },
  {
    entity_cui: '11223344',
    entity_name: 'Teatrul Municipal',
    entity_type: 'culture_institution',
    amount: 1800000,
    total_amount: 1800000,
    per_capita_amount: 0,
  },
]

const reportsConnection = {
  nodes: [
    {
      report_id: 'report-1',
      reporting_year: 2025,
      report_type: 'PRINCIPAL_AGGREGATED',
      report_date: '1761868800000',
      download_links: ['https://example.com/report-1.pdf'],
      main_creditor: {
        cui: '12345678',
        name: 'Primăria Sibiu',
      },
      budgetSector: {
        sector_id: '2',
        sector_description: 'Buget local',
      },
    },
    {
      report_id: 'report-2',
      reporting_year: 2025,
      report_type: 'PRINCIPAL_AGGREGATED',
      report_date: '1759190400000',
      download_links: ['https://example.com/report-2.pdf'],
      main_creditor: {
        cui: '12345678',
        name: 'Primăria Sibiu',
      },
      budgetSector: {
        sector_id: '2',
        sector_description: 'Buget local',
      },
    },
  ],
  pageInfo: {
    totalCount: 2,
    hasNextPage: false,
    hasPreviousPage: false,
  },
}

function createSubordinateRankingConnection(
  nodes: typeof subordinateRankingNodes = subordinateRankingNodes,
  totalCount: number = nodes.length,
) {
  return {
    nodes,
    pageInfo: {
      totalCount,
      hasNextPage: totalCount > nodes.length,
      hasPreviousPage: false,
    },
  }
}

const DEFAULT_PAGE_STATE: ChallengeEntityAnalysisPageState = {
  periodType: 'YEAR',
  selectedYear: 2025,
  quarter: 'Q1',
  month: '01',
  reportType: 'PRINCIPAL_AGGREGATED',
  normalization: 'total',
  activeView: 'main-info',
  treemapAccountCategory: 'ch',
  treemapPrimary: 'fn',
  treemapDepth: 'chapter',
  treemapPath: [],
  evolutionAccountCategory: 'ch',
  evolutionPrimary: 'fn',
  mapPreviewKey: DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
}

/** The short identity read of the views that load no budget details. */
function mockEntityIdentity(identity: Record<string, unknown>) {
  runtimeApiMode.value = 'redesign'
  const ordinaryQuery = useQueryMock.getMockImplementation()
  useQueryMock.mockImplementation((options: any) => options.queryKey?.[0] === 'entityIdentity' ? {
    data: options.select({ cui: '12345678', name: 'Entity', is_uat: false, uat: null, ...identity }),
    isLoading: false, isFetching: false, isError: false, isSuccess: true, isPlaceholderData: false, error: null, refetch: vi.fn(),
  } : ordinaryQuery?.(options))
}

function renderAnalysisPage(
  props: {
    readonly onStateChange?: (patch: Partial<ChallengeEntityAnalysisPageState>) => void
    readonly insSearch?: import('@/lib/ins/entity-source-search').EntityInsSelectionInput
    readonly onInsSearchChange?: (patch: import('@/lib/ins/entity-source-search').EntityInsSelectionInput) => void
    readonly entityCui?: string
    readonly languageQuery?: 'ro' | 'en'
    readonly pageVariant?: 'primarie' | 'entities'
    readonly hasExplicitReportType?: boolean
    readonly state?: Partial<ChallengeEntityAnalysisPageState>
    readonly commitmentsGrouping?: 'fn' | 'ec'
    readonly commitmentsDetailLevel?: 'chapter' | 'detailed'
    readonly analyticsTarget?: BudgetItemAnalyticsSearchState
    readonly onEntityCuiChange?: (selection: MapEntitySelection) => void
    readonly ssrLoaderPayload?: {
      readonly entitySeoSnapshot?: {
        readonly defaultReportType?: string | null
        readonly ownReportType?: string
        readonly entityType?: string | null
      }
      readonly ssrEntityDetailsParams?: Record<string, unknown>
      readonly ssrEntityExecutionLineItemsParams?: Record<string, unknown>
    }
  } = {},
) {
  function TestHarness() {
    const [state, setState] = useState<ChallengeEntityAnalysisPageState>({
      ...DEFAULT_PAGE_STATE,
      ...props.state,
    })
    const [commitmentsState, setCommitmentsState] = useState({
      grouping: props.commitmentsGrouping,
      detailLevel: props.commitmentsDetailLevel,
    })
    const [analyticsTarget, setAnalyticsTarget] = useState(
      props.analyticsTarget,
    )

    return (
      <ChallengeEntityAnalysisPage
        entityCui={props.entityCui ?? '12345678'}
        languageQuery={props.languageQuery}
        pageVariant={props.pageVariant}
        hasExplicitReportType={props.hasExplicitReportType}
        state={state}
        commitmentsGrouping={commitmentsState.grouping}
        commitmentsDetailLevel={commitmentsState.detailLevel}
        analyticsTarget={analyticsTarget}
        ssrLoaderPayload={props.ssrLoaderPayload as never}
        insSearch={props.insSearch}
        onInsSearchChange={props.onInsSearchChange}
        onStateChange={(patch) => {
          props.onStateChange?.(patch)
          setState((previousState) => ({ ...previousState, ...patch }))
        }}
        onCommitmentsViewStateChange={(grouping, detailLevel) =>
          setCommitmentsState({
            grouping,
            detailLevel,
          })
        }
        onAnalyticsTargetChange={(target) =>
          setAnalyticsTarget(target ?? undefined)
        }
        onEntityCuiChange={props.onEntityCuiChange}
      />
    )
  }

  return render(<TestHarness />)
}

function setDeferredSectionInViewState(nextState: {
  readonly prefetch?: boolean
  readonly render?: boolean
}) {
  if (nextState.prefetch !== undefined) {
    deferredSectionInViewState.prefetch = nextState.prefetch
  }

  if (nextState.render !== undefined) {
    deferredSectionInViewState.render = nextState.render
  }
}

describe('ChallengeEntityAnalysisPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    useCpiBaseYearMock.mockImplementation(() => null)
    runtimeApiMode.value = 'legacy'
    deferredSectionInViewState.prefetch = true
    deferredSectionInViewState.render = true
    deferredSectionInViewState.map = true
    ;({ ChallengeEntityAnalysisPage } = await import(
      './challenge-entity-analysis-page'
    ))

    useEntityDetailsMock.mockImplementation(
      ({ reportType }: { reportType?: string }) => ({
        data:
          reportType === 'DETAILED' ? detailedEntityDetails : entityDetails,
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }),
    )
    useRecentEntitiesMock.mockReturnValue({
      recentEntities: [],
      addRecentEntity: vi.fn(),
    })
    useEntityExecutionLineItemsMock.mockImplementation(
      ({ reportType }: { reportType?: string }) => ({
        data: {
          nodes: reportType === 'DETAILED' ? detailedLineItems : lineItems,
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }),
    )
    entityDetailsQueryOptionsMock.mockImplementation((params: any) => ({
      queryKey: [
        'entityDetails',
        JSON.stringify({
          cui: params.cui,
          normalization: params.normalization,
          currency: params.currency,
          inflation_adjusted: params.inflation_adjusted,
          show_period_growth: params.show_period_growth,
          reportPeriod: params.reportPeriod,
          reportType: params.reportType,
          trendPeriod: params.trendPeriod ?? params.reportPeriod,
          mainCreditorCui: params.mainCreditorCui,
        }),
      ],
    }))
    entityExecutionLineItemsQueryOptionsMock.mockImplementation((params: any) => ({
      queryKey: [
        'entityLineItems',
        params.cui,
        params.normalization,
        params.currency,
        params.inflation_adjusted,
        params.reportPeriod,
        params.reportType,
        params.mainCreditorCui,
      ],
    }))
    useEntityRelationshipsMock.mockReturnValue({
      data: {
        children: [],
        parents: [],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })
    useTreemapDrilldownMock.mockReturnValue({
      primary: 'fn',
      activePrimary: 'fn',
      treemapData: [{ name: 'Învățământ', value: 1000000 }],
      breadcrumbs: [],
      excludedItemsSummary: null,
      onNodeClick: vi.fn(),
      onBreadcrumbClick: vi.fn(),
      setPath: setPathMock,
      reset: resetTreemapMock,
      setPrimary: setPrimaryMock,
    })
    useTreemapChartLinkMock.mockReturnValue({
      seriesConfigs: [
        {
          id: 'series-1',
          type: 'line',
        },
      ],
    })
    buildTreemapChartStateMock.mockReturnValue({
      chart: {
        id: 'challenge-chart',
        title: '',
        config: {
          chartType: 'line',
        },
        series: [],
        annotations: [],
      },
      view: 'overview',
    })
    useChartDataMock.mockReturnValue({
      dataSeriesMap: new Map([
        [
          'series-1',
          {
            seriesId: 'series-1',
            data: [],
          },
        ],
      ]),
      isLoadingData: false,
      dataError: null,
    })
    convertToTimeSeriesDataMock.mockReturnValue({
      data: [],
      unitMap: new Map(),
    })
    useReportsConnectionMock.mockReturnValue({
      data: reportsConnection,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })
    reportsConnectionQueryOptionsMock.mockImplementation((params: unknown) => ({
      queryKey: ['reportsConnection', params],
    }))
    fetchEntityAnalyticsMock.mockResolvedValue(
      createSubordinateRankingConnection(),
    )
    useQueryMock.mockImplementation((options: any) => {
      if (options?.enabled !== false) {
        void options?.queryFn?.()
      }

      return {
        data: createSubordinateRankingConnection(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }
    })
    useGlobalSettingsMock.mockReturnValue({
      currency: 'RON',
      inflationAdjusted: false,
      displayCurrency: 'RON',
      displayInflationAdjusted: false,
      confirmSettingsApplied: vi.fn(),
      setSettings: vi.fn(),
    })
    useQueryClientMock.mockReturnValue({
      prefetchQuery: prefetchQueryMock,
      isFetching: () => 0,
      getQueryData: vi.fn(),
    })
    budgetTreemapMock.mockReset()
    challengeGroupedLineItemsMock.mockReset()
    budgetItemAnalyticsModalMock.mockReset()
    mapAnalyticsPublicPreviewCardMock.mockReset()
    useGeoJsonDataMock.mockReset()
    prefetchQueryMock.mockReset()
    fetchEntityAnalyticsMock.mockClear()
    getEntityFeatureInfoMock.mockReset()
    setPrimaryMock.mockReset()
    setPathMock.mockReset()
    resetTreemapMock.mockReset()
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    }
    useGeoJsonDataMock.mockImplementation(() => mockGeoJsonData)
    getEntityFeatureInfoMock.mockReturnValue({
      center: [46.77, 23.59],
      zoom: 8.1,
      featureId: '12345678',
    })
  })

  it('records loaded entities as recent entries on the entities page', () => {
    renderAnalysisPage({ pageVariant: 'entities' })

    expect(useRecentEntitiesMock).toHaveBeenCalledWith(entityDetails)
  })

  it('does not record recent entries from the primarie page variant', () => {
    renderAnalysisPage({ pageVariant: 'primarie' })

    expect(useRecentEntitiesMock).not.toHaveBeenCalledWith(entityDetails)
    expect(useRecentEntitiesMock).toHaveBeenCalledWith(null)
  })

  it('renders the analysis sections for the selected entity', async () => {
    renderAnalysisPage({
      entityCui: '12345678',
      languageQuery: 'ro',
    })
    await screen.findByTestId('budget-treemap')

    expect(screen.getByText('Primăria Sibiu')).toBeInTheDocument()
    expect(screen.getByTestId('analysis-header')).toHaveTextContent('2025')
    // A main creditor's info card opens with the report line; the long paragraph is behind „Citește mai mult".
    expect(screen.getByTestId('explainer-report-line')).toHaveTextContent(
      'Totalurile includ primăria și instituțiile pe care le finanțează.',
    )
    expect(screen.getByRole('button', { name: 'Arată doar primăria' })).toBeInTheDocument()
    expect(screen.getByTestId('explainer-transfers-line')).toBeInTheDocument()
    expect(screen.getByTestId('financial-summary')).toBeInTheDocument()
    expect(screen.getByTestId('financial-trends')).toHaveTextContent(
      '12345678:false:false:2025:YEAR:Q1:01',
    )
    await waitFor(() => {
      expect(screen.getByText('Rapoarte financiare')).toBeInTheDocument()
      expect(screen.getAllByText(/octombrie 2025/i).length).toBeGreaterThan(0)
      expect(screen.getByTestId('public-map-preview')).toHaveTextContent(
        'expenses:2025:Executie bugetara agregata la nivel de ordonator principal:total:RON:false:8.1:46.77|23.59:Cheltuieli UAT (2025)',
      )
    })
    expect(
      screen.getByRole('button', {
        name: CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS[0].label,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată opțiunile hărții' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'Taxe și impozite locale',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(
        /^Cum s-au cheltuit banii$/,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată pe ce s-au cheltuit banii' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'Arată cheltuieli administrative primărie',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată venituri' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Spending Calculation' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată Doar Cheltuieli Primăriei' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Arată per capita' }),
    ).toHaveLength(1)
    expect(screen.getByTestId('budget-treemap')).toHaveTextContent('fn')
    expect(screen.getByTestId('challenge-grouped-line-items')).toHaveTextContent(
      'Grouped:Cheltuieli:ch:fn:chapter:1',
    )
    expect(
      screen.getByTestId('budget-treemap').compareDocumentPosition(
        screen.getByTestId('challenge-grouped-line-items'),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByTestId('category-evolution')).toHaveTextContent('year:2025')
    })
    expect(screen.getByText('Instituții subordonate')).toBeInTheDocument()
    expect(screen.getByText('Liceul Teoretic Avram Iancu')).toBeInTheDocument()
    expect(screen.getByTestId('analysis-faq')).toHaveTextContent(
      'Întrebări frecvente:false',
    )
    expect(
      screen.queryByText('Învățământ / Bunuri și servicii'),
    ).not.toBeInTheDocument()
  })

  it('shows an entity-specific not found state when details resolve to null', () => {
    useEntityDetailsMock.mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      entityCui: 'does-not-exist',
    })

    expect(screen.getByText('Entity not found')).toBeInTheDocument()
    expect(
      screen.getByText(
        'We could not find an entity for this CUI. Check the identifier or search for another entity.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('We could not load the analysis.')).not.toBeInTheDocument()
  })

  it('renders the contracts view when it is the active campaign view', async () => {
    renderAnalysisPage({
      state: {
        activeView: 'contracts',
      },
    })

    expect(screen.getByTestId('analysis-header')).toHaveTextContent('contracts')
    expect(await screen.findByTestId('contracts-view')).toHaveTextContent(
      '12345678',
    )
    expect(
      screen.queryByTestId('financial-summary'),
    ).not.toBeInTheDocument()
  })

  it('gives the contracts view the page year and takes a year picked there as the page year', async () => {
    const onStateChange = vi.fn()
    renderAnalysisPage({
      onStateChange,
      state: {
        activeView: 'contracts',
        periodType: 'QUARTER',
        selectedYear: 2024,
        quarter: 'Q2',
      },
    })

    // A quarter picked on the budget views: the view shows that quarter's year.
    const contracts = await screen.findByTestId('contracts-view')
    expect(contracts).toHaveAttribute('data-year', '2024')
    fireEvent.click(within(contracts).getByRole('button', { name: 'Procurement year 2022' }))
    expect(onStateChange).toHaveBeenLastCalledWith({ periodType: 'YEAR', selectedYear: 2022 })
    await waitFor(() => expect(screen.getByTestId('contracts-view')).toHaveAttribute('data-year', '2022'))
    // A year the page cannot show is not taken.
    onStateChange.mockClear()
    fireEvent.click(within(screen.getByTestId('contracts-view')).getByRole('button', { name: 'Procurement year 2015' }))
    expect(onStateChange).not.toHaveBeenCalled()
  })

  it('reads no budget line items on the contracts view, and reads them on the budget view', async () => {
    renderAnalysisPage({ state: { activeView: 'contracts' } })
    await screen.findByTestId('contracts-view')
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }), expect.anything())
    cleanup()
    useEntityExecutionLineItemsMock.mockClear()

    renderAnalysisPage({ state: { activeView: 'main-info' } })
    await waitFor(() => expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }), expect.anything()))
    cleanup()
    useEntityExecutionLineItemsMock.mockClear()

    // Another view that is not the budget's keeps its reads as they were.
    renderAnalysisPage({ state: { activeView: 'profile' } })
    await waitFor(() => expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }), expect.anything()))
  })

  it('renders the commitments view with URL-backed grouping state', async () => {
    renderAnalysisPage({
      state: {
        activeView: 'commitments',
      },
      commitmentsGrouping: 'fn',
      commitmentsDetailLevel: 'chapter',
    })

    expect(await screen.findByTestId('commitments-view')).toHaveTextContent(
      '12345678:2025:YEAR:fn:chapter:total:RON:false',
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Set commitments grouping' }),
    )

    await waitFor(() => {
      expect(screen.getByTestId('commitments-view')).toHaveTextContent(
        '12345678:2025:YEAR:ec:detailed:total:RON:false',
      )
    })
  })

  it('renders the INS view and keeps unsupported entities selectable', async () => {
    useEntityDetailsMock.mockImplementation(() => ({
      data: {
        ...entityDetails,
        entity_type: 'school',
        is_uat: false,
        uat: null,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }))

    renderAnalysisPage({
      state: {
        activeView: 'ins',
      },
    })

    expect(await screen.findByTestId('ins-view')).toHaveTextContent(
      'unsupported:12345678:YEAR',
    )
  })

  it.each(['error', 'loading'])('opens native INS despite fiscal %s and preserves budget settings', async (state) => {
    runtimeApiMode.value = 'redesign'
    const ordinaryQuery = useQueryMock.getMockImplementation()
    useQueryMock.mockImplementation((options: any) => options.queryKey?.[0] === 'entityIdentity' ? {
      data: options.select({ cui: '12345678', name: 'Entity', uat: { id: 1, level: 'uat' } }),
      isLoading: false, isFetching: false, isError: false, isSuccess: true, isPlaceholderData: false, error: null, refetch: vi.fn(),
    } : ordinaryQuery?.(options))
    const failure = { data: undefined, isLoading: state === 'loading', isError: state === 'error', error: new Error('Fiscal failure'), refetch: vi.fn() }
    useEntityDetailsMock.mockReturnValue(failure)
    useEntityExecutionLineItemsMock.mockReturnValue(failure)
    const change = vi.fn()
    renderAnalysisPage({ onStateChange: change, onInsSearchChange: vi.fn(), insSearch: {}, state: { activeView: 'ins', normalization: 'per_capita', reportType: 'PRINCIPAL_AGGREGATED' } })
    expect(await screen.findByTestId('native-ins-view')).toHaveTextContent('12345678:true')
    expect(useRecentEntitiesMock).toHaveBeenLastCalledWith(null)
    expect(change).not.toHaveBeenCalledWith(expect.objectContaining({ normalization: 'total' }))
    expect(change).not.toHaveBeenCalledWith(expect.objectContaining({ reportType: 'DETAILED' }))
    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ enabled: false }))
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }), expect.anything())
  })

  it.each(['error','loading'])('opens native commitments independently of fiscal %s', async (state) => {
    runtimeApiMode.value = 'redesign'
    const ordinaryQuery = useQueryMock.getMockImplementation()
    useQueryMock.mockImplementation((options: any) => options.queryKey?.[0] === 'entityIdentity' ? {
      data: options.select({ cui: '12345678', name: 'Entity', uat: { id: 1, level: 'uat' } }),
      isLoading: false, isFetching: false, isError: false, isSuccess: true, isPlaceholderData: false, error: null, refetch: vi.fn(),
    } : ordinaryQuery?.(options))
    const failure = { data: undefined, isLoading: state === 'loading', isError: state === 'error', error: new Error('Fiscal failure'), refetch: vi.fn() }
    useEntityDetailsMock.mockReturnValue(failure)
    useEntityExecutionLineItemsMock.mockReturnValue(failure)
    renderAnalysisPage({ state: { activeView: 'commitments', reportType: 'PRINCIPAL_AGGREGATED' } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveTextContent('12345678:2025:PRINCIPAL_AGGREGATED')
    expect(screen.queryByTestId('commitments-view')).not.toBeInTheDocument()
    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ enabled: false }))
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }), expect.anything())
  })

  it.each([
    ['the report the route read, a secondary creditor', false, 'PRINCIPAL_AGGREGATED', undefined, { defaultReportType: 'SECONDARY_AGGREGATED' }, 'SECONDARY_AGGREGATED'],
    ['the report the route read, an institution that funds no other', false, 'PRINCIPAL_AGGREGATED', undefined, { defaultReportType: 'DETAILED' }, 'DETAILED'],
    ['its own report when the route read none (the INS view came first)', false, 'PRINCIPAL_AGGREGATED', 'SECONDARY_AGGREGATED', {}, 'SECONDARY_AGGREGATED'],
    ['its own report when the route last read another one', false, 'PRINCIPAL_AGGREGATED', undefined, { defaultReportType: 'DETAILED', ownReportType: 'SECONDARY_AGGREGATED' }, 'SECONDARY_AGGREGATED'],
    ['the report the address names, whatever its own', true, 'PRINCIPAL_AGGREGATED', 'DETAILED', { defaultReportType: 'DETAILED' }, 'PRINCIPAL_AGGREGATED'],
  ] as const)('opens the commitments on %s', async (_case, hasExplicitReportType, reportType, entity_report_type, entitySeoSnapshot, asked) => {
    mockEntityIdentity({ entity_report_type })
    renderAnalysisPage({ pageVariant: 'entities', hasExplicitReportType, ssrLoaderPayload: { entitySeoSnapshot }, state: { activeView: 'commitments', reportType } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveTextContent(`12345678:2025:${asked}`)
  })

  it.each([
    ['PRINCIPAL_AGGREGATED', /agregate la nivel de ordonator principal/],
    ['SECONDARY_AGGREGATED', /agregate la nivel de ordonator secundar/],
    ['DETAILED', /Instituțiile finanțate prin ea nu sunt incluse/],
  ] as const)('says of a secondary creditor what the shown report holds (%s)', async (reportType, words) => {
    mockEntityIdentity({ entity_report_type: 'SECONDARY_AGGREGATED' })
    renderAnalysisPage({ pageVariant: 'entities', hasExplicitReportType: true, state: { activeView: 'commitments', reportType } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveTextContent(words)
  })

  it('offers no switch to a report an institution that funds no other never makes, and still leads back from it', async () => {
    mockEntityIdentity({ entity_report_type: 'DETAILED' })
    renderAnalysisPage({ pageVariant: 'entities', hasExplicitReportType: false, state: { activeView: 'commitments', reportType: 'PRINCIPAL_AGGREGATED' } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveTextContent('12345678:2025:DETAILED')
    expect(screen.getByTestId('native-commitments-dashboard')).toHaveAttribute('data-switch', 'none')
    cleanup()
    renderAnalysisPage({ pageVariant: 'entities', hasExplicitReportType: true, state: { activeView: 'commitments', reportType: 'PRINCIPAL_AGGREGATED' } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveAttribute('data-switch', 'offered')
    fireEvent.click(screen.getByRole('button', { name: 'Arată doar entitatea' }))
    expect(screen.getByTestId('native-commitments-dashboard')).toHaveTextContent('12345678:2025:DETAILED')
    expect(screen.getByTestId('native-commitments-dashboard')).toHaveAttribute('data-switch', 'none')
  })

  it('promises no other report, and no filter to reset, where the detailed report is the only one', async () => {
    useEntityDetailsMock.mockReturnValue({
      data: { ...detailedEntityDetails, default_report_type: 'DETAILED', entity_report_type: 'DETAILED', entity_type: 'education', is_uat: false, parents: [] },
      isLoading: false, isError: false, error: null, refetch: vi.fn(),
    })
    renderAnalysisPage({ entityCui: '44556677', languageQuery: 'en', pageVariant: 'entities', hasExplicitReportType: true, state: { reportType: 'DETAILED' } })
    fireEvent.click(screen.getByRole('button', { name: 'Read more' }))
    expect(screen.getByText(/In practice, this view is useful/)).toBeInTheDocument()
    expect(screen.queryByText(/If you switch back to the aggregate view/)).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Show extra options' }))
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument()
  })

  it('leads the commitments of a secondary creditor back from the detailed report to its own', async () => {
    mockEntityIdentity({ entity_report_type: 'SECONDARY_AGGREGATED' })
    renderAnalysisPage({ pageVariant: 'entities', hasExplicitReportType: true, state: { activeView: 'commitments', reportType: 'DETAILED' } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveTextContent('12345678:2025:DETAILED')
    fireEvent.click(screen.getByRole('button', { name: 'Arată raport ordonator secundar' }))
    expect(screen.getByTestId('native-commitments-dashboard')).toHaveTextContent('12345678:2025:SECONDARY_AGGREGATED')
  })

  it.each([
    [true, /Totalurile includ atât primăria/],
    [false, /Totalurile includ atât angajamentele raportate direct de entitate/],
  ])('says of the commitments whose they are (city hall: %s)', async (is_uat, words) => {
    runtimeApiMode.value = 'redesign'
    const ordinaryQuery = useQueryMock.getMockImplementation()
    useQueryMock.mockImplementation((options: any) => options.queryKey?.[0] === 'entityIdentity' ? {
      data: options.select({ cui: '12345678', name: 'Entity', is_uat, uat: { id: 1, level: 'uat' } }),
      isLoading: false, isFetching: false, isError: false, isSuccess: true, isPlaceholderData: false, error: null, refetch: vi.fn(),
    } : ordinaryQuery?.(options))
    renderAnalysisPage({ state: { activeView: 'commitments', reportType: 'PRINCIPAL_AGGREGATED' } })
    expect(await screen.findByTestId('native-commitments-dashboard')).toHaveTextContent(words)
  })

  it.each([false, true])(
    'hydrates native INS with the real settings hook and saved preferences (explicit URL: %s)',
    async (explicitUrl) => {
      runtimeApiMode.value = 'redesign'
      const ordinaryQuery = useQueryMock.getMockImplementation()
      useQueryMock.mockImplementation((options: any) =>
        options.queryKey?.[0] === 'entityIdentity'
          ? {
              data: options.select({
                cui: '12345678',
                name: 'Entity',
                uat: { id: 1, level: 'uat' },
              }),
              isLoading: false,
              isFetching: false,
              isError: false,
              isSuccess: true,
              isPlaceholderData: false,
              error: null,
              refetch: vi.fn(),
            }
          : ordinaryQuery?.(options),
      )
      const { useGlobalSettings } = await vi.importActual<
        typeof import('@/lib/hooks/useGlobalSettings')
      >('@/lib/hooks/useGlobalSettings')
      useGlobalSettingsMock.mockImplementation(useGlobalSettings)
      settingsSearchMock.mockReturnValue(
        explicitUrl ? { currency: 'RON', inflation_adjusted: false } : {},
      )
      window.localStorage.clear()
      const element = (
        <ChallengeEntityAnalysisPage
          entityCui="12345678"
          pageVariant="entities"
          languageQuery="en"
          state={{ ...DEFAULT_PAGE_STATE, activeView: 'ins' }}
          onStateChange={vi.fn()}
          onInsSearchChange={vi.fn()}
          initialSettings={{ currency: 'RON', inflationAdjusted: false }}
        />
      )
      const container = document.createElement('div')
      // Server has no persisted browser preference. Hydration must initially match
      // this HTML, then adopt the saved preference without changing URL overrides.
      container.innerHTML = renderToString(element)
      expect(container.textContent).not.toContain('Inflation-adjusted values')
      window.localStorage.setItem('user-currency', JSON.stringify('EUR'))
      window.localStorage.setItem('user-inflation-adjusted', JSON.stringify(true))
      document.body.append(container)
      const errors: unknown[] = []
      let root: ReturnType<typeof hydrateRoot> | undefined
      try {
        await act(async () => {
          root = hydrateRoot(container, element, {
            onRecoverableError: (error) => errors.push(error),
          })
        })
        expect(errors).toEqual([])
        if (explicitUrl)
          expect(container.textContent).not.toContain('Inflation-adjusted values')
        else expect(container.textContent).toContain('Inflation-adjusted values')
      } finally {
        await act(async () => root?.unmount())
        container.remove()
        window.localStorage.clear()
        settingsSearchMock.mockReturnValue({})
      }
    },
  )

  it('retries only identity after an INS identity error', async () => {
    runtimeApiMode.value = 'redesign'
    const ordinaryQuery = useQueryMock.getMockImplementation()
    const retryIdentity = vi.fn()
    const retryFiscal = vi.fn()
    useQueryMock.mockImplementation((options: any) => options.queryKey?.[0] === 'entityIdentity' ? {
      data: undefined, isLoading: false, isFetching: false, isError: true, isSuccess: false, error: new Error('Identity unavailable'), refetch: retryIdentity,
    } : ordinaryQuery?.(options))
    useEntityExecutionLineItemsMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error('Fiscal unavailable'), refetch: retryFiscal })
    renderAnalysisPage({ languageQuery: 'en', onInsSearchChange: vi.fn(), state: { activeView: 'ins' } })
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(retryIdentity).toHaveBeenCalledOnce()
    expect(retryFiscal).not.toHaveBeenCalled()
  })

  it('offers commitments in redesign deployments without enabling the legacy screen', () => {
    runtimeApiMode.value = 'redesign'
    renderAnalysisPage({languageQuery:'en'})
    expect(screen.getAllByRole('button',{name:'Commitments'}).length).toBeGreaterThan(0)
    expect(screen.queryByTestId('commitments-view')).not.toBeInTheDocument()
  })

  it('restores native map, category evolution and execution analytics', async () => {
    runtimeApiMode.value = 'redesign'

    renderAnalysisPage({ languageQuery: 'en' })
    await screen.findByTestId('budget-treemap')

    await waitFor(() => expect(mapAnalyticsPublicPreviewCardMock).toHaveBeenCalled())
    expect(await screen.findByTestId('category-evolution')).toBeInTheDocument()
    expect(budgetTreemapMock).toHaveBeenCalledWith(
      expect.objectContaining({ onAnalyticsRequest: expect.any(Function) }),
    )
    expect(challengeGroupedLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({ onAnalyticsRequest: expect.any(Function) }),
    )
    expect(
      screen.queryByRole('link', { name: 'View all institutions' }),
    ).not.toBeInTheDocument()
  })

  it('preserves main info state when switching away and back through the entity menu', async () => {
    renderAnalysisPage()

    fireEvent.click(screen.getByRole('button', { name: 'Select 2024' }))

    await waitFor(() => {
      expect(screen.getByTestId('analysis-header')).toHaveTextContent('2024')
    })

    const header = screen.getByTestId('analysis-header')
    fireEvent.click(within(header).getByRole('button', { name: 'Achiziții publice' }))
    expect(await screen.findByTestId('contracts-view')).toBeInTheDocument()

    fireEvent.click(within(header).getByRole('button', { name: 'Execuții Bugetare' }))

    await waitFor(() => {
      expect(screen.getByTestId('financial-trends')).toHaveTextContent(
        '12345678:false:false:2024:YEAR:Q1:01',
      )
    })
  })

  it('gives the header the report type and main creditor of the reports the page lists (latest-report line)', () => {
    render(<ChallengeEntityAnalysisPage entityCui="12345678" state={DEFAULT_PAGE_STATE} onStateChange={vi.fn()} />)

    const header = screen.getByTestId('analysis-header')
    expect(header).toHaveAttribute('data-report-type', 'PRINCIPAL_AGGREGATED')
    expect(header).toHaveAttribute('data-main-creditor', '')
  })

  it('gives the header the commitment report type on the commitments view, as its reports list uses', () => {
    render(<ChallengeEntityAnalysisPage entityCui="12345678" state={{ ...DEFAULT_PAGE_STATE, activeView: 'commitments' }} onStateChange={vi.fn()} />)

    expect(screen.getByTestId('analysis-header')).toHaveAttribute('data-report-type', 'COMMITMENT_PRINCIPAL_AGGREGATED')
  })

  it('prefetches reports before the viewport and delays deferred sections until the render threshold', async () => {
    setDeferredSectionInViewState({
      prefetch: true,
      render: false,
    })

    const { rerender } = render(
      <ChallengeEntityAnalysisPage
        entityCui="12345678"
        state={DEFAULT_PAGE_STATE}
        onStateChange={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(prefetchQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          queryKey: [
            'reportsConnection',
            expect.objectContaining({
              filter: expect.objectContaining({
                entity_cui: '12345678',
                report_date_start: '2025-01-01',
                report_date_end: '2025-12-31',
                report_type: 'PRINCIPAL_AGGREGATED',
              }),
              limit: 24,
              offset: 0,
              enabled: true,
            }),
          ],
        }),
      )
    })
    expect(useReportsConnectionMock).not.toHaveBeenCalled()
    expect(screen.queryByTestId('category-evolution')).not.toBeInTheDocument()
    expect(screen.queryByText('Rapoarte financiare')).not.toBeInTheDocument()

    setDeferredSectionInViewState({
      render: true,
    })

    rerender(
      <ChallengeEntityAnalysisPage
        entityCui="12345678"
        state={DEFAULT_PAGE_STATE}
        onStateChange={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByTestId('category-evolution')).toHaveTextContent('year:2025')
    })
    expect(useReportsConnectionMock).toHaveBeenCalled()
    expect(screen.getByText('Rapoarte financiare')).toBeInTheDocument()
  })

  it('prefetches reports with monthly report publication date ranges', async () => {
    setDeferredSectionInViewState({
      prefetch: true,
      render: false,
    })

    render(
      <ChallengeEntityAnalysisPage
        entityCui="12345678"
        state={{
          ...DEFAULT_PAGE_STATE,
          periodType: 'MONTH',
          month: '03',
        }}
        onStateChange={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(prefetchQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          queryKey: [
            'reportsConnection',
            expect.objectContaining({
              filter: expect.objectContaining({
                entity_cui: '12345678',
                report_date_start: '2025-03-01',
                report_date_end: '2025-03-31',
                report_type: 'PRINCIPAL_AGGREGATED',
              }),
              limit: 24,
              offset: 0,
              enabled: true,
            }),
          ],
        }),
      )
    })
  })

  it('seeds the preview viewport from the entity-centered map position', async () => {
    renderAnalysisPage()

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapKey: DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
        mapZoomOverride: 8.1,
        mapCenterOverride: [46.77, 23.59],
        selectedYearOverride: 2025,
      })
    })
    expect(getEntityFeatureInfoMock).toHaveBeenCalled()
  })

  it('falls back to the selected map viewport when entity centering is unavailable', async () => {
    getEntityFeatureInfoMock.mockReturnValue(null)

    renderAnalysisPage({
      state: {
        mapPreviewKey: 'balance',
      },
    })

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapKey: 'balance',
        mapZoomOverride: 7.4,
        mapCenterOverride: [45.69134, 25.01306],
      })
    })
  })

  it('starts the map only near the screen, and opens it on the entity, never on the fallback centre', async () => {
    deferredSectionInViewState.map = false
    // As the query answers: not started is not loading either, then loading, then the borders.
    let borders: unknown = null
    useGeoJsonDataMock.mockImplementation((_type: string, options: { enabled: boolean }) => ({ data: borders ?? undefined, isLoading: options.enabled && borders === null, error: null }))
    // A new element each time, as React skips the same one.
    const page = () => <ChallengeEntityAnalysisPage entityCui="12345678" state={DEFAULT_PAGE_STATE} onStateChange={vi.fn()} />
    const { rerender } = render(page())
    const again = () => rerender(page())

    // Its place, one clean sentence and its buttons are there; nothing is asked for.
    expect(await screen.findByRole('button', { name: 'Arată opțiunile hărții' })).toBeInTheDocument()
    expect(screen.getByText('Harta prezintă cheltuielile UAT din România pentru perioada 2025.')).toBeInTheDocument()
    expect(useGeoJsonDataMock.mock.calls.every(([, options]) => options.enabled === false)).toBe(true)

    deferredSectionInViewState.map = true
    again()
    expect(useGeoJsonDataMock).toHaveBeenLastCalledWith('UAT', { enabled: true })
    expect(mapAnalyticsPublicPreviewCardMock).not.toHaveBeenCalled()

    borders = { type: 'FeatureCollection', features: [] }
    again()
    await screen.findByTestId('public-map-preview')
    expect(mapAnalyticsPublicPreviewCardMock.mock.calls[0]?.[0]).toMatchObject({ mapZoomOverride: 8.1, mapCenterOverride: [46.77, 23.59] })
  })

  it('draws no map far from the screen, even with its borders already here', async () => {
    deferredSectionInViewState.map = false
    renderAnalysisPage()

    expect(await screen.findByRole('button', { name: 'Arată opțiunile hărții' })).toBeInTheDocument()
    expect(mapAnalyticsPublicPreviewCardMock).not.toHaveBeenCalled()
  })

  it('updates the auto-seeded fallback viewport when switching preview maps', async () => {
    getEntityFeatureInfoMock.mockReturnValue(null)

    renderAnalysisPage({
      state: {
        mapPreviewKey: 'balance',
      },
    })

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapKey: 'balance',
        mapZoomOverride: 7.4,
        mapCenterOverride: [45.69134, 25.01306],
      })
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile hărții' }),
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Taxe și impozite locale',
      }),
    )

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapKey: 'local-taxes',
        mapZoomOverride: 7.4,
        mapCenterOverride: [46.05086, 25.01306],
      })
    })
  })

  it('preserves the preview viewport when switching maps and changing the selected year', async () => {
    renderAnalysisPage()

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Pan preview map' }),
      ).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Pan preview map' }))

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapZoomOverride: 9.6,
        mapCenterOverride: [47.1, 26.2],
      })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Arată opțiunile hărții' }))

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Taxe și impozite locale',
      }),
    )

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapKey: 'local-taxes',
        mapZoomOverride: 9.6,
        mapCenterOverride: [47.1, 26.2],
      })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select 2024' }))

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapKey: 'local-taxes',
        selectedYearOverride: 2024,
        mapNameOverride: 'Taxe și impozite locale UAT (2024)',
        mapZoomOverride: 9.6,
        mapCenterOverride: [47.1, 26.2],
      })
    })
  })

  it('expands and collapses the preview map selector from the trailing toggle button', async () => {
    renderAnalysisPage()

    await waitFor(() => {
      expect(screen.getByTestId('public-map-preview')).toBeInTheDocument()
    })

    expect(
      screen.getByRole('button', {
        name: CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS[0].label,
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS[1].label,
      }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Arată opțiunile hărții' }))

    expect(
      screen.getByRole('button', {
        name: CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS[1].label,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ascunde opțiunile hărții' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Ascunde opțiunile hărții' }))

    expect(
      screen.queryByRole('button', {
        name: CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS[1].label,
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată opțiunile hărții' }),
    ).toBeInTheDocument()
  })

  it('suppresses map UI and the INS menu for non-UAT non-county entities', async () => {
    useEntityDetailsMock.mockImplementation(() => ({
      data: {
        ...entityDetails,
        entity_type: 'school',
        is_uat: false,
        uat: null,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }))

    renderAnalysisPage()

    expect(screen.queryByTestId('public-map-preview')).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId('analysis-header')).queryByRole('button', {
        name: 'INS',
      }),
    ).not.toBeInTheDocument()
    expect(useGeoJsonDataMock).toHaveBeenCalledWith('UAT', {
      enabled: false,
    })
  })

  it('shows county map UI for county council entities', async () => {
    useEntityDetailsMock.mockImplementation(() => ({
      data: {
        ...entityDetails,
        cui: '4267117',
        entity_type: 'admin_county_council',
        is_uat: false,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }))

    renderAnalysisPage({
      entityCui: '4267117',
    })
    await screen.findByTestId('challenge-grouped-line-items')

    await waitFor(() => {
      expect(screen.getByTestId('public-map-preview')).toBeInTheDocument()
    })
    expect(mapAnalyticsPublicPreviewCardMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mapViewType: 'County',
      }),
    )
    expect(useGeoJsonDataMock).toHaveBeenCalledWith('County', {
      enabled: true,
    })
    expect(
      screen.queryByRole('button', { name: 'Arată per capita' }),
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    expect(
      screen.queryByRole('button', {
        name: 'Arată cheltuieli administrative primărie',
      }),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId('analysis-header')).queryByRole('button', {
        name: 'INS',
      }),
    ).not.toBeInTheDocument()
  })

  it('hides UAT-only controls for non-UAT entities with UAT metadata', async () => {
    useEntityDetailsMock.mockImplementation(() => ({
      data: {
        ...entityDetails,
        entity_type: 'school',
        is_uat: false,
        uat: {
          county_name: 'Județul Sibiu',
          county_code: 'SB',
          name: 'Sibiu',
          siruta_code: 143469,
          population: 134309,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }))

    renderAnalysisPage({
      languageQuery: 'en',
      pageVariant: 'entities',
      state: {
        normalization: 'per_capita',
      },
    })

    await waitFor(() => {
      expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          normalization: 'total',
        }),
        {
          ssrPlaceholder: undefined,
        },
      )
    })

    expect(
      screen.queryByRole('button', { name: 'Show per capita' }),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId('analysis-header')).queryByRole('button', {
        name: 'INS',
      }),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('public-map-preview')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Show extra options' }))

    expect(
      screen.queryByRole('button', { name: 'Show administrative spending' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'Show city hall administrative spending',
      }),
    ).not.toBeInTheDocument()
  })

  it('shows UAT sector map UI for Bucharest municipality CUI', async () => {
    useEntityDetailsMock.mockImplementation(() => ({
      data: {
        ...entityDetails,
        cui: '4267117',
        entity_type: 'admin_municipality',
        is_uat: false,
        uat: null,
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }))

    renderAnalysisPage({
      entityCui: '4267117',
    })

    await waitFor(() => {
      expect(screen.getByTestId('public-map-preview')).toBeInTheDocument()
    })
    expect(mapAnalyticsPublicPreviewCardMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mapViewType: 'UAT',
      }),
    )
    expect(useGeoJsonDataMock).toHaveBeenCalledWith('UAT', {
      enabled: true,
    })
  })

  it('does not render anomaly details in the current analysis layout', async () => {
    renderAnalysisPage()

    expect(
      screen.queryByText('Învățământ / Bunuri și servicii'),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Semnale de Alarmă')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Arată Detaliile' }),
    ).not.toBeInTheDocument()
  })

  describe('real and nominal values', () => {
    const settings = (inflationAdjusted: boolean) => {
      const setSettings = vi.fn()
      useGlobalSettingsMock.mockReturnValue({
        currency: 'RON',
        inflationAdjusted,
        displayCurrency: 'RON',
        displayInflationAdjusted: inflationAdjusted,
        confirmSettingsApplied: vi.fn(),
        setSettings,
      })
      return setSettings
    }

    // Nominal details carry no CPI base year: the page reads it in the browser (`useCpiBaseYear`).
    const nominalDetails = () => {
      useEntityDetailsMock.mockImplementation(() => ({
        data: { ...entityDetails, cpiBaseYear: null }, isLoading: false, isError: false, error: null, refetch: vi.fn(),
      }))
      useCpiBaseYearMock.mockImplementation((params) => ((params as { enabled: boolean }).enabled ? 2025 : null))
    }

    it('offers real values in the API base year under the chart, and sets inflation_adjusted', () => {
      const setSettings = settings(false)
      nominalDetails()
      renderAnalysisPage()

      expect(useCpiBaseYearMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, cui: '12345678', year: 2025 }))
      expect(screen.getByTestId('financial-summary')).toHaveAttribute('data-real-base-year', '2025')
      expect(screen.queryByTestId('real-values-warning')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Arată valori reale (2025)' }))
      expect(setSettings).toHaveBeenCalledWith({ inflationAdjusted: true })
    })

    it('offers the way back to nominal values, under the chart and in the warning', () => {
      const setSettings = settings(true)
      renderAnalysisPage()

      fireEvent.click(screen.getByRole('button', { name: 'Arată valori nominale' }))
      expect(setSettings).toHaveBeenLastCalledWith({ inflationAdjusted: false })
      const warning = screen.getByTestId('real-values-warning')
      expect(warning).toHaveTextContent('Sumele sunt în termeni reali (prețuri 2025), ajustate cu inflația.')
      fireEvent.click(within(warning).getByRole('button', { name: 'Arată valorile nominale' }))
      expect(setSettings).toHaveBeenCalledTimes(2)
      expect(setSettings).toHaveBeenLastCalledWith({ inflationAdjusted: false })
    })

    it('shows a year with no price index as nominal, says so, and leaves it out of the real chart', async () => {
      settings(true)
      useEntityDetailsMock.mockImplementation(() => ({
        data: {
          ...entityDetails,
          totalIncome: 6220000,
          notInflationAdjustedYear: 2026,
          yearsWithoutPriceIndex: [2026],
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }))
      renderAnalysisPage({ state: { selectedYear: 2026 } })
      await screen.findByTestId('challenge-grouped-line-items')

      // The cards: the nominal amounts, labelled nominal (their unit has no „real").
      expect(screen.getByTestId('financial-summary')).toHaveTextContent(':6220000:')
      expect(screen.getByTestId('financial-summary')).toHaveTextContent(/:RON:false$/)
      // The info panel claims no real values for 2026.
      const note = '2026 nu este ajustat la inflație: indicele pentru 2026 nu este publicat încă.'
      expect(screen.getByTestId('real-values-warning')).toHaveTextContent(note)
      expect(screen.queryByText(/termeni reali/)).not.toBeInTheDocument()
      // Nothing else claims an adjustment: the header's badge, the spending export.
      expect(screen.queryByText('Valori ajustate cu inflația')).not.toBeInTheDocument()
      expect(challengeGroupedLineItemsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ exportContext: expect.objectContaining({ filters: expect.objectContaining({ inflationAdjusted: false }) }) }),
      )
      // The subordinates are read nominal, as the rest of the year.
      const subordinateKeys = useQueryMock.mock.calls
        .map(([options]) => (options as { queryKey?: readonly unknown[] }).queryKey)
        .filter((key) => key?.[0] === 'challenge-entity-subordinates')
      expect(subordinateKeys[subordinateKeys.length - 1]?.[4]).toBe(false)
      // …and shown as nominal: plain RON, never „(real 2025)".
      const subordinate = screen.getByText('Liceul Teoretic Avram Iancu').closest('a')
      expect(subordinate).toHaveTextContent(/RON/)
      expect(subordinate).not.toHaveTextContent(/real/)
      // The chart's note, and the control says what nominal values add.
      expect(screen.getByTestId('chart-unadjusted-year-note')).toHaveTextContent(note)
      expect(screen.getByRole('button', { name: 'Arată valori nominale, cu 2026' })).toBeInTheDocument()
    })

    it('leaves a year with an index real, noting only the chart year without one', async () => {
      settings(true)
      renderAnalysisPage()
      await screen.findByTestId('challenge-grouped-line-items')

      expect(screen.getByTestId('financial-summary')).toHaveTextContent(/:RON:true$/)
      expect(screen.getByText('Valori ajustate cu inflația')).toBeInTheDocument()
      expect(challengeGroupedLineItemsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ exportContext: expect.objectContaining({ filters: expect.objectContaining({ inflationAdjusted: true }) }) }),
      )
      expect(screen.getByTestId('real-values-warning')).toHaveTextContent('Sumele sunt în termeni reali (prețuri 2025)')
      expect(screen.queryByTestId('chart-unadjusted-year-note')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Arată valori nominale' })).toBeInTheDocument()
    })

    it('offers no real values for a year past the CPI (2026)', () => {
      settings(false)
      nominalDetails()
      renderAnalysisPage({ state: { selectedYear: 2026 } })

      expect(screen.queryByRole('button', { name: /Arată valori reale/ })).not.toBeInTheDocument()
      expect(screen.queryByTestId('entity-inflation-toggle')).not.toBeInTheDocument()
    })
  })

  it('labels the supported USD and inflation settings consistently', () => {
    useGlobalSettingsMock.mockReturnValue({
      currency: 'USD',
      inflationAdjusted: true,
      displayCurrency: 'USD',
      displayInflationAdjusted: true,
      confirmSettingsApplied: vi.fn(),
    })

    renderAnalysisPage()

    expect(screen.getByText('Valori ajustate cu inflația')).toBeInTheDocument()
    expect(screen.queryByTestId('normalization-caveats')).not.toBeInTheDocument()
    expect(screen.getByTestId('financial-summary')).toHaveTextContent(':USD:true')
    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'USD', inflation_adjusted: true }),
      { ssrPlaceholder: undefined },
    )
  })

  it('passes supported inflation settings to fetches, labels and the map', async () => {
    useGlobalSettingsMock.mockReturnValue({
      currency: 'EUR',
      inflationAdjusted: true,
      displayCurrency: 'EUR',
      displayInflationAdjusted: true,
      confirmSettingsApplied: vi.fn(),
    })

    renderAnalysisPage()

    expect(screen.getByText('Valori ajustate cu inflația')).toBeInTheDocument()
    expect(screen.queryByTestId('normalization-caveats')).not.toBeInTheDocument()
    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: 'EUR',
        inflation_adjusted: true,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: 'EUR',
        inflation_adjusted: true,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        reportTypeOverride: 'Executie bugetara agregata la nivel de ordonator principal',
        normalizationOverride: 'total',
        currencyOverride: 'EUR',
        inflationAdjustedOverride: true,
        mapNameOverride: 'Cheltuieli UAT (2025)',
      })
    })
  })

  it('renders the overview while line items are pending, without an empty treemap or evolution', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isFetching: true,
      isError: false,
      refetch: vi.fn(),
    })
    renderAnalysisPage({ pageVariant: 'entities', languageQuery: 'en' })
    expect(screen.getByTestId('financial-summary')).toBeInTheDocument()
    expect(screen.getAllByTestId('entity-line-items-loading').length).toBeGreaterThan(0)
    expect(budgetTreemapMock).not.toHaveBeenCalled()
    expect(challengeGroupedLineItemsMock).not.toHaveBeenCalled()
    expect(screen.queryByTestId('category-evolution')).not.toBeInTheDocument()
  })

  it('keeps the overview visible after line-item failure and retries only the failed rows', () => {
    const retryRows = vi.fn()
    const retryDetails = vi.fn()
    useEntityDetailsMock.mockReturnValue({
      data: entityDetails,
      isLoading: false,
      isError: false,
      refetch: retryDetails,
    })
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Rows unavailable'),
      refetch: retryRows,
    })
    renderAnalysisPage({ pageVariant: 'entities', languageQuery: 'en' })
    expect(screen.getByTestId('financial-summary')).toBeInTheDocument()
    fireEvent.click(
      within(screen.getAllByTestId('entity-line-items-error')[0]!).getByRole('button'),
    )
    expect(retryRows).toHaveBeenCalledTimes(1)
    expect(retryDetails).not.toHaveBeenCalled()
    expect(budgetTreemapMock).not.toHaveBeenCalled()
    expect(screen.queryByTestId('challenge-grouped-line-items')).not.toBeInTheDocument()
  })

  it.each([
    { kind: 'populated', nodes: lineItems },
    { kind: 'empty', nodes: [] },
  ])('renders the grouped Budget frame on a direct cold render with $kind rows', async ({ kind, nodes }) => {
    vi.resetModules()
    const { ChallengeEntityAnalysisPage: ColdPage } = await import('./challenge-entity-analysis-page')
    useEntityExecutionLineItemsMock.mockReturnValue({ data: { nodes }, isError: false, isPlaceholderData: false })

    const markup = renderToString(
      <ColdPage
        entityCui={entityDetails.cui}
        pageVariant="entities"
        languageQuery="en"
        state={DEFAULT_PAGE_STATE}
        onStateChange={vi.fn()}
      />,
    )
    const page = new DOMParser().parseFromString(markup, 'text/html')
    const reservation = page.querySelector('[data-testid="budget-group-reservation"]')
    expect(reservation?.getAttribute('data-rows')).toBe(kind === 'empty' ? '0' : '1')
    expect(reservation?.textContent).toContain('Expenses')
    expect(page.body.textContent).toContain('Spending breakdown')
    expect(page.querySelector('[data-testid="budget-treemap"]')).toBeNull()
  })

  it('keeps matching cached rows during background reads and distinguishes empty success', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: { nodes: [] },
      isLoading: false,
      isFetching: true,
      isPlaceholderData: false,
      isError: false,
      refetch: vi.fn(),
    })
    renderAnalysisPage({ pageVariant: 'entities' })
    await screen.findByTestId('challenge-grouped-line-items')
    expect(screen.getByTestId('financial-summary')).toBeInTheDocument()
    expect(screen.queryByTestId('entity-line-items-loading')).not.toBeInTheDocument()
    expect(challengeGroupedLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({ lineItems: [] }),
    )
  })

  it.each(['overview-first', 'rows-first'])(
    'never labels previous-query values with new settings (%s), including a rapid reversal',
    async (order) => {
      let detailsState = {
        data: entityDetails,
        isLoading: false,
        isFetching: false,
        isPlaceholderData: false,
        isError: false,
        refetch: vi.fn(),
      }
      let rowsState = {
        data: { nodes: lineItems },
        isLoading: false,
        isFetching: false,
        isPlaceholderData: false,
        isError: false,
        refetch: vi.fn(),
      }
      useEntityDetailsMock.mockImplementation(() => detailsState)
      useEntityExecutionLineItemsMock.mockImplementation(() => rowsState)
      const onStateChange = vi.fn()
      const props = {
        entityCui: entityDetails.cui,
        pageVariant: 'entities' as const,
        languageQuery: 'en' as const,
        state: DEFAULT_PAGE_STATE,
        onStateChange,
      }
      const view = render(<ChallengeEntityAnalysisPage {...props} />)
      await screen.findByTestId('budget-treemap')
      const oldSummary = screen.getByTestId('financial-summary').textContent
      useGlobalSettingsMock.mockReturnValue({
        currency: 'EUR',
        inflationAdjusted: true,
        displayCurrency: 'RON',
        displayInflationAdjusted: false,
        confirmSettingsApplied: vi.fn(),
        setSettings: vi.fn(),
      })
      const newState = {
        ...DEFAULT_PAGE_STATE,
        selectedYear: 2024,
        month: '02' as const,
        periodType: 'MONTH' as const,
        mainCreditorCui: '12345',
        normalization: 'per_capita' as const,
      }
      detailsState = {
        ...detailsState,
        data: {
          ...entityDetails,
          totalIncome: 321,
          totalExpenses: 123,
          budgetBalance: 198,
        },
        isPlaceholderData: order === 'rows-first',
        isFetching: order === 'rows-first',
      }
      rowsState = {
        ...rowsState,
        isPlaceholderData: order === 'overview-first',
        isFetching: order === 'overview-first',
      }
      budgetTreemapMock.mockClear()
      view.rerender(<ChallengeEntityAnalysisPage {...props} state={newState} />)
      if (order === 'overview-first') {
        expect(screen.getByTestId('financial-summary')).toHaveTextContent(
          '321:123:198:EUR:true',
        )
        expect(budgetTreemapMock).not.toHaveBeenCalled()
      } else {
        expect(screen.getByTestId('financial-summary')).toHaveTextContent('2024-02:MoM::::EUR:true')
        expect(screen.getByTestId('financial-summary')).toHaveAttribute('aria-busy', 'true')
        expect(budgetTreemapMock).not.toHaveBeenCalled()
      }
      detailsState = { ...detailsState, isPlaceholderData: false, isFetching: false }
      rowsState = { ...rowsState, isPlaceholderData: false, isFetching: false }
      view.rerender(<ChallengeEntityAnalysisPage {...props} state={newState} />)
      expect(screen.getByTestId('financial-summary')).toHaveTextContent(
        '321:123:198:EUR:true',
      )
      expect(getLatestBudgetTreemapProps()).toMatchObject({
        currency: 'EUR',
        normalization: 'per_capita',
      })
      // A quick return to the original query can immediately use its own cache.
      useGlobalSettingsMock.mockReturnValue({
        currency: 'RON',
        inflationAdjusted: false,
        displayCurrency: 'EUR',
        displayInflationAdjusted: true,
        confirmSettingsApplied: vi.fn(),
        setSettings: vi.fn(),
      })
      detailsState = { ...detailsState, data: entityDetails }
      view.rerender(<ChallengeEntityAnalysisPage {...props} />)
      expect(screen.getByTestId('financial-summary').textContent).toBe(oldSummary)
      expect(getLatestBudgetTreemapProps().currency).toBe('RON')
    },
  )

  it('does not request a treemap path reset while rows are pending', () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: { nodes: lineItems },
      isLoading: false,
      isPlaceholderData: true,
      isError: false,
      refetch: vi.fn(),
    })
    const onStateChange = vi.fn()
    renderAnalysisPage({
      pageVariant: 'entities',
      onStateChange,
      state: { treemapPath: ['65'] },
    })
    expect(budgetTreemapMock).not.toHaveBeenCalled()
    expect(onStateChange).not.toHaveBeenCalledWith(
      expect.objectContaining({ treemapPath: [] }),
    )
    expect(resetTreemapMock).not.toHaveBeenCalled()
  })

  it('keeps the last confirmed overview and focus during a same-entity year switch and retry', () => {
    const retry = vi.fn()
    const props = {
      entityCui: entityDetails.cui,
      pageVariant: 'entities' as const,
      languageQuery: 'en' as const,
      state: DEFAULT_PAGE_STATE,
      onStateChange: vi.fn(),
    }
    const view = render(<ChallengeEntityAnalysisPage {...props} />)
    const header = screen.getByTestId('analysis-header')
    const chart = screen.getByTestId('financial-trends')
    const chartButton = within(chart).getByRole('button', { name: 'Select 2024' })
    chartButton.focus()
    const previousSummary = screen.getByTestId('financial-summary').textContent
    const nextState = { ...DEFAULT_PAGE_STATE, selectedYear: 2024 }
    const pending = { isLoading: false, isFetching: true, isError: false, refetch: retry }
    useEntityDetailsMock.mockReturnValue({ ...pending, isPlaceholderData: true, data: entityDetails })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={nextState} />)

    expect(screen.getByTestId('analysis-header')).toBe(header)
    expect(screen.getByTestId('financial-trends')).toBe(chart)
    expect(chartButton).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Show per capita' })).toBeVisible()
    expect(screen.getByTestId('financial-summary').textContent).toBe(previousSummary)
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByText(/Loading 2024/)).not.toBeInTheDocument()

    useEntityDetailsMock.mockReturnValue({ ...pending, isError: true, isFetching: false, data: undefined })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={nextState} />)
    expect(screen.getByText('Could not load 2024. Showing 2025.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(retry).toHaveBeenCalledOnce()

    useEntityDetailsMock.mockReturnValue({ ...pending, isFetching: false, data: { ...entityDetails, totalIncome: 4321 } })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={nextState} />)
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('2024:YoY:4321')
    expect(screen.getByTestId('financial-trends')).toBe(chart)
    expect(screen.queryByText(/Showing 2025/)).not.toBeInTheDocument()

    useEntityDetailsMock.mockReturnValue({ ...pending, isPlaceholderData: true, data: entityDetails })
    view.rerender(<ChallengeEntityAnalysisPage {...props} entityCui="87654321" state={nextState} />)
    expect(screen.queryByTestId('financial-summary')).not.toBeInTheDocument()
    expect(screen.queryByTestId('analysis-header')).not.toBeInTheDocument()
  })

  it('says on a court’s page what its other fiscal code has, through a year change, and on no other page (ENT-Y1J0)', () => {
    const props = { entityCui: entityDetails.cui, pageVariant: 'entities' as const, languageQuery: 'ro' as const, state: DEFAULT_PAGE_STATE, onStateChange: vi.fn() }
    const settled = { isLoading: false, isFetching: false, isError: false, refetch: vi.fn() }
    const court = { ...entityDetails, courtCostsCounterpart: { cui: '47373081', name: 'TRIBUNALUL CLUJ', holds: 'STAFF_COSTS' } }
    useEntityDetailsMock.mockReturnValue({ ...settled, data: court })
    const view = render(<ChallengeEntityAnalysisPage {...props} />)
    expect(screen.getByTestId('court-codes-line')).toHaveTextContent('Le găsiți la Tribunalul Cluj, cod fiscal 47373081.')

    useEntityDetailsMock.mockReturnValue({ ...settled, isFetching: true, isPlaceholderData: true, data: court })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={{ ...DEFAULT_PAGE_STATE, selectedYear: 2024 }} />)
    expect(screen.getByTestId('court-codes-line')).toBeVisible()

    useEntityDetailsMock.mockReturnValue({ ...settled, data: { ...entityDetails, cui: '87654321' } })
    view.rerender(<ChallengeEntityAnalysisPage {...props} entityCui="87654321" />)
    expect(screen.queryByTestId('court-codes-line')).toBeNull()
  })

  it('keeps the head and the procurement view on screen while another year loads', () => {
    const props = {
      entityCui: entityDetails.cui,
      pageVariant: 'entities' as const,
      languageQuery: 'en' as const,
      state: { ...DEFAULT_PAGE_STATE, activeView: 'contracts' as const },
      onStateChange: vi.fn(),
    }
    const view = render(<ChallengeEntityAnalysisPage {...props} />)
    return screen.findByTestId('contracts-view').then((contracts) => {
      const header = screen.getByTestId('analysis-header')
      expect(contracts).toHaveAttribute('data-year', '2025')
      const pending = { isLoading: false, isFetching: true, isError: false, refetch: vi.fn() }
      useEntityDetailsMock.mockReturnValue({ ...pending, isPlaceholderData: true, data: entityDetails })
      view.rerender(<ChallengeEntityAnalysisPage {...props} state={{ ...props.state, selectedYear: 2024 }} />)

      // The same nodes: nothing unmounted, the view already asked for the new year (it dims its own previous one).
      expect(screen.getByTestId('analysis-header')).toBe(header)
      expect(screen.getByTestId('contracts-view')).toBe(contracts)
      expect(contracts).toHaveAttribute('data-year', '2024')
    })
  })

  it('prefetches the exact summary after chart hover dwell or year focus', async () => {
    renderAnalysisPage({ pageVariant: 'entities', languageQuery: 'en', hasExplicitReportType: true })
    const hover = screen.getByRole('button', { name: 'Hover 2024' })
    const yearOption = await within(screen.getByTestId('analysis-header')).findByRole('radio', { name: '2024' })
    const expectedPeriod = { type: 'YEAR', selection: { interval: { start: '2024', end: '2024' } } }
    prefetchQueryMock.mockClear()
    vi.useFakeTimers()
    try {
      fireEvent.mouseEnter(hover)
      fireEvent.mouseLeave(hover)
      act(() => vi.advanceTimersByTime(150))
      expect(prefetchQueryMock).not.toHaveBeenCalled()
      fireEvent.mouseEnter(hover)
      expect(prefetchQueryMock).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(150))
      expect(prefetchQueryMock).toHaveBeenCalledOnce()
      const chartPrefetch = prefetchQueryMock.mock.calls[0]?.[0]
      fireEvent.focus(yearOption)
      act(() => vi.advanceTimersByTime(150))
      expect(prefetchQueryMock).toHaveBeenLastCalledWith(chartPrefetch)
      fireEvent.click(yearOption)
      expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ reportPeriod: expectedPeriod }),
        expect.anything(),
      )
      const [selectedParams] = useEntityDetailsMock.mock.lastCall ?? []
      expect(chartPrefetch).toEqual(entityDetailsQueryOptionsMock(selectedParams))
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([
    ['MONTH', 'Select month 03', { month: '03' }],
    ['QUARTER', 'Select quarter Q2', { quarter: 'Q2' }],
  ] as const)('selects a %s from the year still displayed in the chart', (periodType, button, period) => {
    const onStateChange = vi.fn()
    const props = {
      entityCui: entityDetails.cui,
      pageVariant: 'entities' as const,
      state: { ...DEFAULT_PAGE_STATE, periodType },
      onStateChange,
    }
    const view = render(<ChallengeEntityAnalysisPage {...props} />)
    useEntityDetailsMock.mockReturnValue({
      data: entityDetails,
      isPlaceholderData: true,
      isFetching: true,
      isError: false,
    })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={{ ...props.state, selectedYear: 2024 }} />)
    fireEvent.click(screen.getByRole('button', { name: button }))
    expect(onStateChange).toHaveBeenCalledWith({ selectedYear: 2025, ...period })
  })

  it('uses explicit period growth state for entity details fetches', async () => {
    renderAnalysisPage({
      state: {
        showPeriodGrowth: true,
      },
    })

    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        show_period_growth: true,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('passes the selected report type through to the map preview runtime config', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Arată Doar Cheltuieli Primăriei' })[0],
    )

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        reportTypeOverride: 'Executie bugetara detaliata',
      })
    })
  })

  it('passes the selected normalization through to the map preview runtime config from the duplicated controls', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Arată per capita' })[0],
    )

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        normalizationOverride: 'per_capita',
      })
    })

    expect(
      screen.getAllByRole('button', { name: 'Arată total' }),
    ).toHaveLength(1)

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    expect(
      screen.getAllByRole('button', { name: 'Arată total' }),
    ).toHaveLength(2)
  })

  it('passes entity selection through to the preview map card', () => {
    const onEntityCuiChange = vi.fn()

    renderAnalysisPage({
      onEntityCuiChange,
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Select entity from preview map' }),
    )

    expect(onEntityCuiChange).toHaveBeenCalledWith({
      entityCui: '87654321',
      entityName: 'Cluj-Napoca',
      countyName: 'Cluj',
    })
  })

  it('builds analytics props from the current page state when a budget item requests analytics', async () => {
    renderAnalysisPage({
      languageQuery: 'en',
    })
    await screen.findByTestId('budget-treemap')

    act(() => {
      getLatestBudgetTreemapProps().onAnalyticsRequest({
        subjectLabel: 'Education salaries',
        path: [
          { type: 'fn', code: '65.00' },
          { type: 'ec', code: '10.01.00' },
          { type: 'fn', code: '65.02' },
        ],
      })
    })

    await waitFor(() => {
      expect(screen.getByTestId('budget-item-analytics-modal')).toHaveTextContent(
        'Education salaries',
      )
    })

    expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
      open: true,
      analyticsProps: {
        context: {
          entityCui: '12345678',
          subjectLabel: 'Education salaries',
          language: 'en',
          functionalCode: '65.02',
          economicCode: '10.01',
          accountCategory: 'ch',
          currentReportPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2025',
                end: '2025',
              },
            },
          },
          reportType: 'PRINCIPAL_AGGREGATED',
          normalization: 'total',
          currency: 'RON',
          inflationAdjusted: false,
        },
      },
    })
  })

  it('clears the analytics target when the modal closes', async () => {
    renderAnalysisPage({
      analyticsTarget: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })

    await waitFor(() => {
      expect(screen.getByTestId('budget-item-analytics-modal')).toHaveTextContent(
        'Education salaries',
      )
    })

    act(() => {
      getLatestBudgetItemAnalyticsModalProps().onOpenChange(false)
    })

    await waitFor(() => {
      expect(
        screen.queryByTestId('budget-item-analytics-modal'),
      ).not.toBeInTheDocument()
    })
  })

  it('recomputes analytics props from the current year while the modal stays open', async () => {
    renderAnalysisPage({
      analyticsTarget: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        analyticsProps: {
          context: {
            currentReportPeriod: {
              selection: {
                interval: {
                  start: '2025',
                  end: '2025',
                },
              },
            },
          },
        },
      })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select 2024' }))

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
        analyticsProps: {
          context: {
            functionalCode: '65.02',
            economicCode: '10.01',
            currentReportPeriod: {
              selection: {
                interval: {
                  start: '2024',
                  end: '2024',
                },
              },
            },
          },
        },
      })
    })
  })

  it('recomputes analytics props from the current report type while the modal stays open', async () => {
    renderAnalysisPage({
      analyticsTarget: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        analyticsProps: {
          context: {
            reportType: 'PRINCIPAL_AGGREGATED',
          },
        },
      })
    })

    act(() => {
      getLatestBudgetItemAnalyticsModalProps().analyticsProps.onReportTypeChange?.(
        'DETAILED',
      )
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
        analyticsProps: {
          context: {
            reportType: 'DETAILED',
          },
        },
      })
    })
  })

  it('passes the selected expense type into analytics props and resets the treemap path from the modal callback', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: {
        nodes: buildExpenseTypeLineItems(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      state: {
        expenseType: 'functionare',
        treemapPath: ['51', '51.01', '51.01.03'],
      },
      analyticsTarget: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })
    await screen.findByTestId('challenge-grouped-line-items')

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        analyticsProps: {
          context: {
            expenseType: 'functionare',
          },
        },
      })
    })

    act(() => {
      getLatestBudgetItemAnalyticsModalProps().analyticsProps.onExpenseTypeChange?.(
        'dezvoltare',
      )
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        analyticsProps: {
          context: {
            expenseType: 'dezvoltare',
          },
        },
      })
    })

    expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initialPath: [],
        nodes: [
          expect.objectContaining({
            fn_c: '70.50',
            ec_c: '71.01',
            amount: 450000,
          }),
        ],
      }),
    )
  })

  it('rebuilds the analytics target path when fn/ec selection is edited manually', async () => {
    renderAnalysisPage({
      analyticsTarget: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        analyticsProps: {
          context: {
            functionalCode: '65.02',
            economicCode: '10.01',
            subjectLabel: 'Education salaries',
          },
        },
      })
    })

    act(() => {
      getLatestBudgetItemAnalyticsModalProps().analyticsProps.onSelectionChange?.({
        functionalCode: '70.50.00',
        economicCode: '10.01',
      })
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
        analyticsProps: {
          context: {
            functionalCode: '70.50',
            economicCode: '10.01',
            subjectLabel: '',
          },
        },
      })
    })
  })

  it('keeps the analytics modal open when one edited fn/ec code is removed', async () => {
    renderAnalysisPage({
      analyticsTarget: {
        target: {
          subjectLabel: 'Education salaries',
          path: [
            { type: 'fn', code: '65.02' },
            { type: 'ec', code: '10.01' },
          ],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
      })
    })

    act(() => {
      getLatestBudgetItemAnalyticsModalProps().analyticsProps.onSelectionChange?.({
        functionalCode: '65.02',
      })
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
        analyticsProps: {
          context: {
            functionalCode: '65.02',
            economicCode: undefined,
            subjectLabel: '',
          },
        },
      })
    })
  })

  it('keeps the analytics modal open when all edited fn/ec codes are removed manually', async () => {
    renderAnalysisPage({
      analyticsTarget: {
        target: {
          path: [{ type: 'fn', code: '65.02' }],
        },
        view: {
          tab: 'execution',
          timeframe: 'selected',
          commitmentsMetric: 'CREDITE_ANGAJAMENT',
        },
      },
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
      })
    })

    act(() => {
      getLatestBudgetItemAnalyticsModalProps().analyticsProps.onSelectionChange?.({})
    })

    await waitFor(() => {
      expect(getLatestBudgetItemAnalyticsModalProps()).toMatchObject({
        open: true,
        analyticsProps: {
          context: {
            functionalCode: undefined,
            economicCode: undefined,
            subjectLabel: '',
          },
        },
      })
    })
  })

  it('keeps only the first paragraph visible until the explainer is expanded', async () => {
    renderAnalysisPage()

    expect(
      screen.queryByText(/De aceea, sumele pot fi mai mari decât aparatul propriu al primăriei/i),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/O vedere detaliată, la nivel de instituție sau linie bugetară/i),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Citește mai mult' }))

    await waitFor(() => {
      expect(
        screen.getByText(/O vedere detaliată, la nivel de instituție sau linie bugetară/i),
      ).toBeInTheDocument()
    })
  })

  it('hydrates the existing city hall groups when the distribution download finishes after a page update', async () => {
    type Props = import('./entity-budget-distribution-frame').DistributionProps
    const props: Props = {
      state: DEFAULT_PAGE_STATE, onStateChange: vi.fn(), lineItems, entity: entityDetails,
      pageVariant: 'primarie', selectedReportType: 'PRINCIPAL_AGGREGATED', resetReportType: 'PRINCIPAL_AGGREGATED',
      lineItemsNormalizationOptions: { normalization: 'total', currency: 'RON' }, appliedCurrency: 'RON',
      cpiBaseYear: null, showAdjustedAmounts: false, normalizationCtaLabel: 'Per capita',
      expanded: false, onExpandedChange: vi.fn(), rangeSelection: { current: null }, onAnalyticsRequest: vi.fn(),
    }
    const module = {
      EntityBudgetDistribution: (value: Props) => (
        <button onClick={() => value.onExpandedChange(true)}>{value.state.selectedYear}</button>
      ),
    }
    const element = (Section: typeof import('./entity-budget-distribution-section').EntityBudgetDistributionSection, updated = false) => (
      <><h1>City hall</h1><Section {...props} isHydrated={updated} state={updated ? { ...props.state, selectedYear: 2024 } : props.state} /></>
    )

    let release!: () => void
    const download = new Promise<void>(resolve => { release = resolve })
    const container = document.createElement('div')
    let root: ReturnType<typeof hydrateRoot> | undefined
    try {
      vi.resetModules()
      vi.doMock('./entity-budget-distribution', () => module)
      const { EntityBudgetDistributionSection: Server } = await import('./entity-budget-distribution-section')
      const stream = await renderToReadableStream(element(Server))
      await stream.allReady
      container.innerHTML = await new Response(stream).text()
      document.body.appendChild(container)
      const button = container.querySelector('button')!
      expect(button.textContent).toBe('2025')

      vi.resetModules()
      vi.doMock('./entity-budget-distribution', async () => { await download; return module })
      const { EntityBudgetDistributionSection: Client } = await import('./entity-budget-distribution-section')
      const onRecoverableError = vi.fn()
      await act(async () => { root = hydrateRoot(container, element(Client), { onRecoverableError }) })
      // A surrounding query observer can update while this boundary is still hydrating.
      await act(async () => { root?.render(element(Client, true)) })
      await act(async () => { release(); await download })
      expect(container.querySelector('button')).toBe(button)
      expect(button.textContent).toBe('2024')
      fireEvent.click(button)
      expect(props.onExpandedChange).toHaveBeenCalledWith(true)
      expect(onRecoverableError).not.toHaveBeenCalled()
    } finally {
      release()
      if (root) act(() => root?.unmount())
      container.remove()
      vi.doUnmock('./entity-budget-distribution')
      vi.resetModules()
    }
  })

  it('draws the latest report when the chart import resolves after a report switch', async () => {
    const chartModule = await import('@/components/budget-explorer/BudgetTreemap')
    let release!: () => void
    const download = new Promise<void>((resolve) => { release = resolve })
    vi.resetModules()
    vi.doMock('@/components/budget-explorer/BudgetTreemap', async () => {
      await download
      return chartModule
    })
    try {
      ;({ ChallengeEntityAnalysisPage } = await import('./challenge-entity-analysis-page'))
      const drilldown = useTreemapDrilldownMock()
      useTreemapDrilldownMock.mockImplementation(({ nodes }: { nodes: { fn_c: string; amount: number }[] }) => ({
        ...drilldown,
        treemapData: nodes.map(({ fn_c, amount }) => ({ code: fn_c, name: fn_c, value: amount })),
      }))
      renderAnalysisPage()
      const grouped = await screen.findByTestId('challenge-grouped-line-items')
      expect(screen.queryByTestId('budget-treemap')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Arată Doar Cheltuieli Primăriei' }))
      await waitFor(() => expect(getLatestGroupedLineItemsProps().exportContext.filters.reportType).toBe('DETAILED'))
      expect(screen.getByTestId('challenge-grouped-line-items')).toBe(grouped)
      expect(budgetTreemapMock).not.toHaveBeenCalled()

      await act(async () => { release(); await download })
      await screen.findByTestId('budget-treemap')
      expect(getLatestBudgetTreemapProps().data).toEqual([{ code: '51.02', name: '51.02', value: 650000 }])
      expect(screen.getByTestId('challenge-grouped-line-items')).toBe(grouped)
    } finally {
      release()
      vi.doMock('@/components/budget-explorer/BudgetTreemap', () => chartModule)
      vi.resetModules()
    }
  })

  it('configures the treemap for expense line items and functional grouping', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    expect(useTreemapDrilldownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        initialPrimary: 'fn',
        initialPath: [],
        rootDepth: 2,
        nodes: [
          expect.objectContaining({
            fn_c: '65.02',
            ec_c: '20.01',
            amount: 1000000,
          }),
        ],
      }),
    )
    expect(useTreemapDrilldownMock.mock.calls[0]?.[0]?.nodes).toHaveLength(1)
    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      depth: 'chapter',
    })
  })

  it('updates the treemap root depth and grouped list depth when the detail level changes', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Nivel de detaliu: Capitol' }),
    )

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          rootDepth: 4,
          initialPath: [],
        }),
      )
    })

    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      depth: 'subchapter',
    })
    expect(
      screen.getByRole('button', { name: 'Nivel de detaliu: Subcapitol' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Nivel de detaliu: Subcapitol' }),
    )

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          rootDepth: 6,
          initialPath: [],
        }),
      )
    })

    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      depth: 'paragraph',
    })
  })

  it('passes the grouped subsection the top-level treemap state instead of the drilled active primary', async () => {
    useTreemapDrilldownMock.mockReturnValue({
      primary: 'fn',
      activePrimary: 'ec',
      treemapData: [{ name: 'Cheltuieli de personal', value: 650000 }],
      breadcrumbs: [
        { code: '51', label: 'Autorități publice și acțiuni externe', type: 'fn' },
        { code: '51.01', label: 'Autorități executive și legislative', type: 'fn' },
        { code: '51.01.03', label: 'Autorități executive', type: 'fn' },
      ],
      excludedItemsSummary: null,
      onNodeClick: vi.fn(),
      onBreadcrumbClick: vi.fn(),
      setPath: setPathMock,
      reset: resetTreemapMock,
      setPrimary: setPrimaryMock,
    })

    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      accountTitle: 'Cheltuieli',
      accountCategory: 'ch',
      groupBy: 'fn',
    })
  })

  it('passes markdown export context with URL-backed treemap filters and visible treemap nodes', async () => {
    useTreemapDrilldownMock.mockReturnValue({
      primary: 'fn',
      activePrimary: 'ec',
      treemapData: [
        {
          code: '10.01',
          name: 'Cheltuieli de personal',
          value: 650000,
          isLeaf: true,
          children: [],
        },
      ],
      breadcrumbs: [
        { code: '51', label: 'Autorități publice și acțiuni externe', type: 'fn' },
        { code: '51.01', label: 'Autorități executive și legislative', type: 'fn' },
        { code: '51.01.03', label: 'Autorități executive', type: 'fn' },
      ],
      excludedItemsSummary: null,
      onNodeClick: vi.fn(),
      onBreadcrumbClick: vi.fn(),
      setPath: setPathMock,
      reset: resetTreemapMock,
      setPrimary: setPrimaryMock,
    })

    renderAnalysisPage({
      state: {
        treemapPrimary: 'fn',
        treemapPath: ['51', '51.01', '51.01.03'],
      },
    })
    await screen.findByTestId('challenge-grouped-line-items')

    expect(getLatestGroupedLineItemsProps().exportContext).toMatchObject({
      locale: 'ro',
      entity: {
        name: 'Primăria Sibiu',
        cui: '12345678',
        countyName: 'Județul Sibiu',
        population: 134309,
      },
      filters: {
        year: 2025,
        treemapPrimary: 'fn',
        currentTreemapPrimary: 'ec',
        treemapDepth: 'chapter',
        treemapAccountCategory: 'ch',
        budgetTotal: 145000000,
        breadcrumbs: [
          { code: '51', label: 'Autorități publice și acțiuni externe', type: 'fn' },
          { code: '51.01', label: 'Autorități executive și legislative', type: 'fn' },
          { code: '51.01.03', label: 'Autorități executive', type: 'fn' },
        ],
      },
      treemap: {
        title: 'Distribuția Cheltuielilor',
        subtitle: 'Pe ce s-au cheltuit banii',
        visibleNodes: [
          {
            code: '10.01',
            name: 'Cheltuieli de personal',
            value: 650000,
          },
        ],
      },
    })
  })

  // Reported execution, transfers included, as the treemap reads it (fix(analytics): Include transfers by default, 43da0783).
  it('keeps transfer line items in the grouped subsections, as the treemap does', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: {
        nodes: [
          {
            ...lineItems[0],
            line_item_id: 'expense-transfer',
            economicClassification: {
              economic_code: '51.01',
              economic_name: 'Transferuri',
            },
          },
          {
            ...lineItems[0],
            line_item_id: 'expense-visible',
          },
          {
            ...lineItems[1],
            line_item_id: 'revenue-transfer',
            functionalClassification: {
              functional_code: '37.02.03',
              functional_name: 'Transferuri primite',
            },
          },
          {
            ...lineItems[1],
            line_item_id: 'revenue-visible',
          },
        ],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    expect(getLatestGroupedLineItemsProps().lineItems).toEqual([
      expect.objectContaining({
        line_item_id: 'expense-transfer',
      }),
      expect.objectContaining({
        line_item_id: 'expense-visible',
      }),
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Arată venituri' }))

    await waitFor(() => {
      expect(getLatestGroupedLineItemsProps()).toMatchObject({
        accountTitle: 'Venituri',
        accountCategory: 'vn',
        groupBy: 'fn',
      })
      expect(getLatestGroupedLineItemsProps().lineItems).toEqual([
        expect.objectContaining({
          line_item_id: 'revenue-transfer',
        }),
        expect.objectContaining({
          line_item_id: 'revenue-visible',
        }),
      ])
    })
  })

  it('tells the KPI cards when the year is not over yet (QA SEO-036)', () => {
    const view = renderAnalysisPage({ state: { selectedYear: new Date().getUTCFullYear() } })
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('data-partial', 'true')
    view.unmount()

    renderAnalysisPage({ state: { selectedYear: new Date().getUTCFullYear() - 1 } })
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('data-partial', 'false')
  })

  it('takes the partial year from the data shown, not the calendar', () => {
    // Last year's December not loaded yet (as in January): the data's newest complete year is the one before, so last
    // year is still partial, which the calendar alone would call whole.
    const year = new Date().getUTCFullYear()
    useEntityDetailsMock.mockReturnValue({ data: { ...entityDetails, latestCompleteYear: year - 2 }, isLoading: false, isError: false, error: null, refetch: vi.fn() })

    renderAnalysisPage({ state: { selectedYear: year - 1 } })
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('data-partial', 'true')
  })

  it('keeps a whole year whole while the year not yet over loads (QA SEO-036)', () => {
    const year = new Date().getUTCFullYear()
    const props = {
      entityCui: entityDetails.cui,
      pageVariant: 'entities' as const,
      languageQuery: 'en' as const,
      state: { ...DEFAULT_PAGE_STATE, selectedYear: year - 1 },
      onStateChange: vi.fn(),
    }
    const view = render(<ChallengeEntityAnalysisPage {...props} />)
    const lastYear = screen.getByTestId('financial-summary').textContent
    const nextState = { ...DEFAULT_PAGE_STATE, selectedYear: year }
    const pending = { isLoading: false, isFetching: true, isError: false, refetch: vi.fn() }

    // Last year's figures stay on screen while this year's load: they are a whole year, so no mark.
    useEntityDetailsMock.mockReturnValue({ ...pending, isPlaceholderData: true, data: entityDetails })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={nextState} />)
    expect(screen.getByTestId('financial-summary').textContent).toBe(lastYear)
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('data-partial', 'false')

    useEntityDetailsMock.mockReturnValue({ ...pending, isFetching: false, data: entityDetails })
    view.rerender(<ChallengeEntityAnalysisPage {...props} state={nextState} />)
    expect(screen.getByTestId('financial-summary')).not.toHaveAttribute('aria-busy')
    expect(screen.getByTestId('financial-summary')).toHaveAttribute('data-partial', 'true')
  })

  it('applies the report toggle to entity totals, trends, and line items', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Arată Doar Cheltuieli Primăriei' })[0],
    )

    await waitFor(() => {
      expect(screen.getByTestId('financial-summary')).toHaveTextContent(
        '2025:YoY:90000000:87000000:3000000',
      )
    })
    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportType: 'DETAILED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportType: 'DETAILED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    await waitFor(() => {
      expect(screen.getByTestId('category-evolution')).toHaveTextContent('year:2025')
    })
    expect(useTreemapChartLinkMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filterInput: expect.objectContaining({
          report_type: 'Executie bugetara detaliata',
        }),
      }),
    )
    expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: [
          expect.objectContaining({
            fn_c: '51.02',
            ec_c: '10.01',
            amount: 650000,
          }),
        ],
      }),
    )
    expect(screen.getByTestId('explainer-report-line')).toHaveTextContent('Totalurile arată doar primăria.')
    expect(screen.getByRole('button', { name: 'Include instituțiile finanțate' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'Arată Cheltuieli Primăriei și Instituțiilor Subordonate',
      }),
    ).toBeInTheDocument()
  })

  it('switches the treemap grouping when the primary CTA is clicked', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată pe ce s-au cheltuit banii' }),
    )

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          initialPrimary: 'ec',
          initialPath: [],
        }),
      )
    })
  })

  it('applies the administrative expenses treemap shortcut and clears the expense filter', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: {
        nodes: buildExpenseTypeLineItems(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      state: {
        expenseType: 'dezvoltare',
      },
    })
    await screen.findByTestId('challenge-grouped-line-items')

    expect(
      screen.queryByRole('button', {
        name: 'Arată cheltuieli administrative primărie',
      }),
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Arată cheltuieli administrative primărie',
      }),
    )

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          initialPrimary: 'fn',
          initialPath: ['51', '51.01', '51.01.03'],
          nodes: [
            expect.objectContaining({
              fn_c: '51.02',
              ec_c: '10.01',
              amount: 650000,
            }),
            expect.objectContaining({
              fn_c: '70.50',
              ec_c: '71.01',
              amount: 450000,
            }),
          ],
        }),
      )
    })

    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      presetSearchTerm: 'fn:51.01.03',
      lineItems: [
        expect.objectContaining({
          line_item_id: 'expense-operations',
          expense_type: 'functionare',
        }),
        expect.objectContaining({
          line_item_id: 'expense-development',
          expense_type: 'dezvoltare',
        }),
      ],
    })
  })

  it('keeps treemap secondary controls collapsed by default and expands them with the plus button', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    expect(
      screen.queryByRole('button', { name: 'Tip cheltuială: Toate' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Arată toate cheltuielile' }),
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    expect(
      screen.getByRole('button', { name: 'Tip cheltuială: Toate' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Resetează filtrele' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată cheltuieli administrative primărie' }),
    ).toBeInTheDocument()
  })

  it('cycles the treemap expense type button through the available filters', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Tip cheltuială: Toate' }),
    )
    expect(
      screen.getByRole('button', { name: 'Tip cheltuială: Operațiuni' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Tip cheltuială: Operațiuni' }),
    )
    expect(
      screen.getByRole('button', { name: 'Tip cheltuială: Dezvoltare' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Tip cheltuială: Dezvoltare' }),
    )

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Tip cheltuială: Toate' }),
      ).toBeInTheDocument()
    })
  })

  it('resets the treemap filters to the default state', async () => {
    renderAnalysisPage({
      state: {
        reportType: 'DETAILED',
        normalization: 'per_capita',
        treemapAccountCategory: 'vn',
        expenseType: 'dezvoltare',
        treemapPrimary: 'ec',
        treemapDepth: 'paragraph',
        treemapPath: ['70.50'],
      },
    })
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    const detailLevelButton = screen.getByRole('button', {
      name: 'Nivel de detaliu: Paragraf',
    })
    const resetFiltersButton = screen.getByRole('button', {
      name: 'Resetează filtrele',
    })

    expect(
      detailLevelButton.compareDocumentPosition(resetFiltersButton) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    fireEvent.click(
      resetFiltersButton,
    )

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          initialPrimary: 'fn',
          initialPath: [],
          rootDepth: 2,
        }),
      )
    })

    expect(
      screen.getByText(
        /^Cum s-au cheltuit banii$/,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată Doar Cheltuieli Primăriei' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Arată per capita' }),
    ).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Arată venituri' }),
    ).toBeInTheDocument()
  })

  it('filters the treemap nodes by the selected expense type', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: {
        nodes: [
          {
            line_item_id: 'expense-operations',
            account_category: 'ch',
            expense_type: 'functionare',
            funding_source_id: 1,
            functionalClassification: {
              functional_code: '51.02',
              functional_name: 'Autorități executive',
            },
            economicClassification: {
              economic_code: '10.01',
              economic_name: 'Cheltuieli de personal',
            },
            ytd_amount: 650000,
            quarterly_amount: 650000,
            monthly_amount: 650000,
            amount: 650000,
          },
          {
            line_item_id: 'expense-development',
            account_category: 'ch',
            expense_type: 'dezvoltare',
            funding_source_id: 1,
            functionalClassification: {
              functional_code: '70.50',
              functional_name: 'Infrastructură',
            },
            economicClassification: {
              economic_code: '71.01',
              economic_name: 'Active fixe',
            },
            ytd_amount: 450000,
            quarterly_amount: 450000,
            monthly_amount: 450000,
            amount: 450000,
          },
          lineItems[1],
        ],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      state: {
        expenseType: 'dezvoltare',
      },
    })
    await screen.findByTestId('challenge-grouped-line-items')

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          nodes: [
            expect.objectContaining({
              fn_c: '70.50',
              ec_c: '71.01',
              amount: 450000,
            }),
          ],
        }),
      )
    })

    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      lineItems: [
        expect.objectContaining({
          line_item_id: 'expense-development',
          expense_type: 'dezvoltare',
        }),
      ],
    })
  })

  it('switches the treemap to revenue data when the category CTA is clicked', async () => {
    renderAnalysisPage()
    await screen.findByTestId('challenge-grouped-line-items')

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată pe ce s-au cheltuit banii' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Arată venituri' }))

    await waitFor(() => {
      expect(screen.getByText('Distribuția Veniturilor')).toBeInTheDocument()
    })

    expect(
      screen.getByText(
        /^Cum sunt grupate veniturile$/,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Arată cheltuieli' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Arată pe ce|Arată cum/ }),
    ).not.toBeInTheDocument()
    expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initialPrimary: 'fn',
        initialPath: [],
        nodes: [
          expect.objectContaining({
            fn_c: '00.01',
            ec_c: '04.02',
            amount: 2000000,
          }),
        ],
      }),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    expect(
      screen.queryByRole('button', { name: 'Tip cheltuială: Toate' }),
    ).not.toBeInTheDocument()
  })

  it('shows a reset shortcut when the treemap is drilled into an expense path and clears the expense filter', async () => {
    useEntityExecutionLineItemsMock.mockReturnValue({
      data: {
        nodes: buildExpenseTypeLineItems(),
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    useTreemapDrilldownMock.mockReturnValue({
      primary: 'fn',
      activePrimary: 'ec',
      treemapData: [{ name: 'Cheltuieli de personal', value: 650000 }],
      breadcrumbs: [
        { code: '51', label: 'Autorități publice și acțiuni externe', type: 'fn' },
        { code: '51.01', label: 'Autorități executive și legislative', type: 'fn' },
        { code: '51.01.03', label: 'Autorități executive', type: 'fn' },
      ],
      excludedItemsSummary: null,
      onNodeClick: vi.fn(),
      onBreadcrumbClick: vi.fn(),
      setPath: setPathMock,
      reset: resetTreemapMock,
      setPrimary: setPrimaryMock,
    })

    renderAnalysisPage({
      state: {
        expenseType: 'dezvoltare',
        treemapPath: ['51', '51.01', '51.01.03'],
      },
    })
    await screen.findByTestId('budget-treemap')

    expect(getLatestBudgetTreemapProps()).toMatchObject({
      path: [
        {
          code: '51',
          label: 'Autorități publice și acțiuni externe',
          type: 'fn',
        },
        {
          code: '51.01',
          label: 'Autorități executive și legislative',
          type: 'fn',
        },
        {
          code: '51.01.03',
          label: 'Autorități executive',
          type: 'fn',
        },
      ],
    })

    expect(
      screen.queryByRole('button', {
        name: 'Arată cheltuieli administrative primărie',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Arată toate cheltuielile' }),
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată opțiunile suplimentare' }),
    )

    expect(
      screen.getByRole('button', { name: 'Arată toate cheltuielile' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Arată toate cheltuielile' }),
    )

    await waitFor(() => {
      expect(useTreemapDrilldownMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          initialPrimary: 'ec',
          initialPath: [],
          nodes: [
            expect.objectContaining({
              fn_c: '51.02',
              ec_c: '10.01',
              amount: 650000,
            }),
            expect.objectContaining({
              fn_c: '70.50',
              ec_c: '71.01',
              amount: 450000,
            }),
          ],
        }),
      )
    })

    expect(getLatestGroupedLineItemsProps()).toMatchObject({
      presetSearchTerm: undefined,
      lineItems: [
        expect.objectContaining({
          line_item_id: 'expense-operations',
          expense_type: 'functionare',
        }),
        expect.objectContaining({
          line_item_id: 'expense-development',
          expense_type: 'dezvoltare',
        }),
      ],
    })
  })

  it('shows an explanatory message instead of the treemap when income lands on economic mode', async () => {
    useTreemapDrilldownMock.mockReturnValue({
      primary: 'ec',
      activePrimary: 'ec',
      treemapData: [{ name: 'Impozite', value: 2000000 }],
      breadcrumbs: [],
      excludedItemsSummary: null,
      onNodeClick: vi.fn(),
      onBreadcrumbClick: vi.fn(),
      setPath: setPathMock,
      reset: resetTreemapMock,
      setPrimary: setPrimaryMock,
    })

    renderAnalysisPage({
      state: {
        treemapAccountCategory: 'vn',
        treemapPrimary: 'ec',
      },
    })

    await waitFor(() => {
      expect(
        screen.getAllByText('Veniturile nu au cod economic.'),
      ).toHaveLength(2)
    })

    expect(budgetTreemapMock).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: /Arată pe ce|Arată cum/ }),
    ).not.toBeInTheDocument()
  })

  it('builds subordinate deep links with the active creditor filter and the analytics link', () => {
    renderAnalysisPage({
      entityCui: '12345678',
      languageQuery: 'en',
    })

    const entityLink = screen.getByRole('link', {
      name: /Liceul Teoretic Avram Iancu/,
    })
    expect(entityLink).toHaveAttribute('href', '/entities/99887766')
    expect(entityLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"main_creditor_cui":"12345678"'),
    )
    expect(entityLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"report_type":"DETAILED"'),
    )
    expect(entityLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"period":"YEAR"'),
    )
    expect(entityLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"lang":"en"'),
    )

    const showAllLink = screen.getByRole('link', {
      name: 'View all institutions',
    })
    expect(showAllLink).toHaveAttribute('href', '/public-institutions')
    expect(showAllLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"main_creditor_cui":"12345678"'),
    )
    expect(showAllLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"entity_cuis":["12345678"]'),
    )
    expect(showAllLink).toHaveAttribute(
      'data-search',
      expect.stringContaining(
        '"report_type":"Executie bugetara detaliata"',
      ),
    )
    expect(showAllLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"lang":"en"'),
    )
  })

  it('shows parent main creditor navigation for non-main-creditor entities without sibling guesses', () => {
    const parentMainCreditor = {
      cui: '12345678',
      name: 'Primăria Sibiu',
    }

    useEntityDetailsMock.mockReturnValue({
      data: {
        ...entityDetails,
        cui: '99887766',
        name: 'Școala Gimnazială Centrală',
        entity_type: 'school',
        is_uat: false,
        uat: {
          county_name: 'Județul Sibiu',
          county_code: 'SB',
          name: 'Sibiu',
          siruta_code: 143469,
          population: 134309,
        },
        parents: [parentMainCreditor],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })
    useEntityRelationshipsMock.mockReturnValue({
      data: {
        children: [],
        parents: [parentMainCreditor],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      entityCui: '99887766',
      languageQuery: 'en',
    })

    expect(screen.getByText('Parent main creditor')).toBeInTheDocument()
    expect(
      screen.getByText(/does not have subordinate institutions/i),
    ).toBeInTheDocument()
    expect(screen.queryByText('Subordinate institutions')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Liceul Teoretic Avram Iancu'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'View institutions under this creditor' }),
    ).not.toBeInTheDocument()

    const parentLink = screen.getByRole('link', {
      name: /Primăria Sibiu/,
    })
    expect(parentLink).toHaveAttribute('href', '/entities/12345678')
    expect(parentLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"report_type":"PRINCIPAL_AGGREGATED"'),
    )
    expect(parentLink.getAttribute('data-search') ?? '').not.toContain(
      'main_creditor_cui',
    )

    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '99887766',
        mainCreditorCui: '12345678',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '99887766',
        mainCreditorCui: '12345678',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useQueryMock.mock.calls.find(([options]) => options.queryKey?.[0] === 'challenge-entity-subordinates')?.[0]).toEqual(
      expect.objectContaining({
        enabled: false,
      }),
    )
    expect(fetchEntityAnalyticsMock).not.toHaveBeenCalled()
  })

  it('keeps subordinate institutions visible for intermediate creditors with parents and children', () => {
    const parentMainCreditor = {
      cui: '12345678',
      name: 'Primăria Sibiu',
    }

    useEntityDetailsMock.mockReturnValue({
      data: {
        ...entityDetails,
        cui: '99887766',
        name: 'Direcția Socială Sibiu',
        entity_type: 'social_services',
        is_uat: false,
        parents: [parentMainCreditor],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })
    useEntityRelationshipsMock.mockReturnValue({
      data: {
        children: [
          {
            cui: '11223344',
            name: 'Centrul Social Sibiu',
          },
        ],
        parents: [parentMainCreditor],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      entityCui: '99887766',
      languageQuery: 'en',
    })

    expect(screen.queryByText('Parent main creditor')).not.toBeInTheDocument()
    expect(
      screen.queryByText(/does not have subordinate institutions/i),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Subordinate institutions')).toBeInTheDocument()
    expect(screen.getByText('Liceul Teoretic Avram Iancu')).toBeInTheDocument()
    expect(useQueryMock.mock.calls.find(([options]) => options.queryKey?.[0] === 'challenge-entity-subordinates')?.[0]).toEqual(
      expect.objectContaining({
        enabled: true,
      }),
    )
    expect(fetchEntityAnalyticsMock).toHaveBeenCalledWith(
      expect.objectContaining({ entityCui: '99887766' }),
    )
  })

  it('uses SSR default detailed placeholders without inferring a parent creditor', () => {
    const parentMainCreditor = {
      cui: '4265841',
      name: 'Ministerul Justiției',
    }
    const ssrEntityDetails = {
      ...detailedEntityDetails,
      cui: '4266324',
      default_report_type: 'DETAILED' as const,
      parents: [parentMainCreditor],
    }
    const reportPeriod = {
      type: 'YEAR',
      selection: {
        interval: {
          start: '2025',
          end: '2025',
        },
      },
    }
    const trendPeriod = {
      type: 'YEAR',
      selection: {
        interval: {
          start: '2016',
          end: '2026',
        },
      },
    }
    const ssrEntityDetailsParams = {
      cui: '4266324',
      normalization: 'total',
      currency: 'RON',
      inflation_adjusted: false,
      show_period_growth: false,
      reportPeriod,
      reportType: 'DETAILED',
      trendPeriod,
      mainCreditorCui: undefined,
    }
    const ssrEntityExecutionLineItemsParams = {
      cui: '4266324',
      reportPeriod,
      reportType: 'DETAILED',
      mainCreditorCui: undefined,
      normalization: 'total',
      currency: 'RON',
      inflation_adjusted: false,
    }

    useQueryClientMock.mockReturnValue({
      prefetchQuery: prefetchQueryMock,
      getQueryData: vi.fn((queryKey: readonly unknown[]) => {
        if (queryKey[0] === 'entityDetails') {
          return ssrEntityDetails
        }

        if (queryKey[0] === 'entityLineItems') {
          return {
            nodes: lineItems,
            fundingSources: [],
          }
        }

        return undefined
      }),
    })
    useEntityDetailsMock.mockReturnValue({
      data: ssrEntityDetails,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      entityCui: '4266324',
      pageVariant: 'entities',
      hasExplicitReportType: false,
      ssrLoaderPayload: {
        ssrEntityDetailsParams,
        ssrEntityExecutionLineItemsParams,
      },
    })

    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '4266324',
        reportType: 'DETAILED',
        mainCreditorCui: undefined,
      }),
      {
        ssrPlaceholder: expect.objectContaining({
          cui: '4266324',
          default_report_type: 'DETAILED',
        }),
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '4266324',
        reportType: 'DETAILED',
        mainCreditorCui: undefined,
      }),
      {
        ssrPlaceholder: {
          nodes: lineItems,
          fundingSources: [],
        },
      },
    )
  })

  it('uses the entity default report type when the entities URL omits report_type', () => {
    useEntityDetailsMock.mockReturnValue({
      data: {
        ...detailedEntityDetails,
        default_report_type: 'DETAILED',
        entity_report_type: 'DETAILED',
        name: 'Biblioteca Județeană Sibiu',
        entity_type: 'culture_institution',
        is_uat: false,
        parents: [],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      entityCui: '44556677',
      languageQuery: 'en',
      pageVariant: 'entities',
      hasExplicitReportType: false,
    })

    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '44556677',
        reportType: undefined,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '44556677',
        reportType: 'DETAILED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    // It makes no other report: a switch would open an empty page.
    expect(
      screen.queryByRole('button', { name: 'Show entity and institutions' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/reported directly by this entity/),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Show city hall and subordinate spending' }),
    ).not.toBeInTheDocument()
  })

  it('uses secondary aggregated defaults with detailed as the alternate option', () => {
    useEntityDetailsMock.mockReturnValue({
      data: {
        ...entityDetails,
        default_report_type: 'SECONDARY_AGGREGATED',
        name: 'Direcția Județeană de Test',
        entity_type: 'secondary_creditor',
        is_uat: false,
        parents: [],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage({
      entityCui: '55667788',
      languageQuery: 'en',
      pageVariant: 'entities',
      hasExplicitReportType: false,
    })

    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        cui: '55667788',
        reportType: undefined,
        mainCreditorCui: undefined,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '55667788',
        reportType: 'SECONDARY_AGGREGATED',
        mainCreditorCui: undefined,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Read more' })) // the short report line stands before the paragraph
    expect(screen.getByText(/at the secondary-creditor level/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Show only this entity' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Show entity and institutions' }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Show only this entity' }))
    expect(screen.getByText(/Institutions financed through it are not included/)).toBeInTheDocument()

    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '55667788',
        reportType: 'DETAILED',
        mainCreditorCui: undefined,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('preserves explicit secondary aggregated report type and toggles to detailed', () => {
    renderAnalysisPage({
      languageQuery: 'en',
      state: {
        reportType: 'SECONDARY_AGGREGATED',
      },
    })

    expect(useEntityDetailsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reportType: 'SECONDARY_AGGREGATED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reportType: 'SECONDARY_AGGREGATED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(
      screen.getByRole('button', { name: 'Show only this entity' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Show only this entity' }))

    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportType: 'DETAILED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(
      screen.getByRole('button', { name: 'Show secondary-creditor report' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Show secondary-creditor report' }),
    )

    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportType: 'SECONDARY_AGGREGATED',
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('leads back from the detailed report to the one the institution itself makes', () => {
    useEntityDetailsMock.mockReturnValue({
      data: { ...detailedEntityDetails, default_report_type: 'DETAILED', entity_report_type: 'SECONDARY_AGGREGATED', entity_type: 'public_order', is_uat: false, parents: [] },
      isLoading: false, isError: false, error: null, refetch: vi.fn(),
    })
    renderAnalysisPage({ entityCui: '55667788', languageQuery: 'en', pageVariant: 'entities', hasExplicitReportType: true, state: { reportType: 'DETAILED' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show secondary-creditor report' }))
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(expect.objectContaining({ reportType: 'SECONDARY_AGGREGATED' }), expect.anything())
  })

  it('uses the secondary aggregate option after loading an explicit detailed URL', async () => {
    const parentMainCreditor = {
      cui: '4265841',
      name: 'Ministerul Justiției',
    }

    useEntityDetailsMock.mockImplementation(
      ({ reportType }: { reportType?: string }) => ({
        data: {
          ...(reportType === 'DETAILED' ? detailedEntityDetails : entityDetails),
          default_report_type:
            reportType === 'DETAILED'
              ? 'DETAILED'
              : 'SECONDARY_AGGREGATED',
          entity_type: 'secondary_creditor',
          is_uat: false,
          parents: [parentMainCreditor],
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }),
    )

    renderAnalysisPage({
      entityCui: '55667788',
      languageQuery: 'en',
      pageVariant: 'entities',
      hasExplicitReportType: true,
      state: {
        reportType: 'DETAILED',
      },
      ssrLoaderPayload: {
        entitySeoSnapshot: {
          defaultReportType: 'SECONDARY_AGGREGATED',
          entityType: 'secondary_creditor',
        },
      },
    })

    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '55667788',
        reportType: 'DETAILED',
        mainCreditorCui: undefined,
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(
      screen.getByRole('button', { name: 'Show secondary-creditor report' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Show secondary-creditor report' }),
    )

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Show only this entity' }),
      ).toBeInTheDocument()
      expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          cui: '55667788',
          reportType: 'SECONDARY_AGGREGATED',
          mainCreditorCui: undefined,
        }),
        {
          ssrPlaceholder: undefined,
        },
      )
    })
  })

  it('localizes the main page buttons and map preview labels for english', async () => {
    renderAnalysisPage({
      languageQuery: 'en',
    })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Read more' })).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Show only city hall spending' }),
      ).toBeInTheDocument()
      expect(
        screen.getAllByRole('button', { name: 'Show per capita' }),
      ).toHaveLength(1)
      expect(screen.getAllByRole('button', { name: 'Show revenue' })).toHaveLength(2)
      expect(
        screen.getByRole('button', { name: 'Show where the money was spent' }),
      ).toBeInTheDocument()
      expect(
        screen.getByText(
          /^How the money was spent$/,
        ),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Show extra options' }),
      ).toBeInTheDocument()
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapNameOverride: 'Expenses by UAT (2025)',
      })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Show extra options' }))

    expect(
      screen.getByRole('button', { name: 'Show city hall administrative spending' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Reset filters' }),
    ).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Show per capita' })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Show revenue' })).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Expense type: All' }),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Show map preview options' }),
    )

    expect(screen.getByRole('button', { name: 'Expenses' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Revenue' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Show revenue' })).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Budget balance' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Local taxes and fees' }),
    ).toBeInTheDocument()
  })

  it('localizes the population geojson series unit for english previews', async () => {
    renderAnalysisPage({
      languageQuery: 'en',
      state: {
        mapPreviewKey: 'income',
      },
    })

    await waitFor(() => {
      const latestPreviewProps = getLatestPublicPreviewCardProps()
      const mapStateDefinition = latestPreviewProps.mapStateDefinition as {
        series: Array<{ type: string; label?: string; unit?: string }>
      }
      const populationSeries = mapStateDefinition.series.find(
        (series) => series.type === 'geojson-dataset-series',
      )

      expect(populationSeries).toMatchObject({
        label: 'Population',
        unit: 'inhabitants',
      })
    })
  })

  it('queries subordinate cards through the redesign ranking adapter', async () => {
    renderAnalysisPage({
      entityCui: '12345678',
      state: {
        selectedYear: 2024,
      },
    })

    await waitFor(() => {
      expect(fetchEntityAnalyticsMock).toHaveBeenCalledWith({
        entityCui: '12345678',
        reportPeriod: {
          type: 'YEAR',
          selection: {
            interval: {
              start: '2024',
              end: '2024',
            },
          },
        },
        normalizationOptions: {
          currency: 'RON',
          inflation_adjusted: false,
        },
      })
    })

    const subordinateQueryOptions = useQueryMock.mock.calls.find(([options]) => options.queryKey?.[0] === 'challenge-entity-subordinates')?.[0]
    expect(subordinateQueryOptions?.queryKey).toEqual([
      'challenge-entity-subordinates',
      '12345678',
      {
        type: 'YEAR',
        selection: {
          interval: {
            start: '2024',
            end: '2024',
          },
        },
      },
      'RON',
      false,
    ])
  })

  it('uses subordinate annual per-capita values without borrowing the parent population', () => {
    useQueryMock.mockImplementation((options: any) => ({
      data: options.queryKey?.[0] === 'challenge-entity-subordinates'
        ? createSubordinateRankingConnection([
          {...subordinateRankingNodes[0]!, per_capita_amount: 123.45},
          {...subordinateRankingNodes[1]!, per_capita_amount: null},
        ]) : undefined,
      isLoading:false, isFetching:false, isError:false, error:null, refetch:vi.fn(),
    }))
    renderAnalysisPage({state:{normalization:'per_capita'}})
    expect(screen.getByRole('link',{name:/Liceul Teoretic Avram Iancu/})).toHaveTextContent('123.45')
    expect(screen.getByRole('link',{name:/Teatrul Municipal/})).toHaveTextContent('N/A')
  })

  it('uses the bounded redesign result count for the subordinate badge', () => {
    useQueryMock.mockImplementation((options: any) => {
      if (options?.enabled !== false) {
        void options?.queryFn?.()
      }

      return {
        data: createSubordinateRankingConnection(subordinateRankingNodes),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }
    })

    renderAnalysisPage()

    expect(screen.getByText('2 instituții')).toBeInTheDocument()
  })

  it('updates the selected year when the trends chart requests a different year', async () => {
    renderAnalysisPage()

    fireEvent.click(screen.getByRole('button', { name: 'Select 2024' }))

    await waitFor(() => {
      expect(screen.getByTestId('financial-summary')).toHaveTextContent(
        '2024',
      )
    })

    expect(screen.getByTestId('financial-trends')).toHaveTextContent(
      '12345678:false:false:2024:YEAR:Q1:01',
    )
    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '12345678',
        reportPeriod: {
          type: 'YEAR',
          selection: {
            interval: {
              start: '2024',
              end: '2024',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '12345678',
        reportPeriod: {
          type: 'YEAR',
          selection: {
            interval: {
              start: '2024',
              end: '2024',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('builds monthly report and trend periods from the page state', () => {
    renderAnalysisPage({
      state: {
        periodType: 'MONTH',
        month: '03',
      },
    })

    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportPeriod: {
          type: 'MONTH',
          selection: {
            interval: {
              start: '2025-03',
              end: '2025-03',
            },
          },
        },
        trendPeriod: {
          type: 'MONTH',
          selection: {
            interval: {
              start: '2025-01',
              end: '2025-12',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(getLatestPublicPreviewCardProps()).toMatchObject({
      reportPeriodOverride: {
        type: 'MONTH',
        selection: {
          interval: {
            start: '2025-03',
            end: '2025-03',
          },
        },
      },
      mapNameOverride: 'Cheltuieli UAT (2025-03)',
    })
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('2025-03:MoM')
  })

  it('changes the selected month when the trends chart requests a different month', async () => {
    renderAnalysisPage({
      state: {
        periodType: 'MONTH',
        month: '01',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select month 03' }))

    await waitFor(() => {
      expect(screen.getByTestId('financial-summary')).toHaveTextContent('2025-03')
    })
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('MoM')

    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportPeriod: {
          type: 'MONTH',
          selection: {
            interval: {
              start: '2025-03',
              end: '2025-03',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('preserves the selected quarter when charts request a different year', async () => {
    renderAnalysisPage({
      state: {
        periodType: 'QUARTER',
        quarter: 'Q3',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select 2024' }))

    await waitFor(() => {
      expect(screen.getByTestId('analysis-header')).toHaveTextContent('2024-Q3')
    })

    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportPeriod: {
          type: 'QUARTER',
          selection: {
            interval: {
              start: '2024-Q3',
              end: '2024-Q3',
            },
          },
        },
        trendPeriod: {
          type: 'QUARTER',
          selection: {
            interval: {
              start: '2024-Q1',
              end: '2024-Q4',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
    expect(getLatestPublicPreviewCardProps()).toMatchObject({
      reportPeriodOverride: {
        type: 'QUARTER',
        selection: {
          interval: {
            start: '2024-Q3',
            end: '2024-Q3',
          },
        },
      },
      mapNameOverride: 'Cheltuieli UAT (2024-Q3)',
    })
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('2024-Q3:QoQ')
  })

  it('changes the selected quarter when the trends chart requests a different quarter', async () => {
    renderAnalysisPage({
      state: {
        periodType: 'QUARTER',
        quarter: 'Q1',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select quarter Q2' }))

    await waitFor(() => {
      expect(screen.getByTestId('financial-summary')).toHaveTextContent('2025-Q2')
    })
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('QoQ')

    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportPeriod: {
          type: 'QUARTER',
          selection: {
            interval: {
              start: '2025-Q2',
              end: '2025-Q2',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('updates the selected year when the category evolution chart requests a different year', async () => {
    renderAnalysisPage()

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Select 2023' }),
      ).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Select 2023' }))

    await waitFor(() => {
      expect(screen.getByTestId('category-evolution')).toHaveTextContent('year:2023')
    })

    expect(screen.getByTestId('financial-summary')).toHaveTextContent('2023')
    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        reportPeriod: {
          type: 'YEAR',
          selection: {
            interval: {
              start: '2023',
              end: '2023',
            },
          },
        },
      }),
      {
        ssrPlaceholder: undefined,
      },
    )
  })

  it('passes SSR placeholders through to both blocking data hooks when query params are provided', () => {
    const getQueryDataMock = vi.fn()
      .mockReturnValueOnce(entityDetails)
      .mockReturnValueOnce({
        nodes: lineItems,
        fundingSources: [],
      })

    useQueryClientMock.mockReturnValue({
      prefetchQuery: prefetchQueryMock,
      getQueryData: getQueryDataMock,
    })

    render(
      <ChallengeEntityAnalysisPage
        entityCui="12345678"
        state={DEFAULT_PAGE_STATE}
        initialSettings={{
          currency: 'RON',
          inflationAdjusted: false,
        }}
        ssrEntityDetailsParams={{
          cui: '12345678',
          reportPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2025',
                end: '2025',
              },
            },
          },
          trendPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2016',
                end: '2026',
              },
            },
          },
          reportType: 'PRINCIPAL_AGGREGATED',
          normalization: 'total',
          currency: 'RON',
          inflation_adjusted: false,
          show_period_growth: false,
        }}
        ssrEntityExecutionLineItemsParams={{
          cui: '12345678',
          reportPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2025',
                end: '2025',
              },
            },
          },
          reportType: 'PRINCIPAL_AGGREGATED',
          normalization: 'total',
          currency: 'RON',
          inflation_adjusted: false,
        }}
        onStateChange={vi.fn()}
      />
    )

    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '12345678',
        currency: 'RON',
      }),
      {
        ssrPlaceholder: entityDetails,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '12345678',
        currency: 'RON',
      }),
      {
        ssrPlaceholder: {
          nodes: lineItems,
          fundingSources: [],
        },
      },
    )
  })

  it('prefers SSR placeholder params from the shared loader payload', () => {
    const sharedEntityDetailsParams = {
      cui: '12345678',
      reportPeriod: {
        type: 'YEAR',
        selection: {
          interval: {
            start: '2025',
            end: '2025',
          },
        },
      },
      trendPeriod: {
        type: 'YEAR',
        selection: {
          interval: {
            start: '2016',
            end: '2026',
          },
        },
      },
      reportType: 'PRINCIPAL_AGGREGATED',
      normalization: 'total',
      currency: 'RON',
      inflation_adjusted: false,
      show_period_growth: false,
    } as const
    const sharedEntityExecutionLineItemsParams = {
      cui: '12345678',
      reportPeriod: {
        type: 'YEAR',
        selection: {
          interval: {
            start: '2025',
            end: '2025',
          },
        },
      },
      reportType: 'PRINCIPAL_AGGREGATED',
      normalization: 'total',
      currency: 'RON',
      inflation_adjusted: false,
    } as const
    const getQueryDataMock = vi.fn()
      .mockReturnValueOnce(entityDetails)
      .mockReturnValueOnce({
        nodes: lineItems,
        fundingSources: [],
      })

    useQueryClientMock.mockReturnValue({
      prefetchQuery: prefetchQueryMock,
      getQueryData: getQueryDataMock,
    })

    render(
      <ChallengeEntityAnalysisPage
        entityCui="12345678"
        state={DEFAULT_PAGE_STATE}
        initialSettings={{
          currency: 'RON',
          inflationAdjusted: false,
        }}
        ssrLoaderPayload={{
          ssrEntityDetailsParams: sharedEntityDetailsParams,
          ssrEntityExecutionLineItemsParams:
            sharedEntityExecutionLineItemsParams,
        }}
        ssrEntityDetailsParams={{
          cui: 'legacy-details',
          reportPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2024',
                end: '2024',
              },
            },
          },
          trendPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2015',
                end: '2025',
              },
            },
          },
          normalization: 'per_capita',
          currency: 'EUR',
          inflation_adjusted: true,
          show_period_growth: false,
        }}
        ssrEntityExecutionLineItemsParams={{
          cui: 'legacy-line-items',
          reportPeriod: {
            type: 'YEAR',
            selection: {
              interval: {
                start: '2024',
                end: '2024',
              },
            },
          },
          normalization: 'per_capita',
          currency: 'EUR',
          inflation_adjusted: true,
        }}
        onStateChange={vi.fn()}
      />,
    )

    expect(entityDetailsQueryOptionsMock).toHaveBeenCalledWith(
      sharedEntityDetailsParams,
    )
    expect(entityExecutionLineItemsQueryOptionsMock).toHaveBeenCalledWith(
      sharedEntityExecutionLineItemsParams,
    )
    expect(useEntityDetailsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '12345678',
        currency: 'RON',
      }),
      {
        ssrPlaceholder: entityDetails,
      },
    )
    expect(useEntityExecutionLineItemsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cui: '12345678',
        currency: 'RON',
      }),
      {
        ssrPlaceholder: {
          nodes: lineItems,
          fundingSources: [],
        },
      },
    )
  })

  it('changes the selected quarter when the spending and income chart requests a different quarter', async () => {
    renderAnalysisPage({
      state: {
        periodType: 'QUARTER',
        quarter: 'Q1',
      },
    })

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Select Q2 2025' }),
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select Q2 2025' }))

    await waitFor(() => {
      expect(screen.getByTestId('financial-summary')).toHaveTextContent('2025-Q2')
    })
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('QoQ')
  })

  it('changes the selected month when the spending and income chart requests a different month', async () => {
    renderAnalysisPage({
      state: {
        periodType: 'MONTH',
        month: '01',
      },
    })

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Select 2025-03' }),
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select 2025-03' }))

    await waitFor(() => {
      expect(screen.getByTestId('financial-summary')).toHaveTextContent('2025-03')
    })
    expect(screen.getByTestId('financial-summary')).toHaveTextContent('MoM')
  })

  it('recomputes the preview viewport when the entity changes', async () => {
    useEntityDetailsMock.mockImplementation(
      ({ cui, reportType }: { cui?: string; reportType?: string }) => ({
        data: {
          ...(reportType === 'DETAILED'
            ? detailedEntityDetails
            : entityDetails),
          cui: cui ?? '12345678',
        },
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }),
    )
    getEntityFeatureInfoMock.mockImplementation(
      (entity: { cui?: string }) => {
        if (entity.cui === '87654321') {
          return {
            center: [45.65, 25.61],
            zoom: 7.4,
            featureId: '87654321',
          }
        }

        return {
          center: [46.77, 23.59],
          zoom: 8.1,
          featureId: entity.cui ?? '12345678',
        }
      },
    )

    const { rerender } = render(
      <ChallengeEntityAnalysisPage
        entityCui="12345678"
        state={DEFAULT_PAGE_STATE}
        onStateChange={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapZoomOverride: 8.1,
        mapCenterOverride: [46.77, 23.59],
      })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Pan preview map' }))

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapZoomOverride: 9.6,
        mapCenterOverride: [47.1, 26.2],
      })
    })

    rerender(
      <ChallengeEntityAnalysisPage
        entityCui="87654321"
        state={DEFAULT_PAGE_STATE}
        onStateChange={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(getLatestPublicPreviewCardProps()).toMatchObject({
        mapZoomOverride: 7.4,
        mapCenterOverride: [45.65, 25.61],
      })
    })
  })

  it('shows the selected-period empty state when the subordinate analytics query returns no rows', () => {
    useQueryMock.mockImplementation((options: any) => {
      if (options?.enabled !== false) {
        void options?.queryFn?.()
      }

      return {
        data: createSubordinateRankingConnection([], 0),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      }
    })
    useEntityRelationshipsMock.mockReturnValue({
      data: {
        children: [
          {
            cui: '11111111',
            name: 'Școala Gimnazială Nr. 1',
          },
        ],
        parents: [],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    })

    renderAnalysisPage()

    expect(
      screen.getByText(
        'Nu am găsit cheltuieli raportate pentru instituțiile subordonate în perioada selectată.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/^Top \d+ din /)).not.toBeInTheDocument()
  })
})

function getLatestPublicPreviewCardProps(): Record<string, unknown> {
  const latestCallIndex = mapAnalyticsPublicPreviewCardMock.mock.calls.length - 1
  const latestCall = mapAnalyticsPublicPreviewCardMock.mock.calls[latestCallIndex]?.[0]

  if (!latestCall) {
    throw new Error('Missing public map preview props.')
  }

  return latestCall
}

function getLatestBudgetTreemapProps(): Record<string, any> {
  const latestCallIndex = budgetTreemapMock.mock.calls.length - 1
  const latestCall = budgetTreemapMock.mock.calls[latestCallIndex]?.[0]

  if (!latestCall) {
    throw new Error('Missing budget treemap props.')
  }

  return latestCall
}

function getLatestBudgetItemAnalyticsModalProps(): Record<string, any> {
  const latestCallIndex = budgetItemAnalyticsModalMock.mock.calls.length - 1
  const latestCall = budgetItemAnalyticsModalMock.mock.calls[latestCallIndex]?.[0]

  if (!latestCall) {
    throw new Error('Missing budget item analytics modal props.')
  }

  return latestCall
}

function getLatestGroupedLineItemsProps(): Record<string, any> {
  const latestCallIndex = challengeGroupedLineItemsMock.mock.calls.length - 1
  const latestCall = challengeGroupedLineItemsMock.mock.calls[latestCallIndex]?.[0]

  if (!latestCall) {
    throw new Error('Missing grouped line items props.')
  }

  return latestCall
}

describe('ChallengeEntityAnalysisPage — connected views', () => {
  it('offers „Întreprinderi publice" only with a portfolio and „PNRR" only with projects, before „Contact"', () => {
    connectedPresence.current = { enterprises: false, pnrr: false, audits: false }
    const { unmount } = renderAnalysisPage()
    const header = () => within(screen.getByTestId('analysis-header'))
    expect(header().queryByRole('button', { name: 'Întreprinderi publice' })).not.toBeInTheDocument()
    expect(header().queryByRole('button', { name: 'PNRR' })).not.toBeInTheDocument()
    expect(header().queryByRole('button', { name: 'Rapoarte de audit' })).not.toBeInTheDocument()
    unmount()

    connectedPresence.current = { enterprises: true, pnrr: true, audits: true }
    renderAnalysisPage()
    const labels = header()
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(labels.indexOf('Întreprinderi publice')).toBeGreaterThan(-1)
    expect(labels.indexOf('PNRR')).toBe(labels.indexOf('Întreprinderi publice') + 1)
    expect(labels.indexOf('Rapoarte de audit')).toBe(labels.indexOf('PNRR') + 1)
    expect(labels.indexOf('Contact')).toBe(labels.indexOf('Rapoarte de audit') + 1)
    connectedPresence.current = { enterprises: false, pnrr: false, audits: false }
  })

  it('keeps the audit view selected when opened by a direct link', async () => {
    connectedPresence.current = { enterprises: false, pnrr: false, audits: false }
    renderAnalysisPage({ state: { activeView: 'audit-reports' } })
    expect(within(screen.getByTestId('analysis-header')).getByRole('button', { name: 'Rapoarte de audit' })).toBeInTheDocument()
    expect(await screen.findByTestId('entity-audit-reports-view')).toBeInTheDocument()
  })

  it('lists the view a link opened even before (or without) its data, so the header names it', () => {
    connectedPresence.current = { enterprises: false, pnrr: false, audits: false }
    renderAnalysisPage({ state: { activeView: 'pnrr' } })
    expect(within(screen.getByTestId('analysis-header')).getByRole('button', { name: 'PNRR' })).toBeInTheDocument()
  })

  it('loads the cards for every institution, in the page’s year: any may have purchases (owner, 6 Dec 2026)', () => {
    connectedPresence.current = { enterprises: false, pnrr: false, audits: false }
    renderAnalysisPage()
    expect(screen.getByTestId('entity-connected-cards')).toHaveAttribute('data-year', String(DEFAULT_PAGE_STATE.selectedYear))
  })
})
