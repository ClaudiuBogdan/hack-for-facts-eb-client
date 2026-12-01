import { describe, expect, it } from 'vitest'
import type { AnalyticsSeries, Chart, Series } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import { chartYearCoverage } from './chart-year-coverage'

/**
 * Which years of the chart's range a drawn series has no value for. It warned "No data available for 2016-2025.
 * Chart will be empty" on a monthly budget chart that drew 18 months: it counted only plain years.
 */

const STYLE = { color: '#123456', showDataLabels: false }

function budget(id: string, report_period?: unknown, enabled = true): Series {
  return { id, type: 'line-items-aggregated-yearly', enabled, label: `Serie ${id}`, unit: 'RON', config: STYLE, createdAt: '', updatedAt: '', filter: { account_category: 'ch', ...(report_period ? { report_period } : {}) } } as Series
}

function served(id: string, labels: string[], missingPeriods?: string[]): AnalyticsSeries {
  return {
    seriesId: id,
    xAxis: { name: 'Period', type: 'STRING', unit: labels[0]?.length === 4 ? 'year' : 'month' },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: labels.map((x) => ({ x, y: 1 })),
    ...(missingPeriods ? { missingPeriods } : {}),
  }
}

function chartOf(series: Series[], config: Partial<Chart['config']>): Chart {
  const base = createDefaultChart()
  return { ...base, series, config: { ...base.config, ...config } }
}

const years = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => String(from + index))
const coverage = (chart: Chart, map: Record<string, AnalyticsSeries>) => chartYearCoverage(chart, new Map(Object.entries(map))).warnings

describe('the years a drawn series lacks inside the chart’s range', () => {
  it('says nothing when every year has a value', () => {
    expect(coverage(chartOf([budget('a')], { yearRange: { start: 2020, end: 2022 } }), { a: served('a', years(2020, 2022)) })).toEqual([])
  })

  it('names the years a yearly series lacks, by the series’ name', () => {
    const [warning] = coverage(chartOf([budget('a')], { yearRange: { start: 2016, end: 2022 } }), { a: served('a', ['2016', '2019', '2020']) })
    expect(warning).toMatchObject({ type: 'incomplete_years', seriesId: 'a' })
    expect(warning.message).toContain('2017–2018')
    expect(warning.message).toContain('2021–2022')
  })

  it('says nothing for a monthly chart over time: the range is not applied to it', () => {
    const monthly = Array.from({ length: 18 }, (_, index) => `${2024 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`)
    expect(coverage(chartOf([budget('a')], { yearRange: { start: 2016, end: 2025 } }), { a: served('a', monthly) })).toEqual([])
  })

  it('counts a year by any of its months in a total', () => {
    const result = coverage(chartOf([budget('a')], { chartType: 'bar-aggr', yearRange: { start: 2024, end: 2025 } }), { a: served('a', ['2024-03', '2025-01']) })
    expect(result).toEqual([])
  })

  it('expects only the years of the series’ own period', () => {
    const own = budget('a', { type: 'YEAR', selection: { interval: { start: '2020', end: '2022' } } })
    expect(coverage(chartOf([own], { yearRange: { start: 2016, end: 2026 } }), { a: served('a', years(2020, 2022)) })).toEqual([])
  })

  it('leaves to the coverage notice the years the source declares missing', () => {
    expect(coverage(chartOf([budget('a')], { yearRange: { start: 2020, end: 2022 } }), { a: served('a', ['2020', '2022'], ['2021']) })).toEqual([])
  })

  it('does not judge a disabled series', () => {
    expect(coverage(chartOf([budget('a', undefined, false)], { yearRange: { start: 2016, end: 2022 } }), { a: served('a', ['2020']) })).toEqual([])
  })

  it('expects nothing when the chart has no range: it shows every year its series have', () => {
    expect(coverage(chartOf([budget('a')], { yearRange: undefined }), { a: served('a', ['2016', '2020']) })).toEqual([])
  })

  it('reads a range a link could abuse (a billion years) as no range, and returns at once', () => {
    expect(coverage(chartOf([budget('a')], { yearRange: { start: -1e9, end: 1e9 } }), { a: served('a', ['2020']) })).toEqual([])
  })

  it('does not judge a yearly series on a chart whose axis is monthly: the range is not applied to it', () => {
    const monthly = served('m', ['2025-01', '2025-02'])
    const annual = served('a', ['2024'])
    expect(coverage(chartOf([budget('m'), budget('a')], { yearRange: { start: 2025, end: 2025 } }), { m: monthly, a: annual })).toEqual([])
  })
})
