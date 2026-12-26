import { describe, expect, it } from 'vitest'
import { calculateAllSeriesData } from '@/lib/chart-calculation-utils'
import type { AnalyticsSeries, Chart, Series } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import { convertToTimeSeriesData } from './useChartData'

/**
 * A chart over time keeps a place for every period a budget series asks for. The server names a period as missing
 * only when no report exists for it: a year a filter leaves empty is not named, and without its place 2018 and 2020
 * would stand side by side.
 */

type Period = { type: 'YEAR' | 'QUARTER' | 'MONTH'; selection: { interval: { start: string; end: string } } | { dates: string[] } }
const years = (start: number, end: number): Period => ({ type: 'YEAR', selection: { interval: { start: String(start), end: String(end) } } })

function series(id: string, extra: Record<string, unknown>): Series {
  return { id, enabled: true, label: id, unit: 'RON', config: { color: '#123456', showDataLabels: false }, createdAt: '', updatedAt: '', ...extra } as Series
}
const budget = (id: string, period: Period, extra: Record<string, unknown> = {}) =>
  series(id, { type: 'line-items-aggregated-yearly', filter: { account_category: 'ch', report_period: period }, ...extra })

function served(id: string, points: Record<string, number>, missingPeriods: string[] | null = [], unit = 'year'): AnalyticsSeries {
  return {
    seriesId: id,
    xAxis: { name: 'Period', type: 'STRING', unit },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: Object.entries(points).map(([x, y]) => ({ x, y })),
    ...(missingPeriods ? { missingPeriods } : {}),
  }
}

/** What the chart draws, period by period: the value of each series, nothing where it draws nothing. */
function drawn(chartSeries: Series[], answers: AnalyticsSeries[], config: Partial<Chart['config']> = {}) {
  const base = createDefaultChart()
  const chart: Chart = { ...base, series: chartSeries, config: { ...base.config, chartType: 'line', yearRange: undefined, ...config } }
  const { dataSeriesMap } = calculateAllSeriesData(chart.series, new Map(answers.map((answer) => [answer.seriesId, answer])), { yearRange: chart.config.yearRange })
  return convertToTimeSeriesData(dataSeriesMap, chart).data.map(({ year, ...row }) => [year, Object.fromEntries(Object.entries(row).map(([id, point]) => [id, point.value]))])
}

