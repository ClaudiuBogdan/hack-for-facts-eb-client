import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport'
import { MapSeriesRequestError } from '@/lib/api/map-series'
import * as copyTitles from '@/features/maps-hub/utils/copy-title'
import * as mapsSearch from '@/features/maps-hub/navigation/maps-search'
import publicRead from '../model/__fixtures__/public-read-test-map.json'
import { COLUMN_BOX, COLUMN_INSET } from '../components/map-viewer-overlay-frame'
import { mapViewerUatNamesQueryOptions, type MapViewerUatNameEntry } from '../model/map-viewer-uat-names'
import { MapViewerPublicPage } from './map-viewer-public-page'

const fetchPayload = vi.hoisted(() => vi.fn())
const fetchGrouped = vi.hoisted(() => vi.fn())
const fetchPopulation = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())
const auth = vi.hoisted(() => ({ isSignedIn: false }))
const handoff = vi.hoisted(() => vi.fn(() => 'clone-ref'))
const mapZoom = vi.hoisted(() => ({ zoomIn: vi.fn(), zoomOut: vi.fn(), reset: vi.fn(), settle: vi.fn() }))
/** The stand-in map's last `onViewportChange`, to report a move after the page went away. */
const mapReports = vi.hoisted(() => ({ onViewportChange: undefined as undefined | ((viewport: { center: [number, number]; zoom: number }) => void) }))
const geometry = vi.hoisted(() => ({
  data: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [21, 45],
              [21.1, 45],
              [21.1, 45.1],
              [21, 45],
            ],
          ],
        },
        properties: { natcode: '155243', name: 'Timișoara', county: 'Timiș' },
      },
      {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [23, 46],
              [23.1, 46],
              [23.1, 46.1],
              [23, 46],
            ],
          ],
        },
        properties: { natcode: '54975', name: 'Cluj-Napoca', county: 'Cluj' },
      },
    ],
  } as unknown,
  isLoading: false,
  isFetching: false,
  error: null as Error | null,
  refetch: vi.fn(),
}))

vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/advanced-map-analytics/api/advanced-map-analytics-transport')>()),
  fetchPublicMapPayload: fetchPayload,
}))
vi.mock('@/features/advanced-map-analytics/analytics-map-warmup', () => ({ warmAdvancedAnalyticsMapResources: vi.fn() }))
vi.mock('@/features/advanced-map-analytics/store/map-clone-handoff', () => ({ createMapCloneHandoff: handoff }))
vi.mock('@/lib/auth', () => ({ useOptionalUser: () => null, hasAuthSession: () => false, useAuth: () => auth }))
vi.mock('@/lib/api/map-series', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api/map-series')>()), fetchGroupedSeriesData: fetchGrouped }))
vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: fetchPopulation }))
vi.mock('@/hooks/useGeoJson', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useGeoJson')>()),
  useGeoJsonData: () => geometry,
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigate,
  Link: ({ children }: { children: unknown }) => <a href="/">{children as never}</a>,
  useCanGoBack: () => false,
}))
// No WebGL in jsdom: the map is a marked box that reports its selection.
vi.mock('../map/map-viewer-map-lazy', () => ({
  MapViewerMapPlace: () => <div data-testid="map-place" />,
  MapViewerMapLazy: function MapStandIn({
    selected,
    startView,
    onViewportChange,
    zoomControl,
  }: {
    selected: unknown
    startView?: unknown
    onViewportChange?: (viewport: { center: [number, number]; zoom: number }) => void
    zoomControl?: import('../map/map-viewer-zoom').MapViewerZoomHandle
  }) {
    mapReports.onViewportChange = onViewportChange
    // The built map attaches itself to the zoom buttons: here, moved off the whole-country fit.
    useEffect(() => {
      if (!zoomControl) return
      const detach = zoomControl.attach(mapZoom)
      zoomControl.publish({ ready: true, canZoomIn: true, canZoomOut: true, canReset: true })
      return detach
    }, [zoomControl])
    return (
      <div data-testid="map" data-selected={JSON.stringify(selected)} data-start-view={JSON.stringify(startView ?? null)}>
        {/* The reader's move, as the map reports it when the move ends. */}
        <button type="button" onClick={() => onViewportChange?.({ center: [45.748912, 21.227187], zoom: 8.4567 })}>
          reader moves the map
        </button>
      </div>
    )
  },
}))

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> }

function recordedRead(edit?: (state: RecordedState) => void): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } }
  edit?.(data.snapshot.state)
  return data
}

const PUBLIC_ID = '73dyMJXG1FLg'

/**
 * Every place the TEST map's values are for, as the server's names list gives them: the Analysis report counts only
 * the map's places, and the stand-in shapes have two.
 */
const ALL_PLACES: MapViewerUatNameEntry[] = publicRead.data.groupedSeriesData.payload.data
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => {
    const code = row.split(',')[0]!
    return [code, `UAT ${code}`, 'Test']
  })
const TITLE = 'TEST public map viewer 2026-12-06'
const UNAVAILABLE = "This map isn't public (or no longer is)"

/** The media queries that match (the rest do not): a desktop's widths, a touch screen's pointer. */
function matching(...queries: string[]) {
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) =>
      ({
        matches: queries.includes(query),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  )
}

