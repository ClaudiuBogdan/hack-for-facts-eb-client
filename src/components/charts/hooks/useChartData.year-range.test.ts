import { describe, expect, it } from 'vitest'
import { calculateAllSeriesData } from '@/lib/chart-calculation-utils'
import { ChartSchema, type AnalyticsSeries, type Chart, type InsSeriesConfiguration, type Series } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import { convertToAggregatedData, convertToTimeSeriesData } from './useChartData'

/**
 * A total-per-series chart (bars, disc, treemap, sankey) adds the points inside the chart's year range.
 * It used to add every year a series returned: Cluj-Napoca's public authorities read 1.56 bn lei on a chart
 * whose range was 2025 alone, where 2025 is 172 mil. lei.
 */

const STYLE = { color: '#123456', showDataLabels: false }

/** A budget series as a chart stores it: its years come from the API, it has no period of its own here. */
function budget(id: string): Series {
  return { id, type: 'line-items-aggregated-yearly', enabled: true, label: id, unit: 'RON', config: STYLE, createdAt: '', updatedAt: '', filter: { account_category: 'ch' } }
}

function ins(id: string, period?: InsSeriesConfiguration['period']): InsSeriesConfiguration {
  return {
    id,
    type: 'ins-series',
    enabled: true,
    label: id,
    unit: 'pers.',
    config: STYLE,
    createdAt: '',
    updatedAt: '',
    datasetCode: 'TEST',
    aggregation: 'sum',
    hasValue: true,
    ...(period ? { period } : {}),
  }
}

function served(id: string, points: Record<string, number>, extra: Partial<AnalyticsSeries> = {}): AnalyticsSeries {
  return {
    seriesId: id,
    xAxis: { name: 'Period', type: 'STRING', unit: 'year' },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: Object.entries(points).map(([x, y]) => ({ x, y })),
    ...extra,
  }
}

function totalsChart(series: Series[], config: Partial<Chart['config']> = {}): Chart {
  const base = createDefaultChart()
  return { ...base, series, config: { ...base.config, chartType: 'bar-aggr', ...config } }
}

type Totals = ReturnType<typeof convertToAggregatedData>
const totals = (result: Totals) => result.data.map((point) => [point.id, point.value])
const warningTypes = (result: Totals, seriesId: string) => result.validation.warnings.filter((warning) => warning.seriesId === seriesId).map((warning) => warning.type)

/** The two totals are the ones measured on dev (1,560 mil. over all years, 172 mil. in 2025); the split over the earlier years is made up. */
const AUTHORITIES = { '2016': 96, '2017': 108, '2018': 121, '2019': 139, '2020': 148, '2021': 157, '2022': 171, '2023': 214, '2024': 234, '2025': 172 }
const only = (start: number, end = start) => ({ yearRange: { start, end } })

