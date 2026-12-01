import { describe, expect, it } from 'vitest'
import { buildInsComparisonChartState } from '@/lib/chart-links'
import { detailDataset, detailObservation } from '../test/detail-fixtures'
import type { EffectiveScope } from './dataset-selection'
import type { TimeSeriesPoint } from './time-series'
import { detailChartOptions } from './detail-chart-link'

/**
 * The dataset page's series as a chart: the chart page draws the same cell, over the same years, as the page's own
 * figure — or the page offers no chart at all.
 */

const dataset = detailDataset()

function scope(overrides: Partial<EffectiveScope> = {}): EffectiveScope {
  return {
    territory: null,
    territoryMode: 'national-default',
    territoryDefaulted: true,
    classifications: new Map([
      ['D0', '931'],
      ['D1', '107'],
    ]),
    defaultedTypes: new Set(['D0']),
    unitCode: '0',
    unitDefaulted: true,
    periodicity: 'ANNUAL',
    ...overrides,
  }
}

const point = (period: string, value: number | null = 1): TimeSeriesPoint => ({ period, value, raw: value === null ? null : String(value), valueStatus: null })
const points = ['2019', '2020', '2021', '2022'].map((period) => point(period))
const base = {
  dataset,
  title: 'Populația după domiciliu',
  territoryLabel: 'România',
  unitWord: 'persoane',
  scope: scope(),
  sampleRow: detailObservation(2019),
  periodicity: 'ANNUAL' as const,
  points,
  drawn: true,
}

describe('the dataset page’s series as a chart', () => {
  it('asks the chart page for the same cell: the country, the non-geographic pins, the unit, the cadence and the years on screen', () => {
    expect(detailChartOptions(base)).toEqual({
      datasetCode: 'POP107D',
      title: 'Populația după domiciliu',
      cadence: 'ANNUAL',
      unitCode: '0',
      unit: 'persoane',
      // Every pin the page filters its rows by, the geography one included: the chart page reads the same cell.
      classificationPins: ['D0:931', 'D1:107'],
      series: [{ code: 'RO', level: 'NATIONAL', label: 'România', color: '#1d4ed8', from: '2019', to: '2022' }],
    })
  })

  it('draws the chart on the page’s years, so the chart page ends on the page’s latest value', () => {
    const options = detailChartOptions(base)
    const { chart } = buildInsComparisonChartState(options!)
    expect(chart.config.yearRange).toEqual({ start: 2019, end: 2022 })
    expect(chart.series).toHaveLength(1)
  })

  it('keeps a county the scope names', () => {
    const options = detailChartOptions({ ...base, scope: scope({ territory: { kind: 'cod', value: 'CJ' }, territoryMode: 'explicit' }), territoryLabel: 'Cluj' })
    expect(options?.series[0]).toMatchObject({ code: 'CJ', level: 'NUTS3', label: 'Cluj' })
  })

  it('keeps a locality by its SIRUTA', () => {
    const options = detailChartOptions({ ...base, scope: scope({ territory: { kind: 'siruta', value: '54975' }, territoryMode: 'explicit' }) })
    expect(options?.series[0]).toMatchObject({ code: '54975', level: 'LAU' })
  })

  it('offers no chart for a region rather than a chart of the country', () => {
    expect(detailChartOptions({ ...base, scope: scope({ territory: { kind: 'cod', value: 'RO11' }, territoryMode: 'explicit' }) })).toBeNull()
  })

  it('keeps a geography pinned on its axis, beside the place it resolved to, so the cell stays exact', () => {
    const county = detailObservation(2020, { territory: { code: 'TM', siruta_code: null, level: 'NUTS3', name_ro: 'Timiș' } })
    const options = detailChartOptions({ ...base, scope: scope({ territoryMode: 'source-coordinates' }), sampleRow: county })
    expect(options?.series[0]).toMatchObject({ code: 'TM', level: 'NUTS3' })
    expect(options?.classificationPins).toEqual(['D0:931', 'D1:107'])
  })

  it('asks for the country when the matrix has no geography axis', () => {
    const national = detailDataset({ dimensions: dataset.dimensions.filter((dimension) => dimension.type !== 'TERRITORIAL') })
    const options = detailChartOptions({ ...base, dataset: national, sampleRow: detailObservation(2020, { territory: null }) })
    expect(options?.series[0]).toMatchObject({ code: 'RO', level: 'NATIONAL' })
    expect(options?.classificationPins).toEqual(['D0:931', 'D1:107'])
  })

  it('draws the latest stretch without a gap, ending on the page’s latest value: the chart page cannot draw an INS gap', () => {
    // IPC101A publishes no 2016: the chart page refuses a series across it, and asked around it would join the line.
    const gapped = ['2014', '2015', '2016', '2017', '2018'].map((period) => point(period, period === '2016' ? null : 1))
    expect(detailChartOptions({ ...base, points: gapped })?.series[0]).toMatchObject({ from: '2017', to: '2018' })
    // A latest period without a value is not drawn either: the stretch ends on the last value.
    const blankEnd = [point('2019'), point('2020'), point('2021', null)]
    expect(detailChartOptions({ ...base, points: blankEnd })?.series[0]).toMatchObject({ from: '2019', to: '2020' })
  })

  it('asks for the periods the page draws, so a capped monthly window does not send more', () => {
    const months = ['2025-10', '2025-11', '2025-12'].map((period) => point(period))
    const options = detailChartOptions({ ...base, periodicity: 'MONTHLY', points: months })
    expect(options).toMatchObject({ cadence: 'MONTHLY', series: [{ from: '2025-10', to: '2025-12' }] })
  })

  it('offers no chart when the page draws none, or the unit or cadence is unresolved', () => {
    expect(detailChartOptions({ ...base, drawn: false })).toBeNull()
    expect(detailChartOptions({ ...base, scope: scope({ unitCode: null }) })).toBeNull()
    expect(detailChartOptions({ ...base, periodicity: 'SEMESTRIAL' as never })).toBeNull()
    expect(detailChartOptions({ ...base, points: [point('2020', null)] })).toBeNull()
  })
})
