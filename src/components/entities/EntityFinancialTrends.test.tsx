/**
 * EntityFinancialTrends Component Tests
 *
 * This file tests the EntityFinancialTrends component which displays
 * financial trend charts with income, expense, and balance data.
 *
 * Pattern: Chart Component Testing
 * - Mock Recharts components
 * - Mock TanStack Router (useParams, Link)
 * - Mock useMediaQuery hook
 * - Test rendering states
 * - Test normalization controls
 * - Test growth toggle
 * - Test loading state
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@/test/test-utils'
import { EntityFinancialTrends } from './EntityFinancialTrends'
import { isPartialYear } from './partial-year'
import type { AnalyticsSeries } from '@/schemas/charts'
import type { NormalizationOptions } from '@/lib/normalization'

// ============================================================================
// MOCKS
// ============================================================================

vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: () => {}, inView: true }) }))

// Mock Lingui
vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

// The message with its values in place, as Lingui's source text would read.
vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => String.raw({ raw: strings }, ...values),
  msg: (strings: TemplateStringsArray, ...values: unknown[]) => String.raw({ raw: strings }, ...values),
}))

// Mock TanStack Router
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: any) => (
    <a href={to} data-testid="router-link" {...props}>
      {children}
    </a>
  ),
}))

// Mock useMediaQuery
vi.mock('@/hooks/use-media-query', () => ({
  useMediaQuery: () => false, // Default to desktop
}))

// Mock buildEntityIncomeExpenseChartLink
vi.mock('@/lib/chart-links', () => ({
  buildEntityIncomeExpenseChartLink: (cui: string) => ({
    to: `/charts/income-expense-${cui}`,
    params: { chartId: `income-expense-${cui}` },
    search: {},
  }),
}))

// Mock NormalizationModeSelect
vi.mock('@/components/normalization/normalization-mode-select', () => ({
  NormalizationModeSelect: ({
    value,
    onChange,
  }: {
    value: string
    onChange: (value: string) => void
  }) => (
    <select
      data-testid="normalization-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="total">Total</option>
      <option value="per_capita">Per Capita</option>
      <option value="percent_gdp">% of GDP</option>
    </select>
  ),
}))

// Mock EntityFinancialTrendsSkeleton
vi.mock('./EntityFinancialTrendsSkeleton', () => ({
  EntityFinancialTrendsSkeleton: () => (
    <div data-testid="financial-trends-skeleton">Loading...</div>
  ),
}))

// Mock yValueFormatter
vi.mock('../charts/components/chart-renderer/utils', () => ({
  yValueFormatter: (value: number, unit: string) => `${value} ${unit}`,
}))

// Mock normalization utilities
vi.mock('@/lib/normalization', () => ({
  normalizeNormalizationOptions: (opts: NormalizationOptions) => ({
    normalization: opts.normalization || 'total',
    currency: opts.currency || 'RON',
    show_period_growth: opts.show_period_growth || false,
    inflation_adjusted: opts.inflation_adjusted || false,
  }),
}))

// The real unit label (the one builder every money value uses), the rest simplified.
vi.mock('@/lib/utils', async (importOriginal) => ({
  formatNumber: (value: number | null | undefined) => String(value ?? ''),
  getNormalizationUnit: (await importOriginal<typeof import('@/lib/utils')>()).getNormalizationUnit,
  cn: (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' '),
}))

// Mock Recharts - simplified for testing. The chart's data reaches the axis and the tooltip through a context,
// so the x-axis draws its tick for each label and the tooltip its content for the last one.
vi.mock('recharts', async () => {
  const React = await import('react')
  const ChartData = React.createContext<readonly { label: string }[]>([])
  return {
    ResponsiveContainer: ({ children }: any) => (
      <div data-testid="responsive-container">{children}</div>
    ),
    ComposedChart: ({ children, data, onClick, onMouseMove, 'aria-labelledby': labelledBy }: any) => (
      <div
        data-testid="composed-chart"
        aria-labelledby={labelledBy}
        data-points={data?.length}
        data-values={JSON.stringify(data)}
        onClick={() => onClick?.({ activeLabel: '2024' })}
        onMouseMove={() => onMouseMove?.({ activeLabel: '2023' })}
      >
        <ChartData.Provider value={data ?? []}>{children}</ChartData.Provider>
      </div>
    ),
    Bar: ({ dataKey, name, children }: any) => (
      <div data-testid={`bar-${dataKey}`} data-name={name}>{children}</div>
    ),
    Cell: ({ strokeDasharray }: any) => <span data-testid="cell" data-dash={strokeDasharray ?? ''} />,
    Line: ({ dataKey, name }: any) => (
      <div data-testid={`line-${dataKey}`} data-name={name} />
    ),
    XAxis: function XAxis({ tick, height }: any) {
      const data = React.useContext(ChartData)
      return (
        <svg data-testid="x-axis" data-height={height}>
          {React.isValidElement(tick)
            ? data.map((point) => (
                <g key={point.label} data-testid={`tick-${point.label}`}>
                  {React.cloneElement(tick as React.ReactElement<any>, { payload: { value: point.label }, x: 0, y: 0 })}
                </g>
              ))
            : null}
        </svg>
      )
    },
    YAxis: ({ tick }: any) => (
      <svg data-testid="y-axis">
        {React.isValidElement(tick) ? React.cloneElement(tick as React.ReactElement<any>, { payload: { value: 5 }, x: 0, y: 0 }) : null}
      </svg>
    ),
    CartesianGrid: () => <div data-testid="cartesian-grid" />,
    Tooltip: function Tooltip({ content }: any) {
      const data = React.useContext(ChartData)
      const last = data[data.length - 1]
      return (
        <div data-testid="tooltip">
          {React.isValidElement(content) && last
            ? React.cloneElement(content as React.ReactElement<any>, { active: true, label: last.label, payload: [{ name: 'Income', value: 1, color: '#000', dataKey: 'income' }] })
            : null}
        </div>
      )
    },
    Legend: () => <div data-testid="legend" />,
    ReferenceLine: ({ x, y }: any) => (
      <div data-testid="reference-line" data-x={x} data-y={y} />
    ),
    LabelList: () => null,
  }
})

// ============================================================================
// TEST DATA FACTORIES
// ============================================================================

const createMockTrendSeries = (
  type: 'income' | 'expense' | 'balance',
  overrides: Partial<AnalyticsSeries> = {}
): AnalyticsSeries => ({
  seriesId: `${type}-series`,
  xAxis: { name: 'Year', type: 'STRING', unit: '' },
  yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
  data: [
    { x: '2022', y: type === 'income' ? 1000000 : type === 'expense' ? 900000 : 100000 },
    { x: '2023', y: type === 'income' ? 1100000 : type === 'expense' ? 950000 : 150000 },
    { x: '2024', y: type === 'income' ? 1200000 : type === 'expense' ? 1000000 : 200000 },
  ],
  ...overrides,
})

const createDefaultNormalizationOptions = (
  overrides: Partial<NormalizationOptions> = {}
): NormalizationOptions => ({
  normalization: 'total',
  currency: 'RON',
  show_period_growth: false,
  inflation_adjusted: false,
  ...overrides,
})

// ============================================================================
// TESTS
// ============================================================================

describe('EntityFinancialTrends', () => {
  const mockOnNormalizationChange = vi.fn()
  const mockOnYearChange = vi.fn()
  const mockOnPrefetchPeriod = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('renders card with title', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          expenseTrend={createMockTrendSeries('expense')}
          balanceTrend={createMockTrendSeries('balance')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(screen.getByText('Financial Trends')).toBeInTheDocument()
    })

    it('carries the chart\'s data table inside its own card, under the chart', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          expenseTrend={createMockTrendSeries('expense')}
          balanceTrend={createMockTrendSeries('balance')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
        />
      )

      const summary = screen.getByText('Vezi datele graficului')
      expect(screen.getByTestId('entity-financial-trends-card')).toContainElement(summary)
    })

    it('renders external link to chart editor', () => {
      render(
        <EntityFinancialTrends
          entityCui="entity-123"
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(screen.getByLabelText('Open in chart editor')).toBeInTheDocument()
    })

    it('hides challenge-only controls when requested', () => {
      render(
        <EntityFinancialTrends
          entityCui="entity-123"
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          showControls={false}
          showChartEditorLink={false}
        />
      )

      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
      expect(screen.queryByTestId('normalization-select')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Open in chart editor')).not.toBeInTheDocument()
    })

    it('renders chart components when data available', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          expenseTrend={createMockTrendSeries('expense')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )
      expect(await screen.findByTestId('composed-chart')).toBeInTheDocument()
      expect(screen.getByTestId('bar-income')).toBeInTheDocument()
      expect(screen.getByTestId('bar-expense')).toBeInTheDocument()
    })

    it('renders balance line chart', async () => {
      render(
        <EntityFinancialTrends
          balanceTrend={createMockTrendSeries('balance')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )
      await screen.findByTestId('composed-chart')

      expect(screen.getByTestId('line-balance')).toBeInTheDocument()
    })
  })

  describe('loading state', () => {
    it('renders skeleton when loading', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          isLoading={true}
        />
      )

      expect(screen.getByTestId('financial-trends-skeleton')).toBeInTheDocument()
    })

    it('does not render chart when loading', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          isLoading={true}
        />
      )

      expect(screen.queryByTestId('composed-chart')).not.toBeInTheDocument()
    })
  })

  describe('empty state', () => {
    it('shows no data message when no trends available', () => {
      render(
        <EntityFinancialTrends
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(
        screen.getByText('No data available to display financial evolution.')
      ).toBeInTheDocument()
    })

    it('does not render chart when no data', () => {
      render(
        <EntityFinancialTrends
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(screen.queryByTestId('composed-chart')).not.toBeInTheDocument()
    })
  })

  describe('growth toggle', () => {
    it('renders growth toggle checkbox', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(screen.getByText('Show growth (%)')).toBeInTheDocument()
    })

    it('calls onNormalizationChange when growth toggle is clicked', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      const checkbox = screen.getByRole('checkbox')
      fireEvent.click(checkbox)

      expect(mockOnNormalizationChange).toHaveBeenCalledWith(
        expect.objectContaining({
          show_period_growth: true,
        })
      )
    })

    it('checkbox reflects current state', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions({ show_period_growth: true })}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      const checkbox = screen.getByRole('checkbox')
      expect(checkbox).toBeChecked()
    })
  })

  describe('normalization select', () => {
    it('renders normalization mode select', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(screen.getByTestId('normalization-select')).toBeInTheDocument()
    })

    it('calls onNormalizationChange when normalization changes', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      const select = screen.getByTestId('normalization-select')
      fireEvent.change(select, { target: { value: 'per_capita' } })

      expect(mockOnNormalizationChange).toHaveBeenCalledWith(
        expect.objectContaining({
          normalization: 'per_capita',
        })
      )
    })
  })

  describe('chart interactions', () => {
    it('uses the new hover callback even when chart data is unchanged', async () => {
      const props = {
        currentYear: 2024,
        entityName: 'Test Entity',
        incomeTrend: createMockTrendSeries('income'),
        normalizationOptions: createDefaultNormalizationOptions(),
      }
      const nextPrefetch = vi.fn()
      const view = render(<EntityFinancialTrends {...props} onPrefetchPeriod={mockOnPrefetchPeriod} />)
      await screen.findByTestId('composed-chart')
      const chart = screen.getByTestId('composed-chart')
      fireEvent.mouseMove(chart)
      view.rerender(<EntityFinancialTrends {...props} onPrefetchPeriod={nextPrefetch} />)
      fireEvent.mouseMove(chart)
      expect(mockOnPrefetchPeriod).toHaveBeenCalledExactlyOnceWith('2023')
      expect(nextPrefetch).toHaveBeenCalledExactlyOnceWith('2023')
    })

    it('calls onYearChange when chart is clicked in YEAR mode', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          onYearChange={mockOnYearChange}
          periodType="YEAR"
        />
      )
      const chart = await screen.findByTestId('composed-chart')
      fireEvent.click(chart)

      expect(mockOnYearChange).toHaveBeenCalledWith(2024)
    })

    it('calls onPrefetchPeriod on chart hover', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          onPrefetchPeriod={mockOnPrefetchPeriod}
          periodType="YEAR"
        />
      )
      const chart = await screen.findByTestId('composed-chart')
      fireEvent.mouseMove(chart)

      expect(mockOnPrefetchPeriod).toHaveBeenCalledWith('2023')
    })
  })

  describe('reference lines', () => {
    it('renders reference line for current year in YEAR mode', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          periodType="YEAR"
        />
      )
      await screen.findByTestId('composed-chart')

      const referenceLines = screen.getAllByTestId('reference-line')
      const yearLine = referenceLines.find((el) => el.getAttribute('data-x') === '2024')
      expect(yearLine).toBeInTheDocument()
    })

    it('renders reference line at y=0', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )
      await screen.findByTestId('composed-chart')

      const referenceLines = screen.getAllByTestId('reference-line')
      const zeroLine = referenceLines.find((el) => el.getAttribute('data-y') === '0')
      expect(zeroLine).toBeInTheDocument()
    })
  })

  describe('period types', () => {
    it('accepts QUARTER period type', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          periodType="QUARTER"
          selectedQuarter="Q2"
        />
      )
      expect(await screen.findByTestId('composed-chart')).toBeInTheDocument()
    })

    it('accepts MONTH period type', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          periodType="MONTH"
          selectedMonth="06"
        />
      )
      expect(await screen.findByTestId('composed-chart')).toBeInTheDocument()
    })
  })

  describe('allowPerCapita prop', () => {
    it('passes allowPerCapita to NormalizationModeSelect', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
          allowPerCapita={true}
        />
      )

      // Component renders without error
      expect(screen.getByTestId('normalization-select')).toBeInTheDocument()
    })
  })

  describe('data merging', () => {
    it('renders correct number of data points', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          expenseTrend={createMockTrendSeries('expense')}
          balanceTrend={createMockTrendSeries('balance')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )
      const chart = await screen.findByTestId('composed-chart')
      expect(chart).toHaveAttribute('data-points', '3')
    })
  })

  describe('accessibility', () => {
    it('external link button has aria-label', () => {
      render(
        <EntityFinancialTrends
          entityCui="entity-123"
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      expect(screen.getByLabelText('Open in chart editor')).toBeInTheDocument()
    })

    it('names the chart by its title (its surface is role="application")', async () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )
      await screen.findByTestId('composed-chart')

      const id = screen.getByTestId('composed-chart').getAttribute('aria-labelledby')
      expect(id).toBeTruthy()
      expect(document.getElementById(id ?? '')).toHaveTextContent('Financial Trends')
    })

    it('growth checkbox has associated label', () => {
      render(
        <EntityFinancialTrends
          incomeTrend={createMockTrendSeries('income')}
          currentYear={2024}
          entityName="Test Entity"
          normalizationOptions={createDefaultNormalizationOptions()}
          onNormalizationChange={mockOnNormalizationChange}
        />
      )

      const checkbox = screen.getByRole('checkbox')
      expect(checkbox).toHaveAttribute('id', 'entity-growth-toggle')
    })
  })
})


describe('financial trend availability', () => {
  const props = { currentYear: 2024, entityName: 'Test', normalizationOptions: createDefaultNormalizationOptions() };
  it('keeps explicit gaps, preserves real zero and takes labels from all series', async () => {
    render(<EntityFinancialTrends {...props}
      incomeTrend={createMockTrendSeries('income', {data: [{x:'2024-06',y:0}, {x:'2024-09',y:10}], missingPeriods:['2024-07','2024-08']})}
      expenseTrend={createMockTrendSeries('expense', {data: [{x:'2024-09',y:5}, {x:'2024-10',y:8}], missingPeriods:['2024-07','2024-08']})}
    />);
    await screen.findByTestId('composed-chart')
    expect(JSON.parse(screen.getByTestId('composed-chart').getAttribute('data-values') ?? '[]')).toEqual([
      {label:'2024-06',income:0,expense:null,balance:null},
      {label:'2024-07',income:null,expense:null,balance:null},
      {label:'2024-08',income:null,expense:null,balance:null},
      {label:'2024-09',income:10,expense:5,balance:null},
      {label:'2024-10',income:null,expense:8,balance:null},
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('Some periods are unavailable');
  });
  it('preserves the first point when labels repeat', async () => {
    render(<EntityFinancialTrends {...props}
      incomeTrend={createMockTrendSeries('income', {
        data: [{ x: '2024', y: 0 }, { x: '2024', y: 50 }],
      })}
    />);
    await screen.findByTestId('composed-chart')
    expect(JSON.parse(screen.getByTestId('composed-chart').getAttribute('data-values') ?? '[]')).toEqual([
      { label: '2024', income: 0, expense: null, balance: null },
    ]);
  });
  it('updates when only coverage changes and shows a notice for an all-gap series', async () => {
    const series=createMockTrendSeries('income', {data:[{x:'2024',y:0}],missingPeriods:[]});
    const {rerender}=render(<EntityFinancialTrends {...props} incomeTrend={series}/>);
    await screen.findByTestId('composed-chart')
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<EntityFinancialTrends {...props} incomeTrend={{...series, missingPeriods:['2024']}}/>);
    expect(screen.getByRole('status')).toHaveTextContent('Some periods are unavailable');
    expect(screen.getByTestId('composed-chart').getAttribute('data-values')).toContain('"income":null');
    rerender(<EntityFinancialTrends {...props} incomeTrend={{...series,data:[], missingPeriods:['2024']}}/>);
    expect(screen.getByRole('status')).toHaveTextContent('Some periods are unavailable');
    expect(screen.queryByTestId('composed-chart')).not.toBeInTheDocument();
  });
});

// A year not yet over holds only the months reported so far (root, owner, 28 November 2026).
describe('a year not yet over', () => {
  const props = { currentYear: 2026, entityName: 'Test', normalizationOptions: createDefaultNormalizationOptions() }
  const years = (type: 'income' | 'expense', labels: readonly string[]) =>
    createMockTrendSeries(type, { data: labels.map((x, index) => ({ x, y: 100 + index })) })
  const dashes = (bar: string) => Array.from(screen.getByTestId(bar).querySelectorAll('[data-testid="cell"]')).map((cell) => cell.getAttribute('data-dash'))
  // The tick's lines, as drawn (one <tspan> a line).
  const tickLines = (label: string) => Array.from(screen.getByTestId(`tick-${label}`).querySelectorAll('tspan')).map((line) => line.textContent)

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-28T12:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is the calendar year and any later one, in the year view only', () => {
    expect(isPartialYear('2026', 'YEAR')).toBe(true)
    expect(isPartialYear('2027', 'YEAR')).toBe(true)
    expect(isPartialYear('2025', 'YEAR')).toBe(false)
    expect(isPartialYear('2026', 'QUARTER')).toBe(false)
    expect(isPartialYear('2026-11', 'MONTH')).toBe(false)
    expect(isPartialYear('2026-Q4', 'YEAR')).toBe(false)
    // The year just ended is whole again from 1 January (no month is known to say otherwise).
    expect(isPartialYear('2026', 'YEAR', new Date('2027-01-01T00:00:00Z'))).toBe(false)
  })

  it('follows the data when it names the newest complete year, not the calendar', () => {
    const january = new Date('2027-01-15T00:00:00Z')
    // December 2026 not loaded yet: 2026 stays partial in January, which the calendar alone would call whole.
    expect(isPartialYear('2026', 'YEAR', january, 2025)).toBe(true)
    expect(isPartialYear('2025', 'YEAR', january, 2025)).toBe(false)
    expect(isPartialYear('2027', 'YEAR', january, 2025)).toBe(true)
    // Once its twelve months are in, the year is whole.
    expect(isPartialYear('2026', 'YEAR', january, 2026)).toBe(false)
    // Only year views; without the data's year, the calendar's rule.
    expect(isPartialYear('2026', 'QUARTER', january, 2025)).toBe(false)
    expect(isPartialYear('2026', 'YEAR', january, null)).toBe(false)
  })

  it('marks the year after the newest complete one when the page passes it', async () => {
    vi.setSystemTime(new Date('2027-01-15T12:00:00Z'))
    const chartProps = { ...props, currentYear: 2027, incomeTrend: years('income', ['2025', '2026']), expenseTrend: years('expense', ['2025', '2026']) }
    const { rerender } = render(<EntityFinancialTrends {...chartProps} latestCompleteYear={2025} />)
    await screen.findByTestId('composed-chart')
    expect(tickLines('2026')).toEqual(['2026', '(parțial)'])
    expect(tickLines('2025')).toEqual(['2025'])

    // Only the year changes (December's reports loaded): the memoised chart redraws, 2026 is whole.
    rerender(<EntityFinancialTrends {...chartProps} latestCompleteYear={2026} />)
    expect(tickLines('2026')).toEqual(['2026'])
  })

  it('says „(parțial)” under its tick and in the tooltip, and dashes its bars', async () => {
    render(<EntityFinancialTrends {...props} incomeTrend={years('income', ['2024', '2025', '2026'])} expenseTrend={years('expense', ['2024', '2025', '2026'])} />)
    await screen.findByTestId('composed-chart')
    expect(tickLines('2026')).toEqual(['2026', '(parțial)'])
    expect(tickLines('2025')).toEqual(['2025'])
    // Recharts reads the tick's font size from the default tick's class to decide which ticks fit.
    expect(screen.getByTestId('tick-2026').querySelector('text')).toHaveClass('recharts-cartesian-axis-tick-value')
    expect(screen.getByTestId('x-axis')).toHaveAttribute('data-height', '44')
    expect(screen.getByTestId('tooltip')).toHaveTextContent('Year: 2026 (parțial)')
    expect(dashes('bar-income')).toEqual(['', '', '5 3'])
    expect(dashes('bar-expense')).toEqual(['', '', '5 3'])
  })

  it('leaves whole years and the quarter and month views as they were', async () => {
    const views = [
      { periodType: 'YEAR', labels: ['2023', '2024', '2025'] },
      { periodType: 'QUARTER', labels: ['2026-Q1', '2026-Q2', '2026-Q3'] },
      { periodType: 'MONTH', labels: ['2026-09', '2026-10', '2026-11'] },
    ] as const
    for (const { periodType, labels } of views) {
      const { unmount } = render(<EntityFinancialTrends {...props} periodType={periodType} incomeTrend={years('income', labels)} />)
      await screen.findByTestId('composed-chart')
      for (const label of labels) expect(tickLines(label)).toEqual([label])
      expect(screen.getByTestId('x-axis')).toHaveAttribute('data-height', '30')
      expect(screen.queryByText(/parțial/)).not.toBeInTheDocument()
      expect(dashes('bar-income')).toEqual(['', '', ''])
      unmount()
    }
  })

  it('is whole again from 1 January, in the bars, the tick and the tooltip alike', async () => {
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'))
    render(<EntityFinancialTrends {...props} incomeTrend={years('income', ['2024', '2025', '2026'])} />)
    await screen.findByTestId('composed-chart')
    expect(tickLines('2026')).toEqual(['2026'])
    expect(dashes('bar-income')).toEqual(['', '', ''])
    expect(screen.getByTestId('tooltip')).toHaveTextContent(/^Year: 2026/)
    expect(screen.queryByText(/parțial/)).not.toBeInTheDocument()
  })
})

describe('the evolution axis unit', () => {
  const props = {
    incomeTrend: createMockTrendSeries('income'),
    expenseTrend: createMockTrendSeries('expense'),
    balanceTrend: createMockTrendSeries('balance'),
    currentYear: 2024,
    entityName: 'Test Entity',
  }

  it('names real values and the API base year, on the axis and in the tooltip', async () => {
    render(<EntityFinancialTrends {...props} normalizationOptions={createDefaultNormalizationOptions({ inflation_adjusted: true })} realBaseYear={2025} />)
    await screen.findByTestId('composed-chart')
    expect(screen.getByTestId('y-axis')).toHaveTextContent('RON (real 2025)')
    expect(screen.getByTestId('tooltip')).toHaveTextContent('1 RON (real 2025)')
  })

  it('says plain RON for nominal values', async () => {
    render(<EntityFinancialTrends {...props} normalizationOptions={createDefaultNormalizationOptions()} realBaseYear={2025} />)
    await screen.findByTestId('composed-chart')
    expect(screen.getByTestId('y-axis')).toHaveTextContent(/RON$/)
    expect(screen.getByTestId('y-axis')).not.toHaveTextContent('real')
  })

  it('updates the unit when the base year arrives later with the same points (the memo sees it)', async () => {
    const options = createDefaultNormalizationOptions({ inflation_adjusted: true })
    const { rerender } = render(<EntityFinancialTrends {...props} normalizationOptions={options} realBaseYear={null} />)
    await screen.findByTestId('composed-chart')
    expect(screen.getByTestId('y-axis')).toHaveTextContent(/RON \(real\)$/)
    rerender(<EntityFinancialTrends {...props} normalizationOptions={options} realBaseYear={2025} />)
    expect(screen.getByTestId('y-axis')).toHaveTextContent('RON (real 2025)')
    expect(screen.getByTestId('tooltip')).toHaveTextContent('RON (real 2025)')
  })

  it('keeps per capita and EUR in the real unit', async () => {
    render(<EntityFinancialTrends {...props} normalizationOptions={createDefaultNormalizationOptions({ inflation_adjusted: true, normalization: 'per_capita', currency: 'EUR' })} realBaseYear={2025} />)
    await screen.findByTestId('composed-chart')
    expect(screen.getByTestId('y-axis')).toHaveTextContent('EUR/capita (real 2025)')
  })
})