/** From 1024 px, where a selection's details float beside the view (below, they are a sheet over it). */
const DESKTOP = ['(min-width: 768px)', '(min-width: 1024px)']

function wide(on: boolean) {
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) =>
      ({
        matches: on && query === '(min-width: 768px)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  )
}

/** The page with its address in state, as the route keeps it; `client` already holding the map unless told otherwise. */
function renderPage({
  search = {},
  read = recordedRead(),
  seeded = true,
  onUnavailable,
  onAvailable,
  allPlaces = false,
}: { search?: Record<string, unknown>; read?: unknown; seeded?: boolean; onUnavailable?: () => void; onAvailable?: () => void; allPlaces?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['geoJsonData', 'UAT', '/geojson/uat-2026-10-28.json'], geometry.data)
  if (allPlaces) client.setQueryData(mapViewerUatNamesQueryOptions('UAT').queryKey, ALL_PLACES)
  if (seeded) client.setQueryData(['advanced-map-analytics', 'public', PUBLIC_ID], decodePublicMapPayload(read))
  const searches: Record<string, unknown>[] = []
  let changes = 0
  function Harness() {
    const [current, setCurrent] = useState<Record<string, unknown>>(search)
    searches.push(current)
    return (
      <MapViewerPublicPage
        publicId={PUBLIC_ID}
        search={current}
        onSearchChange={(update) => {
          changes += 1
          setCurrent((previous) => update(previous))
        }}
        onUnavailable={onUnavailable}
        onAvailable={onAvailable}
      />
    )
  }
  const view = render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  )
  return { ...view, client, lastSearch: () => searches[searches.length - 1] ?? {}, onSearchChangeCalls: () => changes }
}

beforeEach(() => {
  fetchPayload.mockReset()
  fetchGrouped.mockReset().mockResolvedValue(publicRead.data.groupedSeriesData)
  fetchPopulation.mockReset().mockResolvedValue([])
  navigate.mockReset()
  handoff.mockClear()
  geometry.refetch.mockClear()
  auth.isSignedIn = false
  wide(true)
})

afterEach(() => {
  onlineManager.setOnline(true)
  vi.restoreAllMocks()
})

