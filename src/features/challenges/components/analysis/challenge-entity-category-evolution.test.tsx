import { createHash } from 'node:crypto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExecutionLineItem } from '@/lib/api/entities'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { ChallengeEntityCategoryEvolution } from './challenge-entity-category-evolution'
import type { ChallengeEntityAnalysisPageState } from './challenge-entity-analysis-page'

const useChartDataMock = vi.fn()
const convertToTimeSeriesDataMock = vi.fn()

function buildHref(to: unknown, params?: Record<string, string>) {
  if (typeof to !== 'string') return '#'

  return Object.entries(params ?? {}).reduce(
    (resolvedPath, [key, value]) =>
      resolvedPath.replace(`$${key}`, encodeURIComponent(value)),
    to,
  )
}

// The real module beside the Link: the 100-CUI case measures the link with the router's own search codec.
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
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

vi.mock('@/components/charts/hooks/useChartData', () => ({
  useChartData: (...args: unknown[]) => useChartDataMock(...args),
  convertToTimeSeriesData: (...args: unknown[]) =>
    convertToTimeSeriesDataMock(...args),
}))

vi.mock('@/components/charts/components/chart-renderer/components/ChartRenderer', () => ({
  ChartRenderer: (props: any) => (
    // The real chart's SVG is an "application" named by these ids.
    <div data-testid="category-evolution-chart" role="application" aria-labelledby={props.ariaLabelledBy}>
      {String(props.xAxisMarker)}:{props.chart.series.length}
      <button type="button" onClick={() => props.onXAxisClick?.('2021')}>
        Pick 2021
      </button>
      <button type="button" onClick={() => props.onXAxisClick?.('2021-Q2')}>
        Pick 2021-Q2
      </button>
      <button type="button" onClick={() => props.onXAxisClick?.('2021-03')}>
        Pick 2021-03
      </button>
    </div>
  ),
}))