describe('the year range of a total-per-series chart', () => {
  it('adds only the years inside the chart range', () => {
    const result = convertToAggregatedData(new Map([['authorities', served('authorities', AUTHORITIES)]]), totalsChart([budget('authorities')], only(2025)))
    expect(totals(result)).toEqual([['authorities', 172]])
  })

  it('adds every returned year when the chart has no range', () => {
    const result = convertToAggregatedData(new Map([['authorities', served('authorities', AUTHORITIES)]]), totalsChart([budget('authorities')]))
    expect(totals(result)).toEqual([['authorities', 1560]])
  })

  it('stays open on the side that has no bound', () => {
    const map = new Map([['authorities', served('authorities', AUTHORITIES)]])
    expect(totals(convertToAggregatedData(map, totalsChart([budget('authorities')], { yearRange: { start: 2024 } })))).toEqual([['authorities', 234 + 172]])
    expect(totals(convertToAggregatedData(map, totalsChart([budget('authorities')], { yearRange: { end: 2017 } })))).toEqual([['authorities', 96 + 108]])
  })

  it('counts monthly points by their year', () => {
    const monthly = served('m', { '2024-12': 5, '2025-01': 1, '2025-02': 2 }, { xAxis: { name: 'Period', type: 'STRING', unit: 'month' } })
    expect(totals(convertToAggregatedData(new Map([['m', monthly]]), totalsChart([budget('m')], only(2025))))).toEqual([['m', 3]])
  })

  it('counts quarterly points by their year', () => {
    const quarterly = served('q', { '2024-Q4': 7, '2025-Q1': 1, '2025-Q2': 3 }, { xAxis: { name: 'Period', type: 'STRING', unit: 'quarter' } })
    expect(totals(convertToAggregatedData(new Map([['q', quarterly]]), totalsChart([budget('q')], only(2025))))).toEqual([['q', 4]])
  })

  it('applies a series own period and the chart range together', () => {
    const series = ins('population', { type: 'YEAR', selection: { interval: { start: '2023', end: '2025' } } })
    const data = served('population', { '2022': 1, '2023': 2, '2024': 4, '2025': 8, '2026': 16 })
    expect(totals(convertToAggregatedData(new Map([['population', data]]), totalsChart([series], only(2025, 2026))))).toEqual([['population', 8]])
  })

  it('does not withhold a total for a gap outside the range', () => {
    const result = convertToAggregatedData(new Map([['a', served('a', { '2024': 5, '2025': 9 }, { missingPeriods: ['2020'] })]]), totalsChart([budget('a')], only(2025)))
    expect(totals(result)).toEqual([['a', 9]])
    expect(warningTypes(result, 'a')).toEqual([])
  })

  it('still withholds a total for a gap inside the range', () => {
    const result = convertToAggregatedData(new Map([['a', served('a', { '2024': 5 }, { missingPeriods: ['2025'] })]]), totalsChart([budget('a')], only(2024, 2025)))
    expect(totals(result)).toEqual([])
    expect(warningTypes(result, 'a')).toEqual(['missing_data'])
  })

  it('leaves out a series with nothing inside the range and says so, instead of drawing 0', () => {
    const map = new Map([
      ['old', served('old', { '2020': 5 })],
      ['new', served('new', { '2025': 9 })],
    ])
    const result = convertToAggregatedData(map, totalsChart([budget('old'), budget('new')], only(2025)))
    expect(totals(result)).toEqual([['new', 9]])
    expect(warningTypes(result, 'old')).toEqual(['missing_data'])
  })

  it('says so when an INS series has nothing inside the range', () => {
    const result = convertToAggregatedData(new Map([['population', served('population', { '2020': 10 })]]), totalsChart([ins('population')], only(2025)))
    expect(totals(result)).toEqual([])
    expect(warningTypes(result, 'population')).toEqual(['missing_data'])
  })

  it('says so when an INS series has only gaps, all outside the range', () => {
    const result = convertToAggregatedData(new Map([['population', served('population', {}, { missingPeriods: ['2024'] })]]), totalsChart([ins('population')], only(2025)))
    expect(totals(result)).toEqual([])
    expect(warningTypes(result, 'population')).toEqual(['missing_data'])
  })

  it('shows the gap of an INS series with no points as unavailable when it lies inside the range', () => {
    const result = convertToAggregatedData(new Map([['population', served('population', {}, { missingPeriods: ['2024'] })]]), totalsChart([ins('population')], only(2024)))
    expect(totals(result)).toEqual([])
    expect(warningTypes(result, 'population')).toEqual(['missing_data'])
  })

  it('counts a quarter written in lower case by its year', () => {
    const result = convertToAggregatedData(new Map([['q', served('q', { '2024-q4': 7, '2025-Q1': 2 })]]), totalsChart([budget('q')], only(2025)))
    expect(totals(result)).toEqual([['q', 2]])
  })

  it('counts a dated point by the year it starts with', () => {
    const result = convertToAggregatedData(new Map([['d', served('d', { '2024-12-31': 5, '2025-01-15': 2 })]]), totalsChart([budget('d')], only(2025)))
    expect(totals(result)).toEqual([['d', 2]])
  })

  it('keeps a point whose label is not a period: the range cannot judge it', () => {
    const result = convertToAggregatedData(new Map([['c', served('c', { Total: 6 })]]), totalsChart([budget('c')], only(2025)))
    expect(totals(result)).toEqual([['c', 6]])
  })

  it('has no default cutoff: an open start bound reaches years before 2016', () => {
    const result = convertToAggregatedData(new Map([['a', served('a', { '2010': 3, '2025': 4 })]]), totalsChart([budget('a')], { yearRange: { end: 2025 } }))
    expect(totals(result)).toEqual([['a', 7]])
  })

  it('leaves out, and says so, a series whose own period holds none of its points, even with no chart range', () => {
    // Before this change such a series was drawn as 0.
    const own = { ...budget('a'), period: { type: 'YEAR', selection: { dates: ['2025'] } } } as Series
    const result = convertToAggregatedData(new Map([['a', served('a', { '2024': 5 })]]), totalsChart([own]))
    expect(totals(result)).toEqual([])
    expect(warningTypes(result, 'a')).toEqual(['missing_data'])
  })

  it('keeps the zero total of a budget series that returned no rows at all', () => {
    const map = new Map([
      ['empty', served('empty', {})],
      ['new', served('new', { '2025': 9 })],
    ])
    const result = convertToAggregatedData(map, totalsChart([budget('empty'), budget('new')], only(2025)))
    expect(totals(result)).toEqual([
      ['empty', 0],
      ['new', 9],
    ])
  })

  it('measures relative values against the first series over the same range', () => {
    const map = new Map([
      ['base', served('base', { '2024': 50, '2025': 100 })],
      ['part', served('part', { '2024': 10, '2025': 25 })],
    ])
    const result = convertToAggregatedData(map, totalsChart([budget('base'), budget('part')], { ...only(2025), showRelativeValues: true }))
    expect(totals(result)).toEqual([
      ['base', 100],
      ['part', 25],
    ])
  })

  it('gives no percentage when the base series has nothing inside the range', () => {
    const map = new Map([
      ['base', served('base', { '2024': 50 })],
      ['part', served('part', { '2025': 25 })],
    ])
    const result = convertToAggregatedData(map, totalsChart([budget('base'), budget('part')], { ...only(2025), showRelativeValues: true }))
    expect(totals(result)).toEqual([])
    expect(warningTypes(result, 'base')).toEqual(['missing_data'])
    expect(warningTypes(result, 'part')).toEqual(['missing_data'])
  })

  it('totals a constant once per year of the range', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 7, config: STYLE, createdAt: '', updatedAt: '' }
    const { dataSeriesMap } = calculateAllSeriesData([constant], new Map())
    expect(totals(convertToAggregatedData(dataSeriesMap, totalsChart([constant], only(2024, 2025))))).toEqual([['k', 14]])
  })

  it('totals a constant over a range before 2016: the constant spans the chart’s range', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 7, config: STYLE, createdAt: '', updatedAt: '' }
    const chart = totalsChart([constant], only(2010))
    const { dataSeriesMap } = calculateAllSeriesData([constant], new Map(), { yearRange: chart.config.yearRange })
    expect(totals(convertToAggregatedData(dataSeriesMap, chart))).toEqual([['k', 7]])
  })

  it('keeps a constant the base of relative values over a range before 2016', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 10, config: STYLE, createdAt: '', updatedAt: '' }
    const chart = totalsChart([constant, budget('a')], { ...only(2010), showRelativeValues: true })
    const { dataSeriesMap } = calculateAllSeriesData(chart.series, new Map([['a', served('a', { '2010': 5 })]]), { yearRange: chart.config.yearRange })
    expect(totals(convertToAggregatedData(dataSeriesMap, chart))).toEqual([['k', 100], ['a', 50]])
  })

  it('spans a constant from the open start bound’s default, up to the end bound', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 1, config: STYLE, createdAt: '', updatedAt: '' }
    const years = (yearRange: Chart['config']['yearRange']) => calculateAllSeriesData([constant], new Map(), { yearRange }).dataSeriesMap.get('k')?.data.map((point) => point.x)
    expect(years({ end: 2018 })).toEqual(['2016', '2017', '2018'])
    expect(years({ end: 2012 })).toEqual(['2012'])
    expect(years({ start: 2024 })).toEqual(['2024', '2025', '2026'])
    // No range: 2016–2026, as before.
    expect(years(undefined)).toHaveLength(11)
  })

  it('spans a constant with no range over the years the other series hold', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 1, config: STYLE, createdAt: '', updatedAt: '' }
    const population = served('p', { '1992': 3, '1993': 4, '1994': 5 })
    const points = calculateAllSeriesData([constant, budget('p')], new Map([['p', population]]), {}).dataSeriesMap.get('k')?.data
    expect(points?.map((point) => point.x)).toEqual(['1992', '1993', '1994'])
  })

  it('keeps a calculation of an INS series and a constant when the chart shows fewer years than it reads', () => {
    // The INS series covers 2016–2026; the chart shows 2025. A constant cut to 2025 left the strict calculation
    // without an operand in 2016 and dropped it whole.
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: false, label: 'k', unit: 'RON', value: 2, config: STYLE, createdAt: '', updatedAt: '' }
    const product: Series = { id: 'c', type: 'aggregated-series-calculation', enabled: true, label: 'c', unit: 'RON', calculation: { op: 'multiply', args: ['a', 'k'] }, config: STYLE, createdAt: '', updatedAt: '' }
    const years = Object.fromEntries(Array.from({ length: 11 }, (_, index) => [String(2016 + index), 10]))
    const { dataSeriesMap } = calculateAllSeriesData([ins('a'), constant, product], new Map([['a', served('a', years, { missingPeriods: [] })]]), { yearRange: { start: 2025, end: 2025 } })
    expect(dataSeriesMap.get('c')?.data.find((point) => point.x === '2025')?.y).toBe(20)
  })

  it('keeps an INS calculation over a constant when another series reaches a year the INS series lacks', () => {
    // Inside a strict calculation a constant series is a number, like a literal one: it brings no years of its own.
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: false, label: 'k', unit: 'RON', value: 2, config: STYLE, createdAt: '', updatedAt: '' }
    const product: Series = { id: 'c', type: 'aggregated-series-calculation', enabled: true, label: 'c', unit: 'RON', calculation: { op: 'multiply', args: ['a', 'k'] }, config: STYLE, createdAt: '', updatedAt: '' }
    const map = new Map([['a', served('a', { '2024': 10, '2025': 10 }, { missingPeriods: [] })], ['b', served('b', { '2023': 1 })]])
    const { dataSeriesMap } = calculateAllSeriesData([ins('a'), budget('b'), constant, product], map, { yearRange: { start: 2024, end: 2025 } })
    expect(dataSeriesMap.get('c')?.data).toEqual([{ x: '2024', y: 20 }, { x: '2025', y: 20 }])
  })

  it('spans a constant over the years of the series the chart reads, not those of a disabled series nothing reads', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 1, config: STYLE, createdAt: '', updatedAt: '' }
    const unused = { ...budget('old'), enabled: false }
    const map = new Map([['a', served('a', { '2025': 5 })], ['old', served('old', { '1992': 1 })]])
    const points = calculateAllSeriesData([constant, budget('a'), unused], map, {}).dataSeriesMap.get('k')?.data
    expect(points?.map((point) => point.x)).toEqual(['2025'])
  })

  it('takes no year outside 1900–2100 from the data for a constant', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 1, config: STYLE, createdAt: '', updatedAt: '' }
    const own: Series = { id: 'm', type: 'custom-series', enabled: true, label: 'm', unit: 'RON', data: [{ year: 1800, value: 1 }, { year: 2200, value: 1 }], config: STYLE, createdAt: '', updatedAt: '' } as Series
    const points = calculateAllSeriesData([constant, own], new Map(), {}).dataSeriesMap.get('k')?.data ?? []
    // Years outside 1900–2100 are none a chart shows: they do not widen the constant.
    expect(points.every((point) => Number(point.x) >= 1900 && Number(point.x) <= 2100)).toBe(true)
    expect(points.length).toBeLessThanOrEqual(201)
  })

  it('draws a chart whose saved range has a bound outside 1900–2100 as open on that side, as its slider reads it', () => {
    const twoYears = { ...budget('a'), filter: { account_category: 'ch', report_period: { type: 'YEAR', selection: { dates: ['2020', '2025'] } } } } as Series
    const chart = totalsChart([twoYears], { chartType: 'line', yearRange: { start: 2101, end: 2025 } })
    const result = convertToTimeSeriesData(new Map([['a', served('a', { '2020': 1, '2025': 2 })]]), chart)
    expect(result.data.map((row) => row.year ?? row.x ?? row.label)).toHaveLength(2)
  })

  it('reads a range a link could abuse (a billion years) as no range, never as a billion points', () => {
    const constant: Series = { id: 'k', type: 'custom-series-value', enabled: true, label: 'k', unit: 'RON', value: 1, config: STYLE, createdAt: '', updatedAt: '' }
    const points = calculateAllSeriesData([constant], new Map(), { yearRange: { start: -1e9, end: 1e9 } }).dataSeriesMap.get('k')?.data
    expect(points).toHaveLength(11)
  })

  it('spans a calculation of numbers alone over the chart’s range, like a constant', () => {
    const product: Series = { id: 'p', type: 'aggregated-series-calculation', enabled: true, label: 'p', unit: 'RON', calculation: { op: 'multiply', args: [2, 3] }, config: STYLE, createdAt: '', updatedAt: '' }
    const chart = totalsChart([product], only(2010, 2011))
    const { dataSeriesMap } = calculateAllSeriesData([product], new Map(), { yearRange: chart.config.yearRange })
    expect(dataSeriesMap.get('p')?.data).toEqual([{ x: '2010', y: 6 }, { x: '2011', y: 6 }])
    expect(totals(convertToAggregatedData(dataSeriesMap, chart))).toEqual([['p', 12]])
  })
})

