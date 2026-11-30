import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { insSeriesRuntimeMapper } from '@/lib/ins-chart-series-utils'
import type { AnalyticsSeries, Chart, InsSeriesConfiguration } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import { useChartViewData } from './use-chart-view-data'

/**
 * A period the source does not publish is said on the chart page ("Some periods are unavailable") only when the chart
 * shows that period. A total over 2025 drew 2025's figure and still warned about a gap in 2024.
 */

vi.mock('@/lib/ins-chart-series-utils', () => ({ insSeriesRuntimeMapper: { mapSeries: vi.fn() } }))
const mapper = vi.mocked(insSeriesRuntimeMapper.mapSeries)

function ins(id: string, period?: InsSeriesConfiguration['period']): InsSeriesConfiguration {
  return {
    id,
    type: 'ins-series',
    enabled: true,
    label: id,
    unit: 'pers.',
    config: { color: '#123456', showDataLabels: false },
    createdAt: '',
    updatedAt: '',
    datasetCode: 'TEST',
    aggregation: 'sum',
    hasValue: true,
    ...(period ? { period } : {}),
  }
}

function served(id: string, points: Record<string, number>, missingPeriods: string[], unit = 'year'): AnalyticsSeries {
  return {
    seriesId: id,
    xAxis: { name: 'Period', type: 'STRING', unit },
    yAxis: { name: 'Value', type: 'FLOAT', unit: 'pers.' },
    data: Object.entries(points).map(([x, y]) => ({ x, y })),
    missingPeriods,
  }
}

function chartOf(series: InsSeriesConfiguration, config: Partial<Chart['config']>): Chart {
  const base = createDefaultChart()
  return { ...base, series: [series], config: { ...base.config, ...config } }
}

async function view(chart: Chart, answer: AnalyticsSeries) {
  mapper.mockImplementation(async () => ({ series: answer, warnings: [] }))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const hook = renderHook(() => useChartViewData(chart), { wrapper })
  await waitFor(() => expect(hook.result.current.dataSeriesMap?.has('a')).toBe(true))
  const current = hook.result.current
  return {
    gapWarnings: current.validation.warnings.filter((warning) => warning.type === 'missing_data').length,
    noticeShown: [...(current.coverage?.values() ?? [])].some((series) => (series.missingPeriods?.length ?? 0) > 0),
    totals: current.aggregatedData.map((point) => [point.id, point.value]),
  }
}

const only = (start: number, end = start) => ({ yearRange: { start, end } })

describe('the period-gap notice follows the periods the chart shows', () => {
  beforeEach(() => vi.resetAllMocks())

  it('a total over 2025 does not warn about a gap in 2024', async () => {
    const result = await view(chartOf(ins('a'), { chartType: 'bar-aggr', ...only(2025) }), served('a', { '2025': 9 }, ['2024']))
    expect(result.totals).toEqual([['a', 9]])
    expect(result.gapWarnings).toBe(0)
    expect(result.noticeShown).toBe(false)
  })

  it('a total over 2024–2025 still warns about the gap in 2024, and draws no total', async () => {
    const result = await view(chartOf(ins('a'), { chartType: 'bar-aggr', ...only(2024, 2025) }), served('a', { '2025': 9 }, ['2024']))
    expect(result.totals).toEqual([])
    expect(result.gapWarnings).toBeGreaterThan(0)
    expect(result.noticeShown).toBe(true)
  })

  it('a total narrowed by the series’ own period does not warn about a gap outside it', async () => {
    const own = ins('a', { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } })
    const result = await view(chartOf(own, { chartType: 'bar-aggr', yearRange: undefined }), served('a', { '2025': 9 }, ['2024']))
    expect(result.totals).toEqual([['a', 9]])
    expect(result.gapWarnings).toBe(0)
    expect(result.noticeShown).toBe(false)
  })

  it('a yearly line over 2025 does not warn about a gap in 2024', async () => {
    const result = await view(chartOf(ins('a'), { chartType: 'line', ...only(2025) }), served('a', { '2025': 9 }, ['2024']))
    expect(result.gapWarnings).toBe(0)
    expect(result.noticeShown).toBe(false)
  })

  it('a monthly line ignores the year range, as its drawing does: its gap is still said', async () => {
    const result = await view(chartOf(ins('a'), { chartType: 'line', ...only(2025) }), served('a', { '2025-01': 9 }, ['2024-03'], 'month'))
    expect(result.gapWarnings).toBeGreaterThan(0)
    expect(result.noticeShown).toBe(true)
  })
})
