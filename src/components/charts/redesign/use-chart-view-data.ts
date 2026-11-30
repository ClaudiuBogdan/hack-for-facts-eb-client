import { useMemo } from 'react'
import type { Chart } from '@/schemas/charts'
import { combineValidationResults, validateSeriesCompleteness } from '@/lib/chart-data-validation'
import { withShownGaps } from '../hooks/chart-shown-periods'
import { convertToAggregatedData, convertToTimeSeriesData, useChartData, type DataPointPayload, type SeriesId, type TimeSeriesDataPoint, type Unit } from '../hooks/useChartData'

const NO_POINTS: TimeSeriesDataPoint[] = []
const NO_TOTALS: DataPointPayload[] = []

/**
 * What the chart view draws and reports for one chart: the series' data, shaped for the chart's type, and every
 * data problem found on the way (a read's own, the shaping's, and periods missing from the chart's year range).
 */
export function useChartViewData(chart: Chart) {
  const data = useChartData({ chart })
  const { dataSeriesMap, validationResult } = data

  const processed = useMemo(() => {
    if (!dataSeriesMap) {
      return { timeSeriesData: NO_POINTS, aggregatedData: NO_TOTALS, unitMap: new Map<SeriesId, Unit>(), validation: { isValid: true, errors: [], warnings: [] } }
    }
    if (chart.config.chartType.endsWith('-aggr')) {
      const result = convertToAggregatedData(dataSeriesMap, chart)
      return { timeSeriesData: NO_POINTS, aggregatedData: result.data, unitMap: result.unitMap, validation: result.validation }
    }
    const result = convertToTimeSeriesData(dataSeriesMap, chart)
    return { timeSeriesData: result.data, aggregatedData: NO_TOTALS, unitMap: result.unitMap, validation: result.validation }
  }, [chart, dataSeriesMap])

  const validation = useMemo(() => {
    const start = chart.config.yearRange?.start
    const end = chart.config.yearRange?.end
    const completeness = dataSeriesMap && start !== undefined && end !== undefined ? validateSeriesCompleteness(dataSeriesMap, { start, end }) : null
    return combineValidationResults(validationResult ?? null, processed.validation, completeness)
  }, [chart.config.yearRange, dataSeriesMap, validationResult, processed.validation])

  /** The series with only the gaps the chart shows: what the coverage notice reads. */
  const coverage = useMemo(() => (dataSeriesMap ? withShownGaps(chart, dataSeriesMap) : undefined), [chart, dataSeriesMap])

  return { ...data, ...processed, validation, coverage }
}

export type ChartViewData = ReturnType<typeof useChartViewData>
