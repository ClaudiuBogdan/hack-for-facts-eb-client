import { describe, expect, it } from 'vitest'
import type { SeriesConfiguration } from '@/schemas/charts'
import { createDefaultAdvancedMapAnalyticsSeries, type GeoJsonDatasetKey, type MapSupportedSeries } from '@/schemas/advanced-map-analytics'
import { budgetPeriodText, seriesPeriodText } from './map-viewer-series-period'

function population(datasetKey: GeoJsonDatasetKey, year?: number): MapSupportedSeries {
  return { ...createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series'), id: 'population', datasetKey, year } as MapSupportedSeries
}

describe('seriesPeriodText', () => {
  it('names the year of an annual population', () => {
    expect(seriesPeriodText('population', [population('annualPopulation', 2026)])).toBe('2026')
  })

  it('does not give the 2021 census the year chosen earlier for the annual population', () => {
    expect(seriesPeriodText('population', [population('insPop2021', 2026)])).toBeUndefined()
  })
})

describe('budgetPeriodText', () => {
  const budget = (id: string, year: string | undefined): MapSupportedSeries => {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly') as SeriesConfiguration
    const report_period = year === undefined ? undefined : { type: 'YEAR' as const, selection: { interval: { start: year, end: year } } }
    return { ...series, id, filter: { ...series.filter, report_period } } as MapSupportedSeries
  }
  const ratio = (args: string[]): MapSupportedSeries => ({ ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), id: 'ratio', calculation: { op: 'divide', args } }) as MapSupportedSeries

  it('is the budget’s, whatever the year of the population it is divided by', () => {
    expect(budgetPeriodText('ratio', [budget('money', '2023'), population('annualPopulation', 2024), ratio(['money', 'population'])])).toBe('2023')
  })

  it('is none without a budget, without its period, or with two', () => {
    expect(budgetPeriodText('population', [population('annualPopulation', 2024)])).toBeUndefined()
    expect(budgetPeriodText('ratio', [budget('money', undefined), population('annualPopulation', 2024), ratio(['money', 'population'])])).toBeUndefined()
    expect(budgetPeriodText('ratio', [budget('a', '2023'), budget('b', '2024'), ratio(['a', 'b'])])).toBeUndefined()
  })
})
