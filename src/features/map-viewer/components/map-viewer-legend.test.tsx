import { describe, expect, it, vi } from 'vitest'
import { classifySeriesValues } from '@/lib/map-bins/bins'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import {
  AdvancedMapAnalyticsBinsPresetSchema,
  AdvancedMapAnalyticsUrlStateSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  MapSupportedSeriesSchema,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { EMPTY_MAP_VIEWER_TABLE_DATA, type MapViewerBins, type MapViewerModel } from '../model/map-viewer-model'
import { MapViewerLegend, MapViewerSourceLine } from './map-viewer-legend'

const legendScale = vi.hoisted(() => ({ calls: 0 }))
vi.mock('../map/map-viewer-layers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../map/map-viewer-layers')>()
  return {
    ...actual,
    buildLegendScale: (...args: Parameters<typeof actual.buildLegendScale>) => {
      legendScale.calls += 1
      return actual.buildLegendScale(...args)
    },
  }
})

function ofType(type: MapSupportedSeries['type'], id: string): MapSupportedSeries {
  return { ...createDefaultAdvancedMapAnalyticsSeries(type), id } as MapSupportedSeries
}

const NO_PRESET: MapViewerBins = { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined }

function discreteBins(values: Map<string, string | number | undefined>, labels = ['Puțin', 'Mult']): MapViewerBins {
  const preset = AdvancedMapAnalyticsBinsPresetSchema.parse({
    id: 'bins',
    label: 'Bins',
    config: {
      intervalMode: 'discrete',
      bins: [
        { id: 'low', min: 0, max: 100, label: labels[0], color: '#ff0000' },
        { id: 'high', min: 100, max: null, label: labels[1], color: '#00ff00' },
      ],
      noData: { color: '#abcdef', label: '', showInTooltip: true },
    },
  })
  return { activeBinsPreset: preset, binsClassification: classifySeriesValues(values, preset.config), binsCanApply: true, activeNoDataConfig: preset.config.noData }
}

function model(overrides: Partial<MapViewerModel> = {}, allSeries: MapSupportedSeries[] = [ofType('line-items-aggregated-yearly', 'expenses')]): MapViewerModel {
  const active = allSeries[allSeries.length - 1]!
  return {
    title: 'Harta de test',
    description: '',
    series: [{ id: active.id, label: 'Cheltuieli', unit: 'RON', definition: active }],
    activeSeriesId: active.id,
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: undefined,
    valuesBySiruta: new Map([['1001', '10'], ['1002', '30'], ['1003', undefined]]),
    unfilteredValuesBySiruta: new Map([['1001', '10'], ['1002', '30'], ['1003', undefined]]),
    groupAggregates: new Map(),
    tableData: EMPTY_MAP_VIEWER_TABLE_DATA,
    bins: NO_PRESET,
    notesBySiruta: new Map(),
    warnings: [],
    status: 'ready',
    mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ series: allSeries }),
    mapViewType: 'UAT',
    ...overrides,
  }
}

