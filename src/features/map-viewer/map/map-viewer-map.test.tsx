import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics'
import { render, screen } from '@/test/test-utils'
import { EMPTY_MAP_VIEWER_TABLE_DATA, type MapViewerModel } from '../model/map-viewer-model'
import { MapViewerMap } from './map-viewer-map'

// No shapes: the map is never built, so only the frame and its selection rules are under test.
// The mount effect warms MapLibre even before shapes arrive. Keep browser workers out of these DOM tests.
vi.mock('./map-viewer-warmup', () => ({ supportsWebGl2: () => true, loadViewerMapLibre: async () => ({}) }))
const shapes = vi.hoisted((): { data: undefined; error: Error | null } => ({ data: undefined, error: null }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => shapes }))
vi.mock('@/features/advanced-map-analytics/components/map-analytics-group-boundary-hooks', () => ({ useGroupWorkspaceBoundaryGeoJsonData: () => undefined }))

function workspace(id: string): MapGroupWorkspace {
  return { id, key: id, label: id, groups: [{ id: 'g-a', label: 'Zona A', memberSirutaCodes: ['1001', '1002'] }] }
}

function model(overrides: Partial<MapViewerModel> = {}): MapViewerModel {
  return {
    title: 'Harta de test',
    description: '',
    series: [{ id: 'expenses', label: 'Cheltuieli', unit: 'RON', definition: {} as MapViewerModel['series'][number]['definition'] }],
    activeSeriesId: 'expenses',
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: workspace('ws-a'),
    valuesBySiruta: new Map([['1001', '10']]),
    unfilteredValuesBySiruta: new Map([['1001', '10']]),
    groupAggregates: new Map(),
    tableData: EMPTY_MAP_VIEWER_TABLE_DATA,
    bins: { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined },
    notesBySiruta: new Map(),
    warnings: [],
    status: 'ready',
    mapState: AdvancedMapAnalyticsUrlStateSchema.parse({}),
    mapViewType: 'UAT',
    ...overrides,
  }
}

const SELECTED = { kind: 'uat', siruta: '1001' } as const

describe('MapViewerMap selection', () => {
  it('keeps the selection while the group set, view type and series stay', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<MapViewerMap model={model()} height={400} selected={SELECTED} onSelect={onSelect} />)
    rerender(<MapViewerMap model={model({ valuesBySiruta: new Map([['1001', '11']]) })} height={400} selected={SELECTED} onSelect={onSelect} />)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('drops the selection when the active group set changes', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<MapViewerMap model={model()} height={400} selected={SELECTED} onSelect={onSelect} />)
    rerender(<MapViewerMap model={model({ activeGroupWorkspace: workspace('ws-b') })} height={400} selected={SELECTED} onSelect={onSelect} />)
    expect(onSelect).toHaveBeenCalledWith(null)
  })

  it.each([
    ['the view type', { mapViewType: 'County' }],
    ['the active series', { activeSeriesId: 'income' }],
    ['the model goes back to loading', { status: 'loading' }],
  ] as const)('drops the selection when %s changes', (_name, change) => {
    const onSelect = vi.fn()
    const { rerender } = render(<MapViewerMap model={model()} height={400} selected={SELECTED} onSelect={onSelect} />)
    rerender(<MapViewerMap model={model(change)} height={400} selected={SELECTED} onSelect={onSelect} />)
    expect(onSelect).toHaveBeenCalledWith(null)
  })
})

describe('MapViewerMap selection on a cold load', () => {
  it('keeps a selection passed while loading (from the page address) when the values first arrive', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<MapViewerMap model={model({ status: 'loading' })} height={400} selected={SELECTED} onSelect={onSelect} />)
    rerender(<MapViewerMap model={model()} height={400} selected={SELECTED} onSelect={onSelect} />)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('still drops it when the series changes while loading', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<MapViewerMap model={model({ status: 'loading' })} height={400} selected={SELECTED} onSelect={onSelect} />)
    rerender(<MapViewerMap model={model({ status: 'loading', activeSeriesId: 'income' })} height={400} selected={SELECTED} onSelect={onSelect} />)
    expect(onSelect).toHaveBeenCalledWith(null)
  })
})

describe('MapViewerMap messages', () => {
  afterEach(() => {
    shapes.error = null
  })

  const REFUSED = { refusedSeriesIds: new Set(['expenses']) }

  it('says that the figures load, unless the page says that the series is unavailable', () => {
    const { rerender } = render(<MapViewerMap model={model({ status: 'loading' })} height={400} />)
    expect(screen.getByText('Loading data…')).toBeInTheDocument()
    rerender(<MapViewerMap model={model({ status: 'loading', ...REFUSED })} height={400} />)
    expect(screen.queryByText('Loading data…')).not.toBeInTheDocument()
  })

  it.each(['loading', 'ready'] as const)('says that the map failed, unless the page says that the series is unavailable (%s)', (status) => {
    shapes.error = new Error('no shapes')
    const { rerender } = render(<MapViewerMap model={model({ status })} height={400} />)
    expect(screen.getByText('Harta nu s-a putut încărca.')).toBeInTheDocument()
    rerender(<MapViewerMap model={model({ status, ...REFUSED })} height={400} />)
    expect(screen.queryByText('Harta nu s-a putut încărca.')).not.toBeInTheDocument()
  })
})

describe('MapViewerMap container', () => {
  // MapLibre's stylesheet, loaded after Tailwind, sets `.maplibregl-map { position: relative }` on the container: a
  // container sized by `absolute inset-0` collapses to MapLibre's default height and the map is drawn blank.
  it('is sized by its own height and width, not by absolute positioning', () => {
    render(<MapViewerMap model={model()} height={400} />)
    const container = screen.getByRole('region').firstElementChild?.firstElementChild
    expect(container).toHaveClass('h-full', 'w-full')
    expect(container).not.toHaveClass('absolute')
  })

  it('has a fixed height by default, and one that follows the width with fitWidth', () => {
    const { unmount } = render(<MapViewerMap model={model()} height={480} />)
    expect(screen.getByRole('region')).toHaveStyle({ height: '480px' })
    unmount()
    render(<MapViewerMap model={model()} height={520} fitWidth />)
    const frame = screen.getByRole('region')
    expect(frame).toHaveClass('aspect-4/3', 'min-h-70')
    expect(frame).toHaveStyle({ maxHeight: '520px' })
    expect(frame.style.height).toBe('')
  })
})

describe('MapViewerMap frame name', () => {
  it('names an untitled map without repeating “Map”', () => {
    render(<MapViewerMap model={model({ title: '' })} height={400} />)
    const frame = screen.getByRole('region')
    expect(frame).toHaveAttribute('aria-label', 'Map. Series: Cheltuieli')
  })

  it('names an untitled map without a series as the map alone', () => {
    render(<MapViewerMap model={model({ title: '', series: [], activeSeriesId: undefined })} height={400} />)
    expect(screen.getByRole('region')).toHaveAttribute('aria-label', 'Map')
  })
})
