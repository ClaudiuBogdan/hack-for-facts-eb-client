import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import { EMPTY_MAP_VIEWER_TABLE_DATA, type MapViewerModel } from '../model/map-viewer-model'

vi.mock('maplibre-gl', () => {
  throw new Error('MapLibre must not load on the server')
})

function model(status: MapViewerModel['status'] = 'ready'): MapViewerModel {
  const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({})
  return {
    title: 'Harta de test',
    description: '',
    series: [{ id: 'expenses', label: 'Cheltuieli', unit: 'RON', definition: {} as MapViewerModel['series'][number]['definition'] }],
    activeSeriesId: 'expenses',
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: undefined,
    valuesBySiruta: new Map([['1001', '10']]),
    unfilteredValuesBySiruta: new Map([['1001', '10']]),
    groupAggregates: new Map(),
    tableData: EMPTY_MAP_VIEWER_TABLE_DATA,
    bins: { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined },
    notesBySiruta: new Map(),
    warnings: [],
    status,
    mapState,
    mapViewType: 'UAT',
  }
}

function render(element: ReactElement): string {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderToString(<QueryClientProvider client={client}>{element}</QueryClientProvider>)
}

// The server render: no window, and the shared hooks loaded afresh so they read it as the real server does.
beforeEach(() => {
  vi.stubGlobal('window', undefined)
  vi.resetModules()
})

describe('MapViewerMap on the server', () => {
  it('renders only its frame, at the given height, named after the map and the series', async () => {
    const { MapViewerMap } = await import('./map-viewer-map')
    const html = render(<MapViewerMap model={model()} height={420} />)
    expect(html).toContain('height:420px')
    expect(html).toContain('aria-label="Map: Harta de test. Series: Cheltuieli"')
    expect(html).not.toContain('<canvas')
    expect(html).not.toContain('role="tooltip"')
    expect(html).not.toContain('Loading data…')
  })

  it('says the data is loading, without a no-data claim, while the model loads', async () => {
    const { MapViewerMap } = await import('./map-viewer-map')
    const html = render(<MapViewerMap model={model('loading')} height={420} />)
    expect(html).toContain('Loading data…')
    expect(html).toContain('role="status"')
    expect(html).not.toContain('No data')
  })

  it('holds the same height while its code loads', async () => {
    const { MapViewerMapLazy } = await import('./map-viewer-map-lazy')
    const html = render(<MapViewerMapLazy model={model()} height={360} />)
    expect(html).toContain('height:360px')
  })
})