describe('MapViewerLegend', () => {
  it('computes its scale once for the same values, colouring set, aggregates and bins (Astra 14)', () => {
    const shown = model()
    const { rerender } = render(<MapViewerLegend model={shown} />)
    const first = legendScale.calls
    // A selection or the settings panel re-renders the legend with a new model object holding the same values.
    rerender(<MapViewerLegend model={{ ...shown, title: 'Alt titlu' }} />)
    expect(legendScale.calls).toBe(first)
    rerender(<MapViewerLegend model={{ ...shown, valuesBySiruta: new Map([['1001', '5']]) }} />)
    expect(legendScale.calls).toBe(first + 1)
  })

  it('keeps its scale when a group set colours the map and the model is rebuilt around the same set (Astra 14)', () => {
    const grouped = { ...ofType('map-grouped-value-series', 'by-zone'), groupWorkspaceId: 'ws' } as MapSupportedSeries
    const set = { id: 'ws', key: 'ws', label: 'Zone', groups: [{ id: 'g-a', label: 'Zona A', memberSirutaCodes: ['1001', '1002'] }] }
    const shown = model(
      { activeGroupWorkspace: set, activeSeriesDomain: 'group', groupAggregates: new Map([['g-a', { value: '40', status: 'complete', membersWithValue: 2, memberCount: 2 }]]) },
      [grouped],
    )
    const { rerender } = render(<MapViewerLegend model={shown} />)
    const first = legendScale.calls
    rerender(<MapViewerLegend model={{ ...shown, series: [...shown.series], title: 'Alt titlu' }} />)
    expect(legendScale.calls).toBe(first)
  })

  it('says no series is active, and shows no no-data swatch, when the map has no active series (Astra 11)', () => {
    render(<MapViewerLegend model={model({ activeSeriesId: undefined, activeSeriesDomain: undefined, valuesBySiruta: new Map(), unfilteredValuesBySiruta: new Map() })} />)
    expect(screen.getByText('No active series')).toBeInTheDocument()
    expect(screen.queryByText('No data')).not.toBeInTheDocument()
  })

  it('labels the observed extremes even when the colour scale clips both tails', () => {
    const valuesBySiruta = new Map(Array.from({ length: 21 }, (_, i) => [String(i), String(i + 1)]))
    valuesBySiruta.set('20', '999')
    const shown = model({ valuesBySiruta })
    render(<MapViewerLegend model={{ ...shown, series: shown.series.map(series => ({ ...series, unit: '%' })) }} />)
    expect(screen.getByText('1%')).toBeInTheDocument()
    expect(screen.getByText('999%')).toBeInTheDocument()
    expect(screen.getByTitle('≤ 2%')).toBeInTheDocument()
    expect(screen.getByTitle('≥ 20%')).toBeInTheDocument()
  })

  it('has a no-data item', () => {
    render(<MapViewerLegend model={model()} />)
    expect(screen.getByText('No data')).toBeInTheDocument()
  })

  it('calls a series the API refuses unavailable, not without data', () => {
    render(<MapViewerLegend model={model({ valuesBySiruta: new Map(), refusedSeriesIds: new Set(['expenses']) })} />)
    expect(screen.getByText('Serie indisponibilă')).toBeInTheDocument()
    expect(screen.queryByText('No data')).toBeNull()
  })

  it('shows percentage intervals once with the exclusive upper boundary', () => {
    const values = new Map([['1001', '10']])
    const data = model({ valuesBySiruta: values, bins: discreteBins(values, ['0 – < 100', '≥ 100']) })
    render(<MapViewerLegend model={{ ...data, series: data.series.map((series) => ({ ...series, unit: '%' })) }} />)
    expect(screen.getByText('0% – <100%')).toBeInTheDocument()
    expect(screen.getByText('≥100%')).toBeInTheDocument()
  })

  it('lists the classes of discrete bins, and the no-data item once', () => {
    const values = new Map<string, string | undefined>([['1001', '50'], ['1002', '150']])
    render(<MapViewerLegend model={model({ valuesBySiruta: values, bins: discreteBins(values) })} />)
    expect(screen.getByText(/Puțin/)).toBeInTheDocument()
    expect(screen.getByText(/Mult/)).toBeInTheDocument()
    expect(screen.getAllByText('No data')).toHaveLength(1)
  })

  it('is titled with the active series’ label, not the bins preset’s own title', () => {
    const values = new Map<string, string | undefined>([['1001', '50'], ['1002', '150']])
    const bins = discreteBins(values)
    const preset = bins.activeBinsPreset!
    const named = { ...bins, activeBinsPreset: { ...preset, config: { ...preset.config, title: 'Cheltuieli UAT' } } }
    render(<MapViewerLegend model={model({ valuesBySiruta: values, bins: named })} />)
    expect(screen.getByText('Cheltuieli')).toBeInTheDocument()
    expect(screen.queryByText('Cheltuieli UAT')).not.toBeInTheDocument()
  })

  it('claims no missing data while the values load', () => {
    render(<MapViewerLegend model={model({ status: 'loading' })} />)
    expect(screen.queryByText('No data')).not.toBeInTheDocument()
  })
})

