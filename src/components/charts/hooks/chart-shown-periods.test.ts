import { describe, expect, it } from 'vitest'
import type { AnalyticsSeries } from '@/schemas/charts'
import { chartDataYears } from './chart-shown-periods'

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

  it('is null before any data, and ignores labels without a year', () => {
    expect(chartDataYears(new Map())).toBeNull()
    expect(chartDataYears(new Map([['a', served(['Total'])]]))).toBeNull()
  })
})
