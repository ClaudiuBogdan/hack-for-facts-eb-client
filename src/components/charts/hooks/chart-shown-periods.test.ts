import { describe, expect, it } from 'vitest'
import type { AnalyticsSeries } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import type { Chart, Series } from '@/schemas/charts'
import { chartDataYears, withShownGaps } from './chart-shown-periods'

const served = (labels: string[], missingPeriods?: string[]): AnalyticsSeries => ({
  seriesId: 's',
  xAxis: { name: 'Period', type: 'STRING', unit: 'year' },
  yAxis: { name: 'Value', type: 'FLOAT', unit: '' },
  data: labels.map((x) => ({ x, y: 1 })),
  ...(missingPeriods ? { missingPeriods } : {}),
})

describe('the years a chart’s data holds', () => {
  it('spans every series, months and quarters by their year, declared gaps included', () => {
    const map = new Map([
      ['a', served(['1992', '2025'])],
      ['b', served(['2024-03', '2026-Q1'], ['1990'])],
    ])
    expect(chartDataYears(map)).toEqual({ first: 1990, last: 2026 })
  })

  it('counts only the series named, when told which', () => {
    const map = new Map([['on', served(['2025'])], ['off', served(['1992'])]])
    expect(chartDataYears(map, new Set(['on']))).toEqual({ first: 2025, last: 2025 })
  })

  it('is null before any data, and ignores labels without a year', () => {
    expect(chartDataYears(new Map())).toBeNull()
    expect(chartDataYears(new Map([['a', served(['Total'])]]))).toBeNull()
  })
})

describe('the gaps a chart says', () => {
  const series = (id: string, enabled: boolean): Series => ({ id, type: 'ins-series', enabled, label: id, unit: '', config: { color: '#000000', showDataLabels: false }, createdAt: '', updatedAt: '', datasetCode: 'X', aggregation: 'sum', hasValue: true }) as Series

  it('leaves out the gaps of a disabled series nothing reads', () => {
    const base = createDefaultChart()
    const chart: Chart = { ...base, series: [series('on', true), series('off', false)] }
    const shown = withShownGaps(chart, new Map([['on', served(['2024'])], ['off', served(['2024'], ['2025'])]]))
    expect(shown.get('off')?.missingPeriods).toEqual([])
  })

  it('keeps a yearly gap outside the range on a chart whose axis is monthly: the range is not applied there', () => {
    const base = createDefaultChart()
    const chart: Chart = { ...base, series: [series('m', true), series('a', true)], config: { ...base.config, yearRange: { start: 2025, end: 2025 } } }
    const monthly: AnalyticsSeries = { ...served(['2025-01']), xAxis: { name: 'Period', type: 'STRING', unit: 'month' } }
    const shown = withShownGaps(chart, new Map([['m', monthly], ['a', served(['2024'], ['2023'])]]))
    expect(shown.get('a')?.missingPeriods).toEqual(['2023'])
  })
})