describe('MapViewerSourceLine', () => {
  it('names the active series’ source and the site', () => {
    render(<MapViewerSourceLine model={model()} />)
    expect(screen.getByText('Source: Execution analytics · Transparenta.eu')).toBeInTheDocument()
  })

  it('names each source of a calculated series once, through its grouped and calculated parts', () => {
    const calculation = MapSupportedSeriesSchema.parse({
      ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'),
      id: 'calc',
      calculation: { op: 'divide', args: ['expenses', { op: 'sum', args: ['income', 'ins', 'grouped'] }] },
    })
    const grouped = MapSupportedSeriesSchema.parse({ type: 'map-grouped-value-series', id: 'grouped', sourceSeriesId: 'expenses', groupWorkspaceId: 'ws' })
    const allSeries = [ofType('line-items-aggregated-yearly', 'expenses'), ofType('line-items-aggregated-yearly', 'income'), ofType('ins-series', 'ins'), grouped, calculation]
    render(<MapViewerSourceLine model={model({}, allSeries)} />)
    expect(screen.getByText('Source: Execution analytics, INS series · Transparenta.eu')).toBeInTheDocument()
  })

  it('keeps the map’s warnings behind one marker with their count', () => {
    const warnings: MapSeriesWarning[] = [
      { type: 'sparse_coverage', message: 'Only a few UATs have values.', seriesId: 'expenses' },
      { type: 'server_note', message: 'The units differ.' },
      { type: 'divide_by_zero', message: 'Another series failed.', seriesId: 'other' },
    ]
    render(<MapViewerSourceLine model={model({ warnings })} />)
    const marker = screen.getByRole('button', { name: /Notes/ })
    expect(marker).toHaveTextContent('2')
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.queryByText('Few UATs have a value for this series.')).not.toBeInTheDocument()

    fireEvent.click(marker)
    const list = screen.getByRole('dialog')
    // A known code reads in the site's words; an unknown one keeps the message it came with.
    expect(within(list).getByText('Few UATs have a value for this series.')).toBeInTheDocument()
    expect(within(list).queryByText('Only a few UATs have values.')).not.toBeInTheDocument()
    expect(within(list).getByText('The units differ.')).toBeInTheDocument()
    expect(within(list).queryByText('Another series failed.')).not.toBeInTheDocument()
  })

  it('says that a filter of the map failed, whichever series the filter reads', () => {
    const warnings: MapSeriesWarning[] = [{ type: 'value_filter_stats_zero_variance', message: 'Standard deviation is zero.', seriesId: 'other' }]
    render(<MapViewerSourceLine model={model({ warnings })} />)
    fireEvent.click(screen.getByRole('button', { name: /Notes/ }))
    expect(screen.getByText('A filter of this map could not be applied.')).toBeInTheDocument()
  })

  it('counts the warnings of the series a grouped series is made from', () => {
    const grouped = MapSupportedSeriesSchema.parse({ type: 'map-grouped-value-series', id: 'grouped', sourceSeriesId: 'expenses', groupWorkspaceId: 'ws' })
    const warnings: MapSeriesWarning[] = [{ type: 'server_note', message: 'The source has few values.', seriesId: 'expenses' }]
    render(<MapViewerSourceLine model={model({ warnings }, [ofType('line-items-aggregated-yearly', 'expenses'), grouped])} />)
    fireEvent.click(screen.getByRole('button', { name: /Notes/ }))
    expect(screen.getByText('The source has few values.')).toBeInTheDocument()
  })

  it('names each per-UAT warning code once, so the UATs past the library’s cap still have a caveat', () => {
    const warnings: MapSeriesWarning[] = [
      { type: 'divide_by_zero', message: 'Division by zero in expenses', seriesId: 'expenses', sirutaCode: '1001' },
      { type: 'divide_by_zero', message: 'Division by zero in expenses', seriesId: 'expenses', sirutaCode: '1002' },
      { type: 'server_note', message: 'Server note for 1001.', seriesId: 'expenses', sirutaCode: '1001' },
      { type: 'server_note', message: 'Server note for 1002.', seriesId: 'expenses', sirutaCode: '1002' },
    ]
    render(<MapViewerSourceLine model={model({ warnings })} />)
    const marker = screen.getByRole('button', { name: /Notes/ })
    expect(marker).toHaveTextContent('2')
    fireEvent.click(marker)
    const list = screen.getByRole('dialog')
    expect(within(list).getByText('Some values divide by zero and are left out.')).toBeInTheDocument()
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })

  it('shows no marker without warnings', () => {
    render(<MapViewerSourceLine model={model()} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