describe('a company series with no period of its own, under the chart range', () => {
  /** Turnover 2008–2011 as the mapper returns it: 2009 a gap, 2010 an explicit zero. */
  const turnover: AnalyticsSeries = {
    seriesId: 'co',
    xAxis: { name: 'Fiscal year', type: 'STRING', unit: 'year' },
    yAxis: { name: 'TURNOVER', type: 'FLOAT', unit: 'RON' },
    data: [
      { x: '2008', y: 90 },
      { x: '2010', y: 0 },
      { x: '2011', y: 40 },
    ],
    missingPeriods: ['2009'],
    pointDetails: { '2008': { exact: '90.00' }, '2010': { exact: '0.00' }, '2011': { exact: '40.00' } },
  }
  const read = (start: number, end = start) =>
    convertToAggregatedData(
      new Map([['co', turnover]]),
      ChartSchema.parse({
        id: 'c',
        title: 't',
        config: { chartType: 'bar-aggr', yearRange: { start, end } },
        series: [{ id: 'co', type: 'companies-analytics', label: 'Turnover', metric: 'TURNOVER', release: { id: '7', policy: 'pinned' } }],
      }),
    )

  it('draws the one year of a one-year range, with its exact value', () => {
    expect(read(2011).data.map((point) => [point.id, point.value, point.exact])).toEqual([['co', 40, '40.00']])
  })

  it('refuses a range of several years and names both ways to choose one year', () => {
    const result = read(2010, 2011)
    expect(result.data).toEqual([])
    const refusal = result.validation.warnings.find((warning) => warning.seriesId === 'co')
    expect(refusal?.type).toBe('invalid_aggregated_value')
    expect(refusal?.message).toContain("set this series' period or the chart's year range to one year")
  })

  it('shows a missing year inside a one-year range as unavailable, not as 0', () => {
    const result = read(2009)
    expect(result.data).toEqual([])
    expect(warningTypes(result, 'co')).toEqual(['missing_data'])
  })

  it('says so when a company series has only a gap, outside the range', () => {
    const gapOnly = { ...turnover, data: [], missingPeriods: ['2024'], pointDetails: {} }
    const result = convertToAggregatedData(
      new Map([['co', gapOnly]]),
      ChartSchema.parse({
        id: 'c',
        title: 't',
        config: { chartType: 'bar-aggr', yearRange: { start: 2025, end: 2025 } },
        series: [{ id: 'co', type: 'companies-analytics', label: 'Turnover', metric: 'TURNOVER', release: { id: '7', policy: 'pinned' } }],
      }),
    )
    expect(result.data).toEqual([])
    expect(result.validation.warnings.filter((warning) => warning.seriesId === 'co')).toEqual([
      { type: 'missing_data', seriesId: 'co', message: 'No company reported this figure in the selected years.' },
    ])
  })

  it('says so when the range lies outside the years the series has', () => {
    const result = read(2026)
    expect(result.data).toEqual([])
    expect(result.validation.warnings.filter((warning) => warning.seriesId === 'co')).toEqual([
      { type: 'missing_data', seriesId: 'co', message: 'No company reported this figure in the selected years.' },
    ])
  })
})