describe('periods a chart asks for and has no figure in', () => {
  it('keeps the place of a year the filter leaves empty, with nothing drawn in it', () => {
    expect(drawn([budget('a', years(2018, 2021))], [served('a', { '2018': 5, '2020': 0, '2021': 7 })])).toEqual([
      [2018, { a: 5 }],
      [2019, {}],
      [2020, { a: 0 }],
      [2021, { a: 7 }],
    ])
  })

  it('draws the same whether the server names the empty year or not, at the ends too', () => {
    const chart = [budget('a', years(2017, 2022))]
    const points = { '2018': 5, '2021': 7 }
    const filtered = drawn(chart, [served('a', points)])
    expect(filtered.map(([year]) => year)).toEqual([2017, 2018, 2019, 2020, 2021, 2022])
    expect(filtered).toEqual(drawn(chart, [served('a', points, ['2017', '2019', '2020', '2022'])]))
  })

  it('leaves a chart without gaps as it is', () => {
    expect(drawn([budget('a', years(2019, 2021))], [served('a', { '2019': 1, '2020': 2, '2021': 3 })])).toEqual([
      [2019, { a: 1 }],
      [2020, { a: 2 }],
      [2021, { a: 3 }],
    ])
  })

  it('opens no place between years chosen one by one', () => {
    const chosen: Period = { type: 'YEAR', selection: { dates: ['2018', '2021', '2023'] } }
    expect(drawn([budget('a', chosen)], [served('a', { '2018': 1, '2023': 3 })])).toEqual([
      [2018, { a: 1 }],
      [2021, {}],
      [2023, { a: 3 }],
    ])
  })

  it('keeps to the year range of the chart', () => {
    expect(drawn([budget('a', years(2016, 2024))], [served('a', { '2018': 1, '2021': 3 })], { yearRange: { start: 2018, end: 2021 } })).toEqual([
      [2018, { a: 1 }],
      [2019, {}],
      [2020, {}],
      [2021, { a: 3 }],
    ])
  })

  it.each([
    ['months', { type: 'MONTH', selection: { interval: { start: '2023-11', end: '2024-02' } } }, 'month', ['2023-11', '2024-02'], ['2023-12', '2024-01']],
    ['quarters', { type: 'QUARTER', selection: { interval: { start: '2023-Q3', end: '2024-Q2' } } }, 'quarter', ['2023-Q3', '2024-Q2'], ['2023-Q4', '2024-Q1']],
  ] as const)('keeps empty %s in order', (_, period, unit, [first, last], [second, third]) => {
    expect(drawn([budget('a', period as unknown as Period)], [served('a', { [first]: 1, [last]: 4 }, [], unit)])).toEqual([
      [first, { a: 1 }],
      [second, {}],
      [third, {}],
      [last, { a: 4 }],
    ])
  })

  it('gives each of several series its own gaps, and no series a 0 in a place opened for an empty period', () => {
    const chart = [budget('a', years(2018, 2022)), budget('b', years(2018, 2022)), series('static', { type: 'static-series', seriesId: 'static' })]
    const answers = [served('a', { '2018': 1, '2021': 4 }), served('b', { '2018': 10, '2019': 20 }, ['2022']), served('static', { '2018': 100, '2021': 400 }, null)]
    expect(drawn(chart, answers)).toEqual([
      [2018, { a: 1, b: 10, static: 100 }],
      // As before this change: a source that names no gaps reads 0 in a place another series' figure or named gap opens.
      [2019, { b: 20, static: 0 }],
      [2020, {}],
      [2021, { a: 4, static: 400 }],
      [2022, { static: 0 }],
    ])
  })

  it('keeps the places of a calculation whose sources are not drawn themselves', () => {
    const chart = [
      budget('income', years(2018, 2021), { enabled: false }),
      budget('spending', years(2018, 2021), { enabled: false }),
      series('balance', { type: 'aggregated-series-calculation', calculation: { op: 'subtract', args: ['income', 'spending'] } }),
    ]
    expect(drawn(chart, [served('income', { '2018': 9, '2020': 5, '2021': 8 }), served('spending', { '2018': 4, '2020': 5 })])).toEqual([
      [2018, { balance: 5 }],
      [2019, {}],
      [2020, { balance: 0 }],
      [2021, {}],
    ])
  })

  it('labels the places of a calculation the way the calculation labels its figures', () => {
    const chart = [
      budget('source', { type: 'MONTH', selection: { interval: { start: '2024-01', end: '2024-03' } } }, { enabled: false }),
      series('double', { type: 'aggregated-series-calculation', calculation: { op: 'multiply', args: ['source', 2] }, config: { color: '#123456', showDataLabels: false, xAxisPrefixToRemove: '2024-' } }),
    ]
    expect(drawn(chart, [served('source', { '2024-01': 1, '2024-03': 3 }, [], 'month')])).toEqual([
      ['01', { double: 2 }],
      ['02', {}],
      ['03', { double: 6 }],
    ])
  })

  it('takes no places from the sources of a calculation that is not drawn', () => {
    const chart = [
      budget('monthly', { type: 'MONTH', selection: { interval: { start: '2024-01', end: '2024-02' } } }),
      budget('yearly', years(2020, 2024), { enabled: false }),
      series('mixed', { type: 'aggregated-series-calculation', calculation: { op: 'divide', args: ['monthly', 'yearly'] } }),
    ]
    const answers = [served('monthly', { '2024-01': 1, '2024-02': 2 }, [], 'month'), served('yearly', { '2020': 5, '2024': 6 })]
    expect(drawn(chart, answers)).toEqual([
      ['2024-01', { monthly: 1 }],
      ['2024-02', { monthly: 2 }],
    ])
  })

  it('keeps its own places when a series was a calculation before', () => {
    // The editor changes only the type: the old calculation stays on the series, read by nothing.
    const changed = budget('changed', years(2019, 2021), { calculation: { op: 'sum', args: ['old'] } })
    const chart = [changed, budget('old', years(2010, 2012), { enabled: false })]
    expect(drawn(chart, [served('changed', { '2019': 1, '2021': 3 }), served('old', { '2010': 5 })])).toEqual([
      [2019, { changed: 1 }],
      [2020, {}],
      [2021, { changed: 3 }],
    ])
  })

  it('takes no places from a disabled series nothing reads', () => {
    const chart = [budget('a', years(2020, 2021)), budget('off', years(2010, 2024), { enabled: false })]
    expect(drawn(chart, [served('a', { '2020': 1, '2021': 2 }), served('off', { '2012': 3 })]).map(([year]) => year)).toEqual([2020, 2021])
  })

  it('strips the prefix a series hides from its labels in the places it keeps empty', () => {
    const month = (id: string, year: string) => budget(id, { type: 'MONTH', selection: { interval: { start: `${year}-01`, end: `${year}-03` } } }, { config: { color: '#123456', showDataLabels: false, xAxisPrefixToRemove: `${year}-` } })
    expect(drawn([month('a', '2023'), month('b', '2024')], [served('a', { '2023-01': 1, '2023-03': 3 }, [], 'month'), served('b', { '2024-01': 10 }, [], 'month')])).toEqual([
      ['01', { a: 1, b: 10 }],
      ['02', {}],
      ['03', { a: 3 }],
    ])
  })
})
