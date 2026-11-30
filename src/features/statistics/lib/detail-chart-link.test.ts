import { describe, expect, it } from 'vitest'
import { buildInsComparisonChartState } from '@/lib/chart-links'
import { detailDataset, detailObservation } from '../test/detail-fixtures'
import type { EffectiveScope } from './dataset-selection'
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

const rows = [2019, 2020, 2021, 2022].map((year) => detailObservation(year))
const base = {
  dataset,
  title: 'Populația după domiciliu',
  territoryLabel: 'România',
  unitWord: 'persoane',
  scope: scope(),
  sampleRow: rows[0],
  periodicity: 'ANNUAL' as const,
  rows,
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
      classificationPins: ['D1:107'],
      series: [{ code: 'RO', level: 'NATIONAL', label: 'România', color: '#1d4ed8', from: '2019', to: '2022', dates: ['2019', '2020', '2021', '2022'] }],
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

  it('takes the place a pinned geography axis resolved to from the rows', () => {
    const county = detailObservation(2020, { territory: { code: 'TM', siruta_code: null, level: 'NUTS3', name_ro: 'Timiș' } })
    const options = detailChartOptions({ ...base, scope: scope({ territoryMode: 'source-coordinates' }), sampleRow: county })
    expect(options?.series[0]).toMatchObject({ code: 'TM', level: 'NUTS3' })
  })

  it('asks for the country when the matrix has no geography axis', () => {
    const national = detailDataset({ dimensions: dataset.dimensions.filter((dimension) => dimension.type !== 'TERRITORIAL') })
    const options = detailChartOptions({ ...base, dataset: national, sampleRow: detailObservation(2020, { territory: null }) })
    expect(options?.series[0]).toMatchObject({ code: 'RO', level: 'NATIONAL' })
    expect(options?.classificationPins).toEqual(['D0:931', 'D1:107'])
  })

  it('starts and ends on periods with a value', () => {
    const withBlanks = [detailObservation(2018, { value: null }), ...rows, detailObservation(2023, { value: null })]
    expect(detailChartOptions({ ...base, rows: withBlanks })?.series[0]).toMatchObject({ from: '2019', to: '2022' })
  })

  it('asks for the periods the page has values for, so a period the source lacks does not empty the chart', () => {
    // IPC101A publishes no 2016: asked for an interval over it, the chart page refused the whole series.
    const gapped = [2014, 2015, 2017, 2018].map((year) => detailObservation(year))
    expect(detailChartOptions({ ...base, rows: gapped })?.series[0]).toMatchObject({ from: '2014', to: '2018', dates: ['2014', '2015', '2017', '2018'] })
    const blank = [detailObservation(2018), detailObservation(2019, { value: null }), detailObservation(2020)]
    expect(detailChartOptions({ ...base, rows: blank })?.series[0]).toMatchObject({ from: '2018', to: '2020', dates: ['2018', '2020'] })
  })

  it('offers no chart when the page draws none, or the unit or cadence is unresolved', () => {
    expect(detailChartOptions({ ...base, drawn: false })).toBeNull()
    expect(detailChartOptions({ ...base, scope: scope({ unitCode: null }) })).toBeNull()
    expect(detailChartOptions({ ...base, periodicity: 'SEMESTRIAL' as never })).toBeNull()
    expect(detailChartOptions({ ...base, rows: [detailObservation(2020, { value: null })] })).toBeNull()
  })
})