describe('MapViewerPublicPage', () => {
  it('shows the editorial title, the one-line description, the three views and the settings button', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument()
    expect(document.querySelector('[data-title-look="editorial"]')).not.toBeNull()
    expect(screen.getAllByText(publicRead.data.description).length).toBeGreaterThan(0)
    const views = screen.getAllByLabelText('View')[0]!
    expect(
      within(views)
        .getAllByRole('radio')
        .map((option) => option.getAttribute('aria-label')),
    ).toEqual(['Map', 'Table', 'Analysis'])
    expect(screen.getByRole('button', { name: 'Map settings' })).toBeInTheDocument()
    expect(screen.getByTestId('map')).toBeInTheDocument()
  })

  it('takes the view from the address and writes a new one into it, every other key kept', () => {
    const { lastSearch } = renderPage({ search: { view: 'table', lang: 'en' } })
    expect(document.querySelector('[data-map-viewer-table]')).not.toBeNull()
    expect(screen.queryByTestId('map')).not.toBeInTheDocument()
    const views = screen.getAllByLabelText('View')[0]!
    fireEvent.click(within(views).getByRole('radio', { name: 'Map' }))
    expect(lastSearch()).toEqual({ lang: 'en', view: undefined })
    expect(screen.getByTestId('map')).toBeInTheDocument()
  })

  it('reads a bad view as the map, never failing', () => {
    renderPage({ search: { view: { nested: true }, selectedSiruta: [] } })
    expect(screen.getByTestId('map')).toHaveAttribute('data-selected', 'null')
  })

  it('opens the Analysis report from the address, on the page’s own values and the places’ names', async () => {
    renderPage({ search: { view: 'analysis' }, allPlaces: true })
    expect(await screen.findByRole('heading', { level: 2, name: 'Analysis: Cheltuieli' })).toBeInTheDocument()
    // The sections after the first come one render after another (Task 7, 13).
    for (const name of ['Distribution', 'Unusual values', 'Groups', 'Relations']) expect(await screen.findByRole('region', { name })).toBeInTheDocument()
    // The group set's rows, named as the map names them.
    expect(within(screen.getByRole('region', { name: 'Groups' })).getByText('Timișoara și vecinii')).toBeInTheDocument()
    expect(fetchGrouped).not.toHaveBeenCalled()
  })

  it('lays the Analysis view out in the centred column from md, and leaves the Table view full width (owner, round 11)', async () => {
    renderPage({ search: { view: 'analysis' }, allPlaces: true })
    const frame = () => document.querySelector('[data-viewer-frame]') as HTMLElement
    const scrollBox = () => document.querySelector('[data-analysis-report]')?.parentElement as HTMLElement
    await screen.findByRole('heading', { level: 2, name: 'Analysis: Cheltuieli' })
    expect(frame()).toHaveClass(COLUMN_INSET)
    expect(scrollBox()).toHaveClass(...COLUMN_BOX.split(' '), 'px-3', 'pb-12')
    expect(scrollBox()).not.toHaveClass('md:px-4')
    // The report fills the column: its own cap is the column's width.
    expect(document.querySelector('[data-analysis-report]')).toHaveClass('w-full', 'max-w-5xl')

    fireEvent.click(within(screen.getAllByLabelText('View')[0]!).getByRole('radio', { name: 'Table' }))
    expect(frame()).not.toHaveClass(COLUMN_INSET)
    const table = document.querySelector('[data-map-viewer-table]')?.closest('.overflow-auto') as HTMLElement
    expect(table).toHaveClass('px-3', 'md:px-4')
    expect(table).not.toHaveClass(COLUMN_BOX.split(' ')[0]!)
  })

  it('writes a preset of the unusual rule as aK, every other key kept, and the author’s k again as no key', async () => {
    matching(...DESKTOP)
    const { lastSearch } = renderPage({ search: { view: 'analysis', lang: 'en', selectedGroup: 'g-tm' }, allPlaces: true })
    const unusual = await screen.findByRole('region', { name: 'Unusual values' })
    fireEvent.click(within(unusual).getByRole('radio', { name: 'Wide' }))
    expect(lastSearch()).toMatchObject({ view: 'analysis', lang: 'en', selectedGroup: 'g-tm', aK: 1.5 })
    expect(within(unusual).getByRole('radio', { name: 'Wide' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(unusual).getByRole('radio', { name: 'Extremes only' }))
    expect(lastSearch().aK).toBeUndefined()
    expect('aK' in lastSearch()).toBe(true)
  })

  it('reads aK off the 0.5 steps as no choice: the author’s k applies', async () => {
    renderPage({ search: { view: 'analysis', aK: 2.3 }, allPlaces: true })
    const unusual = await screen.findByRole('region', { name: 'Unusual values' })
    expect(within(unusual).getByRole('radio', { name: 'Extremes only' })).toHaveAttribute('aria-checked', 'true')
  })

  it('shows a group on the map from the report: the map view, the grouped series and the group selected, kept after the series changes', async () => {
    const { lastSearch, onSearchChangeCalls } = renderPage({ search: { view: 'analysis', series: 'expenses' } })
    const groups = await screen.findByRole('region', { name: 'Groups' })
    const changes = onSearchChangeCalls()
    fireEvent.click(within(groups).getAllByRole('button', { name: 'Show on the map: Timișoara și vecinii' })[0]!)
    expect(onSearchChangeCalls()).toBe(changes + 1)
    expect(lastSearch()).toEqual({ view: undefined, series: 'expenses-metro', aScale: undefined, selectedSiruta: undefined, selectedGroup: 'g-tm' })
    const selected = JSON.stringify({ kind: 'group', groupId: 'g-tm' })
    expect(await screen.findByTestId('map')).toHaveAttribute('data-selected', selected)
    // Settled: the scope watch has run on the new series and kept the selection.
    await act(async () => {})
    expect(lastSearch().selectedGroup).toBe('g-tm')
    expect(screen.getByTestId('map')).toHaveAttribute('data-selected', selected)
  })

  it('keeps the address’s group when the report shows that same group on the map, on the grouped series (review I-2)', async () => {
    matching(...DESKTOP)
    const read = recordedRead((state) => {
      state.activeSeriesId = 'expenses-metro'
    })
    const { lastSearch } = renderPage({ search: { view: 'analysis', selectedGroup: 'g-tm' }, read })
    const groups = await screen.findByRole('region', { name: 'Groups' })
    await act(async () => {})
    expect(lastSearch().selectedGroup).toBe('g-tm')
    fireEvent.click(within(groups).getAllByRole('button', { name: 'Show on the map: Timișoara și vecinii' })[0]!)
    await act(async () => {})
    expect(lastSearch()).toMatchObject({ view: undefined, series: 'expenses-metro', selectedGroup: 'g-tm' })
    expect(await screen.findByTestId('map')).toHaveAttribute('data-selected', JSON.stringify({ kind: 'group', groupId: 'g-tm' }))
  })

  it('drops a selection shown from the report once the reader picks another series, in any view', async () => {
    matching(...DESKTOP)
    const { lastSearch } = renderPage({ search: { view: 'analysis', series: 'expenses' } })
    const groups = await screen.findByRole('region', { name: 'Groups' })
    fireEvent.click(within(groups).getAllByRole('button', { name: 'Show on the map: Timișoara și vecinii' })[0]!)
    await act(async () => {})
    expect(lastSearch().selectedGroup).toBe('g-tm')
    fireEvent.click(within(screen.getAllByLabelText('View')[0]!).getByRole('radio', { name: 'Table' }))
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Data series' })).getByRole('radio', { name: /^Cheltuieli(?! pe)/u }))
    await act(async () => {})
    expect(lastSearch()).toMatchObject({ view: 'table', series: 'expenses', selectedGroup: undefined })
  })

  it('shows a member on the map from a grouped series’ report: the per-UAT series it is made from, the UAT selected', async () => {
    const { lastSearch } = renderPage({ search: { view: 'analysis', series: 'expenses-metro' } })
    const groups = await screen.findByRole('region', { name: 'Groups' })
    fireEvent.click(within(groups).getByRole('button', { name: 'Timișoara și vecinii' }))
    fireEvent.click(within(groups).getByRole('button', { name: 'Show on the map: Timișoara' }))
    expect(lastSearch()).toMatchObject({ series: 'expenses', selectedSiruta: '155243', selectedGroup: undefined })
    await act(async () => {})
    expect(await screen.findByTestId('map')).toHaveAttribute('data-selected', JSON.stringify({ kind: 'uat', siruta: '155243' }))
  })

  it('opens the map on a view that holds the place shown from the report, not the view the reader had zoomed elsewhere (Astra r1 7)', async () => {
    const { lastSearch } = renderPage({ search: { view: 'analysis', series: 'expenses-metro', mapCenter: [46.77, 23.6], mapZoom: 11 } })
    const groups = await screen.findByRole('region', { name: 'Groups' })
    fireEvent.click(within(groups).getByRole('button', { name: 'Timișoara și vecinii' }))
    fireEvent.click(within(groups).getByRole('button', { name: 'Show on the map: Timișoara' }))
    expect(lastSearch()).toMatchObject({ series: 'expenses', selectedSiruta: '155243' })
    expect(lastSearch().mapCenter).toBeUndefined()
    expect(lastSearch().mapZoom).toBeUndefined()
    // No saved view: the map opens fitted to the place (the coordinator's ruling, r2), selected.
    const map = await screen.findByTestId('map')
    expect(map).toHaveAttribute('data-start-view', JSON.stringify({ fitSiruta: ['155243'] }))
    expect(map).toHaveAttribute('data-selected', JSON.stringify({ kind: 'uat', siruta: '155243' }))
  })

  it('opens the map fitted to a group’s members when the report shows the group, its saved view dropped (r2)', async () => {
    const { lastSearch } = renderPage({ search: { view: 'analysis', series: 'expenses', mapCenter: [46.77, 23.6], mapZoom: 11 } })
    const groups = await screen.findByRole('region', { name: 'Groups' })
    fireEvent.click(within(groups).getAllByRole('button', { name: 'Show on the map: Timișoara și vecinii' })[0]!)
    expect(lastSearch()).toMatchObject({ series: 'expenses-metro', selectedGroup: 'g-tm' })
    expect(lastSearch().mapCenter).toBeUndefined()
    const members = decodePublicMapPayload(recordedRead()).lastSnapshot.config.groupWorkspaces.flatMap((set) => set.groups).find((group) => group.id === 'g-tm')!.memberSirutaCodes
    expect(await screen.findByTestId('map')).toHaveAttribute('data-start-view', JSON.stringify({ fitSiruta: members }))
  })

  it('drops a selection when the reader picks another series in the report, as on the map', async () => {
    // A touch screen's picker is its own select.
    matching(...DESKTOP, '(pointer: coarse)')
    const { lastSearch } = renderPage({ search: { view: 'analysis', series: 'expenses', selectedSiruta: '155243', aScale: 'log' } })
    await screen.findByRole('heading', { level: 2, name: 'Analysis: Cheltuieli' })
    fireEvent.change(screen.getByRole('combobox', { name: 'The series analysed' }), { target: { value: 'population-2021' } })
    await act(async () => {})
    expect(lastSearch()).toMatchObject({ view: 'analysis', series: 'population-2021', aScale: undefined, selectedSiruta: undefined })
  })

  it('analyses the fullest series when the map’s own has under 8 values, makes it the page’s, and keeps it for the map', async () => {
    // The map saved on its grouped series (4 groups) and no `series` in the address.
    const read = recordedRead((state) => {
      state.activeSeriesId = 'expenses-metro'
    })
    matching(...DESKTOP)
    const { lastSearch } = renderPage({ search: { view: 'analysis', selectedGroup: 'g-tm' }, read, allPlaces: true })
    expect(await screen.findByRole('heading', { level: 2, name: 'Analysis: Cheltuieli' })).toBeInTheDocument()
    // The selection from the address waited for the values: the series the view settled on did not drop it.
    await act(async () => {})
    expect(lastSearch().selectedGroup).toBe('g-tm')
    // Back to the map: the series analysed goes into the address with the view.
    fireEvent.click(within(screen.getAllByLabelText('View')[0]!).getByRole('radio', { name: 'Map' }))
    expect(lastSearch()).toMatchObject({ view: undefined, series: 'expenses' })
  })

  it('keeps the address’s group when the places’ names come after the values and the view settles its series then (Astra r1 8)', async () => {
    const read = recordedRead((state) => {
      state.activeSeriesId = 'expenses-metro'
    })
    matching(...DESKTOP)
    const shapes = geometry.data
    geometry.data = undefined
    try {
      const { client, lastSearch } = renderPage({ search: { view: 'analysis', selectedGroup: 'g-tm' }, read })
      // The values are in (the group's details count its members only from them), the names are not: the view waits,
      // on the map's saved series. Checked: with the settling flag off, the group is dropped here.
      expect(await screen.findByText('5 of 5 members have data')).toBeInTheDocument()
      expect(screen.getByRole('status', { name: 'Loading…' })).toBeInTheDocument()
      expect(lastSearch().selectedGroup).toBe('g-tm')
      await act(async () => {
        client.setQueryData(mapViewerUatNamesQueryOptions('UAT').queryKey, ALL_PLACES)
      })
      expect(await screen.findByRole('heading', { level: 2, name: 'Analysis: Cheltuieli' })).toBeInTheDocument()
      await act(async () => {})
      expect(lastSearch().selectedGroup).toBe('g-tm')
    } finally {
      geometry.data = shapes
    }
  })

  it('drops the address’s group with a series the reader picks while the places’ names are on their way (Astra r2)', async () => {
    const read = recordedRead((state) => {
      state.activeSeriesId = 'expenses-metro'
    })
    matching(...DESKTOP)
    const shapes = geometry.data
    geometry.data = undefined
    try {
      const { client, lastSearch } = renderPage({ search: { view: 'analysis', selectedGroup: 'g-tm' }, read })
      expect(await screen.findByText('5 of 5 members have data')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Data series' })).getByRole('radio', { name: /^Cheltuieli(?! pe)/u }))
      // In the same address change as the series.
      expect(lastSearch()).toMatchObject({ series: 'expenses', selectedGroup: undefined })
      await act(async () => {
        client.setQueryData(mapViewerUatNamesQueryOptions('UAT').queryKey, ALL_PLACES)
      })
      await act(async () => {})
      expect(lastSearch().selectedGroup).toBeUndefined()
    } finally {
      geometry.data = shapes
    }
  })

  it('selects the UAT of today’s shared links (selectedSiruta), and clears it into the address', async () => {
    const { lastSearch } = renderPage({ search: { selectedSiruta: 155243 } })
    expect(screen.getByTestId('map')).toHaveAttribute('data-selected', JSON.stringify({ kind: 'uat', siruta: '155243' }))
    fireEvent.click((await screen.findAllByRole('button', { name: 'Close' }))[0]!)
    expect(lastSearch()).toEqual({ selectedSiruta: undefined, selectedGroup: undefined })
  })

  it('opens today’s links on their saved view (mapCenter, mapZoom), and fits Romania without them', () => {
    const { unmount } = renderPage({ search: { mapCenter: [45.75, 21.23], mapZoom: 9 } })
    expect(screen.getByTestId('map')).toHaveAttribute('data-start-view', JSON.stringify({ center: [45.75, 21.23], zoom: 9 }))
    unmount()
    renderPage()
    expect(screen.getByTestId('map')).toHaveAttribute('data-start-view', 'null')
  })

  it('writes where the reader moved the map to the address, 300 ms on, every other key kept; Table and back opens it there (Astra 8)', () => {
    vi.useFakeTimers()
    try {
      const { lastSearch, onSearchChangeCalls } = renderPage({ search: { series: 'expenses', selectedSiruta: '155243' } })
      fireEvent.click(screen.getByRole('button', { name: 'reader moves the map' }))
      act(() => vi.advanceTimersByTime(299))
      expect(lastSearch().mapCenter).toBeUndefined()
      act(() => vi.advanceTimersByTime(1))
      expect(lastSearch()).toEqual({ series: 'expenses', selectedSiruta: '155243', mapCenter: [45.7489, 21.2272], mapZoom: 8.46 })
      // A move just before the switch to Table is written with it, in the same address change, not lost.
      fireEvent.click(screen.getByRole('button', { name: 'reader moves the map' }))
      const views = () => screen.getAllByLabelText('View')[0]!
      const changes = onSearchChangeCalls()
      fireEvent.click(within(views()).getByRole('radio', { name: 'Table' }))
      expect(onSearchChangeCalls()).toBe(changes + 1)
      expect(lastSearch()).toMatchObject({ view: 'table', mapCenter: [45.7489, 21.2272], mapZoom: 8.46 })
      fireEvent.click(within(views()).getByRole('radio', { name: 'Map' }))
      expect(screen.getByTestId('map')).toHaveAttribute('data-start-view', JSON.stringify({ center: [45.7489, 21.2272], zoom: 8.46 }))
    } finally {
      vi.useRealTimers()
    }
  })

  it('zooms with the buttons through the map, and its reset clears the view from the address, every other key kept, in place', () => {
    for (const action of Object.values(mapZoom)) action.mockClear()
    vi.useFakeTimers()
    try {
      const { lastSearch, onSearchChangeCalls } = renderPage({ search: { series: 'expenses', selectedSiruta: '155243', mapCenter: [45.75, 21.23], mapZoom: 9 } })
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
      fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
      expect(mapZoom.zoomIn).toHaveBeenCalledTimes(1)
      expect(mapZoom.zoomOut).toHaveBeenCalledTimes(1)
      // A move whose end is still waiting to be written when the reader resets: dropped, never written after the reset.
      fireEvent.click(screen.getByRole('button', { name: 'reader moves the map' }))
      const changes = onSearchChangeCalls()
      fireEvent.click(screen.getByRole('button', { name: 'Show the whole country' }))
      expect(mapZoom.reset).toHaveBeenCalledTimes(1)
      expect(onSearchChangeCalls()).toBe(changes + 1)
      expect(lastSearch()).toEqual({ series: 'expenses', selectedSiruta: '155243', mapCenter: undefined, mapZoom: undefined })
      act(() => vi.advanceTimersByTime(1000))
      expect(onSearchChangeCalls()).toBe(changes + 1)
      expect(screen.getByTestId('map')).toHaveAttribute('data-start-view', 'null')
    } finally {
      vi.useRealTimers()
    }
  })

  it('puts Copy link above About in the settings panel, and the editable copy for a signed-in reader only', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    const panel = document.querySelector('[data-settings-panel]') as HTMLElement
    const rows = within(panel)
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(rows.indexOf('Copy link')).toBeGreaterThan(-1)
    expect(rows.indexOf('Copy link')).toBeLessThan(rows.indexOf('About this map'))
    expect(rows).not.toContain('Make an editable copy')
  })

  it('copies the page’s address as it stands', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copy link' })))
    expect(writeText).toHaveBeenCalledWith(window.location.href)
  })

  it('copies the move the reader just made, not written to the address yet (Astra r2 5)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const writeText = vi.fn(async (_text: string) => undefined)
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      const { onSearchChangeCalls } = renderPage({ search: { series: 'expenses' } })
      fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
      fireEvent.click(screen.getByRole('button', { name: 'reader moves the map' }))
      const changes = onSearchChangeCalls()
      await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copy link' })))
      const copied = new URL(writeText.mock.calls[0]?.[0] ?? '')
      expect(copied.pathname).toBe(window.location.pathname)
      expect(JSON.parse(copied.searchParams.get('mapCenter') ?? 'null')).toEqual([45.7489, 21.2272])
      expect(copied.searchParams.get('mapZoom')).toBe('8.46')
      expect(copied.searchParams.get('series')).toBe('expenses')
      // The copy does not write it: the pending write still does, once.
      expect(onSearchChangeCalls()).toBe(changes)
    } finally {
      vi.useRealTimers()
    }
  })

  it('never writes a move reported after the page went away (a glide cut short by leaving the route, Astra r2 2)', () => {
    vi.useFakeTimers()
    try {
      const { onSearchChangeCalls, unmount } = renderPage()
      const report = mapReports.onViewportChange
      const changes = onSearchChangeCalls()
      unmount()
      report?.({ center: [45.75, 21.23], zoom: 9 })
      act(() => vi.advanceTimersByTime(1000))
      expect(onSearchChangeCalls()).toBe(changes)
    } finally {
      vi.useRealTimers()
    }
  })

  it('ends a gliding move at the view switch and writes where it got to with the view, in one address change (Astra r2 2)', () => {
    const { lastSearch, onSearchChangeCalls } = renderPage({ search: { series: 'expenses' } })
    // The map ends its glide when asked, reporting where it got to, as MapLibre's `stop()` ends a reader's move.
    mapZoom.settle.mockImplementationOnce(() => mapReports.onViewportChange?.({ center: [45.748912, 21.227187], zoom: 8.4567 }))
    const changes = onSearchChangeCalls()
    fireEvent.click(within(screen.getAllByLabelText('View')[0]!).getByRole('radio', { name: 'Table' }))
    expect(mapZoom.settle).toHaveBeenCalled()
    expect(onSearchChangeCalls()).toBe(changes + 1)
    expect(lastSearch()).toEqual({ series: 'expenses', view: 'table', mapCenter: [45.7489, 21.2272], mapZoom: 8.46 })
  })

  it('copies the displayed title after a rename and keeps the English editor address', () => {
    auth.isSignedIn = true
    renderPage({ read: recordedRead((state) => { state.mapName = 'Old snapshot title' }) })
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make an editable copy' }))
    expect(handoff).toHaveBeenCalledWith({ mapDescription: publicRead.data.description, mapState: expect.objectContaining({ mapName: `${TITLE} (copy)` }) })
    expect(navigate).toHaveBeenCalledWith({ to: '/maps/editor/new', search: { lang: 'en', cloneRef: 'clone-ref' } })
  })

  it.each([
    ['Buget', 'Buget (copie)'],
    ['Untitled map', ''],
  ])('uses the editor copy formatter for a Romanian reader copying “%s”', (title, mapName) => {
    auth.isSignedIn = true
    vi.spyOn(mapsSearch, 'useMapsLangSearch').mockReturnValue(mapsSearch.mapsLangSearch('ro'))
    vi.spyOn(copyTitles, 'getAdvancedMapDatasetCopyTitle').mockImplementation((name) => `${name} (copie)`)
    const read = structuredClone(publicRead.data)
    read.title = title
    read.snapshot.state.mapName = 'Untitled map'
    renderPage({ read })
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make an editable copy' }))
    expect(handoff).toHaveBeenCalledWith(expect.objectContaining({ mapState: expect.objectContaining({ mapName }) }))
    expect(navigate).toHaveBeenCalledWith({ to: '/maps/editor/new', search: { cloneRef: 'clone-ref' } })
  })

  it('puts the same actions in the phone’s options sheet', () => {
    wide(false)
    auth.isSignedIn = true
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Options' }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Make an editable copy' })).toBeInTheDocument()
    expect(within(sheet).getByRole('radio', { name: 'Analysis' })).toBeInTheDocument()
  })

  it.each(['Escape', 'Close'] as const)('gives the focus back to Options when the phone sheet closes by %s, as Safari does not focus a clicked button (Astra 15)', async (how) => {
    wide(false)
    renderPage()
    const options = screen.getByRole('button', { name: 'Options' })
    // A click alone, with no focus on the button: what Safari does.
    fireEvent.click(options)
    const sheet = screen.getByRole('dialog')
    if (how === 'Escape') fireEvent.keyDown(sheet, { key: 'Escape' })
    else {
      const closes = within(sheet).getAllByRole('button', { name: 'Close' })
      fireEvent.click(closes[closes.length - 1]!)
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(options).toHaveFocus()
  })

  // The population series needs shapes for its values too. Isolate a failure of the analysis names alone.
  const withoutPopulation = () => recordedRead((state) => {
    state.series = state.series.filter((series) => series.id !== 'population-2021')
  })

  // The browser never reads the names itself (only the server's page carries them): the shapes are its one source.
  it.each(['fail to load', 'carry no names'])('withholds analysis when the shapes %s, retries and resumes with usable names', async (failure) => {
    const shapes = geometry.data
    geometry.data = failure === 'fail to load' ? undefined : { type: 'FeatureCollection', features: [] }
    geometry.error = failure === 'fail to load' ? new Error('offline') : null
    try {
      const { client } = renderPage({ read: withoutPopulation(), search: { view: 'analysis', series: 'expenses' } })
      expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't load the map boundaries for this analysis.")
      expect(document.querySelector('[data-analysis-report]')).toBeNull()
      expect(document.querySelector('[data-viewer-frame]')).toHaveClass('flex-1', 'min-h-90')
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(geometry.refetch).toHaveBeenCalledTimes(1)
      await act(async () => {
        client.setQueryData(mapViewerUatNamesQueryOptions('UAT').queryKey, ALL_PLACES)
      })
      await waitFor(() => expect(document.querySelector('[data-analysis-report]')).not.toBeNull())
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      geometry.data = shapes
      geometry.error = null
    }
  })

  it('keeps the analysis when a background read fails with cached shapes', async () => {
    geometry.error = new Error('offline')
    try {
      renderPage({ read: withoutPopulation(), search: { view: 'analysis', series: 'expenses' } })
      await waitFor(() => expect(document.querySelector('[data-analysis-report]')).not.toBeNull())
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      geometry.error = null
    }
  })

  it('on a phone, gives the map, the table and the analysis the whole height down to the dock', () => {
    wide(false)
    renderPage({ search: { view: 'table' } })
    const frame = () => document.querySelector('[data-viewer-frame]') as HTMLElement
    expect(frame()).toHaveClass('flex-1', 'min-h-90')
    expect(frame().className).not.toContain('max-md:')
    fireEvent.click(screen.getByRole('button', { name: 'Options' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Map' }))
    expect(frame()).toHaveClass('flex-1', 'min-h-90')
    expect(frame().className).not.toContain('max-md:')
  })

  it('shows the map unavailable scene for an unknown or unpublished map', async () => {
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Public map not found', 404))
    renderPage({ seeded: false })
    expect(await screen.findByRole('heading', { level: 1, name: UNAVAILABLE })).toBeInTheDocument()
    expect(screen.getByText('Its author may have made it private or deleted it, or the link may have a typo.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('shows a read that failed for another reason as the torn page, whose retry reads the map again', async () => {
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Service unavailable', 503))
    renderPage({ seeded: false })
    expect(await screen.findByRole('heading', { level: 1, name: "We couldn't load the map" })).toBeInTheDocument()
    expect(screen.queryByText('Service unavailable')).not.toBeInTheDocument()
    fetchPayload.mockResolvedValue(publicRead.data)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument()
  })

  it('keeps the map and its figures when a new read of it comes back without them', async () => {
    const { client } = renderPage({ search: { view: 'table' } })
    await waitFor(() => expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(0))
    const rows = document.querySelectorAll('tbody tr').length
    const { groupedSeriesData: _figures, ...read } = publicRead.data
    fetchPayload.mockResolvedValue(read)
    await act(async () => {
      await client.refetchQueries({ queryKey: ['advanced-map-analytics', 'public', PUBLIC_ID] })
      // Until the page has drawn the answer.
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(fetchPayload).toHaveBeenCalled()
    expect(document.querySelectorAll('tbody tr')).toHaveLength(rows)
    expect(fetchGrouped).not.toHaveBeenCalled()
  })

  it("shows the unavailable card once a refetch confirms the cached map is gone (404), leaves the map's title and says so (Astra 1)", async () => {
    const onUnavailable = vi.fn()
    const { client } = renderPage({ onUnavailable })
    expect(screen.getByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument()
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Public map not found', 404))
    document.title = 'Transparenta.eu'
    await act(async () => {
      await client.refetchQueries({ queryKey: ['advanced-map-analytics', 'public', PUBLIC_ID] })
    })
    expect(await screen.findByRole('heading', { level: 1, name: UNAVAILABLE })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: TITLE })).not.toBeInTheDocument()
    expect(document.title).toBe('Transparenta.eu')
    expect(onUnavailable).toHaveBeenCalledTimes(1)
  })

  it('keeps a map the API said is gone unavailable through a later failure of another kind, until a read succeeds (Astra r2 1)', async () => {
    const onAvailable = vi.fn()
    const { client } = renderPage({ onAvailable })
    const refetch = () => act(async () => void (await client.refetchQueries({ queryKey: ['advanced-map-analytics', 'public', PUBLIC_ID] })))
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Public map not found', 404))
    await refetch()
    expect(await screen.findByRole('heading', { level: 1, name: UNAVAILABLE })).toBeInTheDocument()
    // The reader comes back while the API is down: the copy the cache still holds is not shown again.
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Service unavailable', 503))
    await refetch()
    await refetch()
    expect(screen.getByRole('heading', { level: 1, name: UNAVAILABLE })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: TITLE })).not.toBeInTheDocument()
    // Republished: the map is shown again, and the route is told (it makes the head again).
    onAvailable.mockClear()
    fetchPayload.mockResolvedValue(publicRead.data)
    await refetch()
    expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument()
    expect(onAvailable).toHaveBeenCalled()
  })

  it('shows its frame while the map is read, never an untitled map', async () => {
    let answer: (read: unknown) => void = () => {}
    fetchPayload.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    document.title = 'Transparenta.eu'
    renderPage({ seeded: false })
    expect(screen.getByRole('status', { name: 'Loading…' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(document.title).toBe('Transparenta.eu')
    await act(async () => answer(publicRead.data))
    expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument()
  })

  it('opens a map that came without its figures on its title, and reads them itself, once', async () => {
    const { groupedSeriesData: figures, ...read } = publicRead.data
    let answer: (figures: unknown) => void = () => {}
    fetchGrouped.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    renderPage({ read, search: { view: 'table' } })
    expect(screen.getByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument()
    expect(document.querySelectorAll('tbody tr')).toHaveLength(0)
    await act(async () => answer(figures))
    await waitFor(() => expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(0))
    // With a time limit: a visitor is told in the end, never left waiting.
    expect(fetchGrouped).toHaveBeenCalledExactlyOnceWith(expect.anything(), { signal: expect.any(AbortSignal) })
  })

  it('keeps waiting while the browser is offline, and never calls figures it has not read „no data"', async () => {
    onlineManager.setOnline(false)
    const { groupedSeriesData: _figures, ...read } = publicRead.data
    renderPage({ read, search: { view: 'table' } })
    expect(screen.getByRole('status', { name: 'Loading…' })).toBeInTheDocument()
    expect(document.querySelectorAll('tbody tr')).toHaveLength(0)
    await act(async () => onlineManager.setOnline(true))
    await waitFor(() => expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(0))
  })

  it.each([
    ['map', true],
    ['table', true],
    ['analysis', true],
    ['map', false],
    ['table', false],
    ['analysis', false],
  ] as const)('on a failed values request, the %s view shows the failure with a retry (wide: %s), never an endless skeleton (Astra 10)', async (view, isWide) => {
    wide(isWide)
    const read = recordedRead((state) => {
      ;(state.series.find((series) => series.id === 'expenses') as { filter: Record<string, unknown> }).filter.normalization = 'per_capita'
    })
    fetchGrouped.mockRejectedValue(new MapSeriesRequestError('down', { status: 503, code: 'ServiceUnavailable' }))
    renderPage({ search: { view }, read })
    const failure = await screen.findByTestId('values-failed')
    expect(within(failure).getByRole('alert')).toBeInTheDocument()
    // In the Analysis view, centred in the column (its width), not in the room right of the column's left edge.
    if (view === 'analysis') expect(failure).toHaveClass('md:max-w-5xl')
    else expect(failure).not.toHaveClass('md:max-w-5xl')
    expect(screen.queryByRole('status', { name: 'Loading…' })).not.toBeInTheDocument()
    // One alert on the page, in the view's own room at every width.
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    fetchGrouped.mockResolvedValue(publicRead.data.groupedSeriesData)
    const calls = fetchGrouped.mock.calls.length
    fireEvent.click(within(failure).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(fetchGrouped.mock.calls.length).toBeGreaterThan(calls))
    await waitFor(() => expect(screen.queryByTestId('values-failed')).not.toBeInTheDocument())
  })

  it('names the tab after the map', () => {
    renderPage()
    expect(document.title).toBe(`${TITLE} — Transparenta.eu`)
  })
})

describe('MapViewerPublicPage: one values request per visit (lead decision 8)', () => {
  it('asks for a stale group’s values once, 400 then 200, however often the view changes', async () => {
    // A per-inhabitant series with a group set: the saved bundle cannot serve it (S1's case), so the page asks.
    const read = recordedRead((state) => {
      ;(state.series.find((series) => series.id === 'expenses') as { filter: Record<string, unknown> }).filter.normalization = 'per_capita'
    })
    fetchGrouped.mockImplementation(async (request: { groups?: unknown[] }) => {
      if (request.groups?.length) throw new MapSeriesRequestError('stale group member', { status: 400, code: 'InvalidInputError' })
      return publicRead.data.groupedSeriesData
    })
    renderPage({ read })
    await waitFor(() => expect(fetchGrouped).toHaveBeenCalledTimes(2))
    // One time limit for the try, not a new one for its second request.
    expect(fetchGrouped.mock.calls[1]![1].signal).toBe(fetchGrouped.mock.calls[0]![1].signal)
    const views = () => screen.getAllByLabelText('View')[0]!
    for (const name of ['Table', 'Analysis', 'Map', 'Table']) {
      fireEvent.click(within(views()).getByRole('radio', { name }))
      await act(async () => undefined)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchGrouped).toHaveBeenCalledTimes(2)
    expect(fetchGrouped.mock.calls.map(([request]) => Boolean((request as { groups?: unknown[] }).groups?.length))).toEqual([true, false])
  })
})
