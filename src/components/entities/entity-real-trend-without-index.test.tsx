/**
 * A year with no price index yet, real values on: the page's evolution chart and its table leave the year out
 * entirely (no tick, no row), from the details the API layer builds (`yearsWithoutPriceIndex`).
 */
import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchRedesignEntityDetails } from '@/lib/api/entities-redesign'
import { EntityFinancialTrends } from './EntityFinancialTrends'
import { EntityFinancialTrendsTable } from './EntityFinancialTrendsTable'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => false }))
// The chart draws once in view (PG-004); jsdom has no IntersectionObserver.
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: () => {}, inView: true }) }))

// Recharts, reduced to what decides the ticks: the x-axis draws one tick per point of the chart's data.
vi.mock('recharts', async () => {
  const React = await import('react')
  const ChartData = React.createContext<readonly { label: string }[]>([])
  const Pass = ({ children }: { children?: React.ReactNode }) => <>{children}</>
  return {
    ComposedChart: ({ children, data }: { children: React.ReactNode; data: { label: string }[] }) => (
      <ChartData.Provider value={data}>{children}</ChartData.Provider>
    ),
    XAxis: function XAxis() {
      const data = React.useContext(ChartData)
      return <div data-testid="x-axis">{data.map((point) => <span key={point.label}>{point.label}</span>)}</div>
    },
    YAxis: () => null, CartesianGrid: () => null, Tooltip: () => null, Legend: () => null, ReferenceLine: () => null,
    LabelList: () => null, Cell: () => null, Bar: Pass, Line: () => null,
  }
})
vi.mock('@/components/charts/safe-responsive-container', () => ({
  SafeResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

const metadata = { entity: { cui: '111', organization: { name: 'City' }, territory: null, reference: null, budget: { presence: true, reportType: 'EXECUTION_DETAILED' } } }
const points = [{ periodLabel: '2024', amount: '110' }, { periodLabel: '2025', amount: '120' }]
const nominal = {
  summary: [2024, 2025, 2026].map((year) => ({ mainCreditorCui: '111', year, month: null, quarter: null, totalIncome: '1', totalExpense: '1', budgetBalance: '0' })),
}

describe('the real evolution without a year that has no price index', () => {
  it('draws no tick and writes no row for it', async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce({ totalIncome: points, totalExpense: points, budgetBalance: points })
      .mockResolvedValueOnce({ executionAnalytics: [{ yAxis: { unit: 'RON (real 2025)' } }] })
      .mockResolvedValueOnce(nominal)
    const details = await fetchRedesignEntityDetails({
      cui: '111', normalization: 'total', currency: 'RON', inflation_adjusted: true,
      reportPeriod: { type: 'YEAR', selection: { interval: { start: '2026', end: '2026' } } },
      trendPeriod: { type: 'YEAR', selection: { interval: { start: '2024', end: '2026' } } },
    })
    const options = { normalization: 'total' as const, currency: 'RON' as const, inflation_adjusted: true }
    render(
      <>
        <EntityFinancialTrends incomeTrend={details?.incomeTrend} expenseTrend={details?.expenseTrend} balanceTrend={details?.balanceTrend}
          currentYear={2026} entityName="City" normalizationOptions={options} realBaseYear={details?.cpiBaseYear} />
        <EntityFinancialTrendsTable incomeTrend={details?.incomeTrend} expenseTrend={details?.expenseTrend} balanceTrend={details?.balanceTrend}
          normalizationOptions={options} realBaseYear={details?.cpiBaseYear} now={new Date('2026-12-02')} />
      </>,
    )

    expect(details?.notInflationAdjustedYear).toBe(2026)
    // The chart loads with its section (PG-004): wait for it.
    expect(await screen.findByTestId('x-axis')).toHaveTextContent('20242025')
    const rows = within(screen.getByRole('table')).getAllByRole('row').map((row) => row.textContent ?? '')
    expect(rows.some((row) => row.startsWith('2024'))).toBe(true)
    expect(rows.some((row) => row.startsWith('2026'))).toBe(false)
  })
})