const lineItems: ExecutionLineItem[] = [
  {
    line_item_id: 'expense-1',
    account_category: 'ch',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '65.02',
      functional_name: 'Învățământ',
    },
    economicClassification: {
      economic_code: '20.01',
      economic_name: 'Bunuri și servicii',
    },
    amount: 5000000,
    ytd_amount: 5000000,
    quarterly_amount: 5000000,
    monthly_amount: 5000000,
  },
  {
    line_item_id: 'expense-2',
    account_category: 'ch',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '67.02',
      functional_name: 'Cultură',
    },
    economicClassification: {
      economic_code: '10.01',
      economic_name: 'Cheltuieli de personal',
    },
    amount: 4000000,
    ytd_amount: 4000000,
    quarterly_amount: 4000000,
    monthly_amount: 4000000,
  },
  {
    line_item_id: 'expense-3',
    account_category: 'ch',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '84.02',
      functional_name: 'Transport',
    },
    economicClassification: {
      economic_code: '58.01',
      economic_name: 'Proiecte',
    },
    amount: 3000000,
    ytd_amount: 3000000,
    quarterly_amount: 3000000,
    monthly_amount: 3000000,
  },
  {
    line_item_id: 'expense-4',
    account_category: 'ch',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '70.02',
      functional_name: 'Locuințe',
    },
    economicClassification: {
      economic_code: '30.01',
      economic_name: 'Dobânzi',
    },
    amount: 2000000,
    ytd_amount: 2000000,
    quarterly_amount: 2000000,
    monthly_amount: 2000000,
  },
  {
    line_item_id: 'expense-5',
    account_category: 'ch',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '54.02',
      functional_name: 'Ordine publică',
    },
    economicClassification: {
      economic_code: '71.01',
      economic_name: 'Active fixe',
    },
    amount: 1000000,
    ytd_amount: 1000000,
    quarterly_amount: 1000000,
    monthly_amount: 1000000,
  },
  {
    line_item_id: 'expense-6',
    account_category: 'ch',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '51.01',
      functional_name: 'Autorități publice',
    },
    economicClassification: {
      economic_code: '59.01',
      economic_name: 'Transferuri',
    },
    amount: 500000,
    ytd_amount: 500000,
    quarterly_amount: 500000,
    monthly_amount: 500000,
  },
  {
    line_item_id: 'income-1',
    account_category: 'vn',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '04.02',
      functional_name: 'Cote defalcate',
    },
    economicClassification: {
      economic_code: '04.02',
      economic_name: 'Impozite',
    },
    amount: 6000000,
    ytd_amount: 6000000,
    quarterly_amount: 6000000,
    monthly_amount: 6000000,
  },
  {
    line_item_id: 'income-2',
    account_category: 'vn',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '07.02',
      functional_name: 'Taxe',
    },
    economicClassification: {
      economic_code: '03.02',
      economic_name: 'Taxe locale',
    },
    amount: 5000000,
    ytd_amount: 5000000,
    quarterly_amount: 5000000,
    monthly_amount: 5000000,
  },
  {
    line_item_id: 'income-3',
    account_category: 'vn',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '11.02',
      functional_name: 'Subvenții',
    },
    economicClassification: {
      economic_code: '11.02',
      economic_name: 'Subvenții',
    },
    amount: 4000000,
    ytd_amount: 4000000,
    quarterly_amount: 4000000,
    monthly_amount: 4000000,
  },
  {
    line_item_id: 'income-4',
    account_category: 'vn',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '16.02',
      functional_name: 'Alte venituri',
    },
    economicClassification: {
      economic_code: '16.02',
      economic_name: 'Alte venituri',
    },
    amount: 3000000,
    ytd_amount: 3000000,
    quarterly_amount: 3000000,
    monthly_amount: 3000000,
  },
  {
    line_item_id: 'income-5',
    account_category: 'vn',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '18.02',
      functional_name: 'Fonduri UE',
    },
    economicClassification: {
      economic_code: '18.02',
      economic_name: 'Fonduri UE',
    },
    amount: 2000000,
    ytd_amount: 2000000,
    quarterly_amount: 2000000,
    monthly_amount: 2000000,
  },
  {
    line_item_id: 'income-6',
    account_category: 'vn',
    funding_source_id: 1,
    functionalClassification: {
      functional_code: '42.02',
      functional_name: 'Transferuri între administrații',
    },
    economicClassification: {
      economic_code: '42.02',
      economic_name: 'Transferuri',
    },
    amount: 9000000,
    ytd_amount: 9000000,
    quarterly_amount: 9000000,
    monthly_amount: 9000000,
  },
]

const DEFAULT_EVOLUTION_STATE = {
  evolutionAccountCategory: 'ch',
  evolutionPrimary: 'fn',
} satisfies Pick<
  ChallengeEntityAnalysisPageState,
  'evolutionAccountCategory' | 'evolutionPrimary'
>

function renderCategoryEvolution(
  props: {
    readonly mainCreditorCui?: string
    readonly reportType?: 'PRINCIPAL_AGGREGATED' | 'DETAILED'
    readonly currentYear?: number
    readonly periodType?: 'YEAR' | 'QUARTER' | 'MONTH'
    readonly selectedQuarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4'
    readonly selectedMonth?: '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10' | '11' | '12'
    readonly currency?: 'RON' | 'EUR' | 'USD'
    readonly inflationAdjusted?: boolean
    readonly state?: Partial<
      Pick<
        ChallengeEntityAnalysisPageState,
        'evolutionAccountCategory' | 'evolutionPrimary'
      >
    >
    readonly onYearChange?: (year: number) => void
    readonly onSelectPeriod?: (label: string) => void
  } = {},
) {
  function TestHarness() {
    const [state, setState] = useState({
      ...DEFAULT_EVOLUTION_STATE,
      ...props.state,
    })

    return (
      <ChallengeEntityCategoryEvolution
        locale="ro"
        entityCui="12345678"
        mainCreditorCui={props.mainCreditorCui}
        lineItems={lineItems}
        currentYear={props.currentYear ?? 2025}
        reportType={props.reportType ?? 'PRINCIPAL_AGGREGATED'}
        periodType={props.periodType ?? 'YEAR'}
        trendPeriod={{
          type: props.periodType ?? 'YEAR',
          selection: {
            interval: {
              start:
                props.periodType === 'QUARTER'
                  ? '2025-Q1'
                  : props.periodType === 'MONTH'
                    ? '2025-01'
                    : '2000',
              end:
                props.periodType === 'QUARTER'
                  ? '2025-Q4'
                  : props.periodType === 'MONTH'
                    ? '2025-12'
                    : '2025',
            },
          },
        }}
        queryNormalizationOptions={{
          normalization: 'total',
          currency: props.currency ?? 'RON',
          inflation_adjusted: props.inflationAdjusted ?? false,
          show_period_growth: false,
        }}
        displayNormalizationOptions={{
          normalization: 'total',
          currency: props.currency ?? 'RON',
          inflation_adjusted: props.inflationAdjusted ?? false,
          show_period_growth: false,
        }}
        accountCategory={state.evolutionAccountCategory}
        primary={state.evolutionPrimary}
        onStateChange={(patch) =>
          setState((previousState) => ({
            ...previousState,
            ...patch,
          }))
        }
        onYearChange={props.onYearChange ?? vi.fn()}
        onSelectPeriod={props.onSelectPeriod}
        selectedQuarter={props.selectedQuarter}
        selectedMonth={props.selectedMonth}
      />
    )
  }

  return render(<TestHarness />)
}

describe('ChallengeEntityCategoryEvolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    useChartDataMock.mockReturnValue({
      dataSeriesMap: new Map([['series-1', { data: [] }]]),
      isLoadingData: false,
      dataError: null,
    })
    convertToTimeSeriesDataMock.mockReturnValue({
      data: [
        { x: '2023', seriesValues: {} },
        { x: '2024', seriesValues: {} },
        { x: '2025', seriesValues: {} },
      ],
      unitMap: new Map(),
    })
  })

  it('explains missing reference periods even when category evolution has no points', () => {
    useChartDataMock.mockReturnValue({ dataSeriesMap: new Map([['series-1', { data: [], missingPeriods: ['2023'] }]]), isLoadingData: false, dataError: null })
    convertToTimeSeriesDataMock.mockReturnValue({ data: [], unitMap: new Map() })
    renderCategoryEvolution()
    expect(screen.getByRole('status')).toHaveTextContent('Some periods are unavailable')
  })

  it('builds a clean top-5 expense functional chart and chart-page link by default', () => {
    renderCategoryEvolution()

    expect(screen.getByText('Evoluția Cheltuielilor')).toBeInTheDocument()
    expect(
      screen.getByText('Top 5 categorii funcționale pentru anul selectat'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('category-evolution-chart')).toHaveTextContent(
      '2025:5',
    )

    const chartLink = screen.getByRole('link', {
      name: 'Deschide în pagina de grafice',
    })
    expect(chartLink).toHaveAttribute('href', expect.stringMatching(/^\/charts\//))

    const searchState = JSON.parse(chartLink.getAttribute('data-search') ?? '{}')
    const functionalPrefixes = searchState.chart.series.map(
      (series: any) => series.filter.functional_prefixes?.[0],
    )

    expect(searchState.chart.config.chartType).toBe('line')
    expect(searchState.chart.series).toHaveLength(5)
    expect(functionalPrefixes).toEqual(['65', '67', '84', '70', '54'])
    expect(
      searchState.chart.series.every(
        (series: any) =>
          series.filter.account_category === 'ch' &&
          series.filter.report_type ===
            'Executie bugetara agregata la nivel de ordonator principal',
      ),
    ).toBe(true)
  })

  it('names the chart by its card title and subtitle (QA SEO-039)', () => {
    renderCategoryEvolution()

    expect(
      screen.getByRole('application', {
        name: 'Evoluția Cheltuielilor Top 5 categorii funcționale pentru anul selectat',
      }),
    ).toBe(screen.getByTestId('category-evolution-chart'))
  })

  it('switches to economic expense top categories', async () => {
    renderCategoryEvolution()

    fireEvent.click(
      screen.getByRole('button', { name: 'Show top economic categories' }),
    )

    await waitFor(() => {
      expect(
        screen.getByText('Top 5 categorii economice pentru anul selectat'),
      ).toBeInTheDocument()
    })

    const chartLink = screen.getByRole('link', {
      name: 'Deschide în pagina de grafice',
    })
    const searchState = JSON.parse(chartLink.getAttribute('data-search') ?? '{}')
    const economicPrefixes = searchState.chart.series.map(
      (series: any) => series.filter.economic_prefixes?.[0],
    )

    expect(economicPrefixes).toEqual(['20', '10', '58', '30', '71'])
  })

  it('switches to income, hides the economic toggle, and keeps only the top 5 functional revenue series', async () => {
    renderCategoryEvolution({
      reportType: 'DETAILED',
      currency: 'EUR',
      inflationAdjusted: true,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Show revenue' }))

    await waitFor(() => {
      expect(screen.getByText('Evoluția Veniturilor')).toBeInTheDocument()
    })

    expect(
      screen.queryByRole('button', { name: /Show top (economic|functional) categories/ }),
    ).not.toBeInTheDocument()

    const chartLink = screen.getByRole('link', {
      name: 'Deschide în pagina de grafice',
    })
    const searchState = JSON.parse(chartLink.getAttribute('data-search') ?? '{}')
    const functionalPrefixes = searchState.chart.series.map(
      (series: any) => series.filter.functional_prefixes?.[0],
    )

    expect(functionalPrefixes).toEqual(['42', '04', '07', '11', '16'])
    expect(
      searchState.chart.series.every(
        (series: any) =>
          series.filter.account_category === 'vn' &&
          series.filter.report_type === 'Executie bugetara detaliata' &&
          series.filter.currency === 'EUR' &&
          series.filter.inflation_adjusted === true,
      ),
    ).toBe(true)
    expect(
      screen.queryByText('Deschide în pagina de grafice'),
    ).not.toBeInTheDocument()
  })

  it('changes the shared year when the user clicks a year in the chart', () => {
    const onYearChange = vi.fn()

    renderCategoryEvolution({ onYearChange })

    fireEvent.click(screen.getByRole('button', { name: 'Pick 2021' }))

    expect(onYearChange).toHaveBeenCalledWith(2021)
  })

  it('keeps the chart and its period while new rows and series load', () => {
    const onPeriodChange = vi.fn()
    const props = {
      locale: 'en',
      entityCui: '12345678',
      reportType: 'DETAILED',
      periodType: 'YEAR',
      trendPeriod: { type: 'YEAR', selection: { interval: { start: '2021', end: '2026' } } },
      queryNormalizationOptions: { normalization: 'total', currency: 'RON' },
      displayNormalizationOptions: { normalization: 'total', currency: 'RON' },
      accountCategory: 'ch',
      primary: 'fn',
      onPeriodChange,
      onStateChange: vi.fn(),
    } as const
    const oldPeriod = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } } as const
    const nextPeriod = { type: 'YEAR', selection: { interval: { start: '2021', end: '2021' } } } as const
    const view = render(<ChallengeEntityCategoryEvolution {...props} currentYear={2025} reportPeriod={oldPeriod} lineItems={lineItems} />)
    const chart = screen.getByTestId('category-evolution-chart')
    fireEvent.click(screen.getByRole('button', { name: 'Pick 2021' }))
    expect(onPeriodChange).toHaveBeenCalledWith({ selectedYear: 2021 })

    useChartDataMock.mockReturnValue({ dataSeriesMap: undefined, isLoadingData: true, dataError: null })
    view.rerender(<ChallengeEntityCategoryEvolution {...props} currentYear={2021} reportPeriod={nextPeriod} lineItems={undefined} />)
    expect(screen.getByTestId('category-evolution-chart')).toBe(chart)
    expect(chart).toHaveTextContent('2025:5')
    expect(chart.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText(/categories for the selected year · 2025/)).toBeVisible()

    view.rerender(<ChallengeEntityCategoryEvolution {...props} currentYear={2021} reportPeriod={nextPeriod} lineItems={lineItems} />)
    expect(screen.getByTestId('category-evolution-chart')).toBe(chart)
    expect(chart).toHaveTextContent('2025:5')

    useChartDataMock.mockReturnValue({ dataSeriesMap: new Map([['series-1', { data: [] }]]), isLoadingData: false, dataError: null })
    view.rerender(<ChallengeEntityCategoryEvolution {...props} currentYear={2021} reportPeriod={nextPeriod} lineItems={lineItems} />)
    expect(screen.getByTestId('category-evolution-chart')).toBe(chart)
    expect(chart).toHaveTextContent('2021:5')
    expect(screen.getByText(/categories for the selected year · 2021/)).toBeVisible()
  })

  it('changes the shared quarter when the user clicks a quarter in the chart', () => {
    const onSelectPeriod = vi.fn()

    renderCategoryEvolution({
      periodType: 'QUARTER',
      selectedQuarter: 'Q3',
      onSelectPeriod,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Pick 2021-Q2' }))

    expect(onSelectPeriod).toHaveBeenCalledWith('Q2')
    expect(screen.getByTestId('category-evolution-chart')).toHaveTextContent(
      '2025-Q3:5',
    )
  })

  it('changes the shared month when the user clicks a month in the chart', () => {
    const onSelectPeriod = vi.fn()

    renderCategoryEvolution({
      periodType: 'MONTH',
      selectedMonth: '04',
      onSelectPeriod,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Pick 2021-03' }))

    expect(onSelectPeriod).toHaveBeenCalledWith('03')
    expect(screen.getByTestId('category-evolution-chart')).toHaveTextContent(
      '2025-04:5',
    )
  })
})


it('preserves the main creditor in every category evolution series', () => {
  renderCategoryEvolution({ mainCreditorCui: '4305857' })
  const { chart } = useChartDataMock.mock.lastCall?.[0] ?? {}
  expect(chart.series.length).toBeGreaterThan(0)
  for (const series of chart.series) {
    expect(series.filter.main_creditor_cui).toBe('4305857')
    expect(series.filter.entity_cuis).toEqual(['12345678'])
  }
})

describe('ChallengeEntityCategoryEvolution for a list of CUIs (the group page)', () => {
  // The series stamp `new Date()` into the link; an ISO string keeps the clock fixed (no epoch literal).
  const NOW = new Date('2026-12-05T12:00:00.000Z')
  // The link and the series as they were before the list prop existed (recorded at 86ab783ac): absent prop = today.
  const SINGLE_ENTITY_LINK_SHA256 = '124f2fe9033e402e8bf65a60902d87b8c35f29f527ccb505880c81274e616386'
  const SINGLE_ENTITY_CHART_SHA256 = '00ebeeb3291954e764a05497ab6c71b55142f2a0c14e3649da44adc4d0da2e26'
  const BUCHAREST = '4267117'
  const PAIR = ['4204038', '4267117'] as const
  const period = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } } as const

  type Props = ComponentProps<typeof ChallengeEntityCategoryEvolution>
  const baseProps: Props = {
    locale: 'ro',
    entityCui: BUCHAREST,
    lineItems,
    reportPeriod: period,
    currentYear: 2025,
    reportType: 'PRINCIPAL_AGGREGATED',
    periodType: 'YEAR',
    trendPeriod: { type: 'YEAR', selection: { interval: { start: '2016', end: '2026' } } },
    queryNormalizationOptions: { normalization: 'total', currency: 'RON', inflation_adjusted: false, show_period_growth: false },
    displayNormalizationOptions: { normalization: 'total', currency: 'RON', inflation_adjusted: false, show_period_growth: false },
    accountCategory: 'ch',
    primary: 'fn',
    onStateChange: () => {},
  }

  const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
  const linkSearch = () => screen.getByRole('link', { name: 'Deschide în pagina de grafice' }).getAttribute('data-search') ?? ''
  const requestedChart = () => JSON.stringify(useChartDataMock.mock.lastCall?.[0]?.chart)
  const seriesFilters = (search: string): readonly Record<string, unknown>[] =>
    (JSON.parse(search) as { chart: { series: { filter: Record<string, unknown> }[] } }).chart.series.map((series) => series.filter)

  // The chart's default colour is drawn at random (generateRandomColor): fixed here, as the clock is.
  let random: { mockRestore: () => void } | undefined

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    random = vi.spyOn(Math, 'random').mockReturnValue(0.25)
    useChartDataMock.mockReturnValue({ dataSeriesMap: new Map([['series-1', { data: [] }]]), isLoadingData: false, dataError: null })
    convertToTimeSeriesDataMock.mockReturnValue({ data: [{ x: '2025', seriesValues: {} }], unitMap: new Map() })
  })

  afterEach(() => {
    random?.mockRestore()
    vi.useRealTimers()
  })

  it('without the list sends the one CUI and today’s series and link, byte for byte', () => {
    render(<ChallengeEntityCategoryEvolution {...baseProps} />)

    for (const filter of seriesFilters(linkSearch())) expect(filter.entity_cuis).toEqual([BUCHAREST])
    expect(useChartDataMock.mock.lastCall?.[0]?.chart.series.every((series: { filter: { entity_cuis: string[] } }) => series.filter.entity_cuis.join() === BUCHAREST)).toBe(true)
    expect(sha256(linkSearch())).toBe(SINGLE_ENTITY_LINK_SHA256)
    expect(sha256(requestedChart())).toBe(SINGLE_ENTITY_CHART_SHA256)
  })

  it('treats an empty list as no list', () => {
    const single = render(<ChallengeEntityCategoryEvolution {...baseProps} />)
    const singleLink = linkSearch()
    const singleChart = requestedChart()
    single.unmount()

    render(<ChallengeEntityCategoryEvolution {...baseProps} entityCuis={[]} />)

    expect(linkSearch()).toBe(singleLink)
    expect(requestedChart()).toBe(singleChart)
  })

  it('reads every CUI of the list, in the series and in the chart page link', () => {
    render(<ChallengeEntityCategoryEvolution {...baseProps} entityCui={PAIR[0]} entityCuis={PAIR} />)

    const filters = seriesFilters(linkSearch())
    expect(filters).toHaveLength(5)
    for (const filter of filters) {
      expect(filter.entity_cuis).toEqual([...PAIR])
      expect(filter.report_type).toBe('Executie bugetara agregata la nivel de ordonator principal')
      expect(filter).not.toHaveProperty('main_creditor_cui')
    }
    expect(useChartDataMock.mock.lastCall?.[0]?.chart.series.map((series: { filter: { entity_cuis: string[] } }) => series.filter.entity_cuis)).toEqual(Array(5).fill([...PAIR]))
  })

  it('keeps the chart of the same scope while loading, and never another list’s', () => {
    const view = render(<ChallengeEntityCategoryEvolution {...baseProps} />)
    const chart = screen.getByTestId('category-evolution-chart')

    // The same scope (an empty list is no list): the chart stays, dimmed.
    useChartDataMock.mockReturnValue({ dataSeriesMap: undefined, isLoadingData: true, dataError: null })
    view.rerender(<ChallengeEntityCategoryEvolution {...baseProps} entityCuis={[]} />)
    expect(screen.getByTestId('category-evolution-chart')).toBe(chart)
    expect(chart.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')

    // A list is another scope, even when its first CUI is the entity's: no chart of the single entity is kept.
    view.rerender(<ChallengeEntityCategoryEvolution {...baseProps} entityCuis={[BUCHAREST, '4204038']} />)
    expect(screen.queryByTestId('category-evolution-chart')).not.toBeInTheDocument()
    expect(screen.getByText('Loading chart data…')).toBeInTheDocument()
  })

  it('keeps the chart page link for 100 CUIs well under 8,000 characters', () => {
    // Made-up eight-digit codes, spread out so that they compress as real lists do.
    const cuis = Array.from({ length: 100 }, (_, index) => String(10_000_000 + ((index * 7_919_993 + 1_234_567) % 89_999_999)))
    expect(new Set(cuis).size).toBe(100)

    render(<ChallengeEntityCategoryEvolution {...baseProps} entityCui={cuis[0] ?? ''} entityCuis={cuis} />)

    const search = JSON.parse(linkSearch()) as Record<string, unknown> & { chart: { id: string; series: { filter: { entity_cuis: string[] } }[] } }
    for (const series of search.chart.series) expect(series.filter.entity_cuis).toEqual(cuis)
    const href = `/charts/${encodeURIComponent(search.chart.id)}${stringifyAppSearch(search)}`
    expect(href).toMatch(/[?&]z=v1\./)
    // 1,728 characters on 5 Dec 2026 (five series of the 100 codes, compressed under z).
    expect(href.length).toBeLessThan(2_500)
  })
})
