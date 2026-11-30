import { describe, expect, it } from 'vitest'
import { chartUrlStateSchema } from '@/schemas/chart-search'
import { createEmptyAlert } from '@/schemas/alerts'
import { buildAlertPreviewChartLink } from './alert-links'
import { buildMapTopEntitiesEvolutionChartLink } from './chart-links'
import { parseAppSearch, stringifyAppSearch } from './router-search-codec'

/**
 * Pages that open a chart build its link as router options; the router writes the chart compressed under `z`
 * (src/lib/compressed-search.ts). Each such link, written and read back as the browser and the server do, must give
 * the chart page the same chart.
 */
function roundTrip(search: Record<string, unknown>) {
  const address = stringifyAppSearch(search)
  const params = new URLSearchParams(address)
  return { address, params, read: chartUrlStateSchema.parse(parseAppSearch(address)) }
}

describe('chart links from other pages, through the compressed address', () => {
  it('opens an alert’s preview chart', () => {
    const alert = createEmptyAlert({ id: '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b', title: 'Cheltuieli Cluj', conditions: [{ operator: 'gt', threshold: 1000, unit: 'RON' }] as never })
    const link = buildAlertPreviewChartLink(alert)
    const { params, read } = roundTrip(link.search as Record<string, unknown>)
    expect(params.get('chart')).toBeNull()
    expect(params.get('z')).toMatch(/^v1\./)
    expect(read.chart).toEqual(chartUrlStateSchema.parse(link.search).chart)
    expect(read.chart.id).toBe(link.params.chartId)
  })

  it('opens the map’s top-entities chart', () => {
    const link = buildMapTopEntitiesEvolutionChartLink({
      mapViewType: 'UAT',
      effectiveFilter: { account_category: 'ch', report_period: { type: 'YEAR', selection: { interval: { start: '2016', end: '2025' } } } } as never,
      topEntities: [
        { id: 'cui-bucharest', label: 'București' },
        { id: 'cui-cluj', label: 'Cluj-Napoca' },
      ],
    })
    const { params, read } = roundTrip(link.search as Record<string, unknown>)
    expect(params.get('z')).toMatch(/^v1\./)
    expect(read.chart.series.map((series) => series.label)).toEqual(['București', 'Cluj-Napoca'])
    expect(read.chart).toEqual(chartUrlStateSchema.parse(link.search).chart)
  })
})
