import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport'
import { MapSeriesRequestError } from '@/lib/api/map-series'
import publicRead from '../model/__fixtures__/public-read-test-map.json'
import { MapViewerPublicPage } from './map-viewer-public-page'

const fetchPayload = vi.hoisted(() => vi.fn())
const fetchGrouped = vi.hoisted(() => vi.fn())
const fetchPopulation = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())
const auth = vi.hoisted(() => ({ isSignedIn: false }))
const analyticsProps = vi.hoisted(() => vi.fn())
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
  error: null,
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
vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-analytics-view', () => ({
  AdvancedMapAnalyticsAnalyticsView: (props: Record<string, unknown>) => {
    analyticsProps(props)
    return <div data-testid="analysis-widgets" />
  },
}))

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> }

function recordedRead(edit?: (state: RecordedState) => void): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } }
  edit?.(data.snapshot.state)
  return data
}

const PUBLIC_ID = '73dyMJXG1FLg'
const TITLE = 'TEST public map viewer 2026-12-06'
const UNAVAILABLE = "This map isn't public (or no longer is)"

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
}: { search?: Record<string, unknown>; read?: unknown; seeded?: boolean; onUnavailable?: () => void; onAvailable?: () => void } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['geoJsonData', 'UAT', '/geojson/uat-2026-10-28.json'], geometry.data)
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
  analyticsProps.mockReset()
  handoff.mockClear()
  auth.isSignedIn = false
  wide(true)
})

afterEach(() => {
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

  it('opens the Analysis view from the address, lazily, fed by the page’s own values', async () => {
    renderPage({ search: { view: 'analysis' } })
    expect(await screen.findByTestId('analysis-widgets')).toBeInTheDocument()
    const props = analyticsProps.mock.lastCall?.[0] as Record<string, unknown>
    expect(props.readOnly).toBe(true)
    expect((props.valuesBySeriesId as Map<string, Map<string, string>>).get('expenses')?.get('155243')).toBeDefined()
    expect((props.uatMetadataBySirutaCode as Map<string, { uatName: string }>).get('155243')?.uatName).toBe('Timișoara')
    expect(fetchGrouped).not.toHaveBeenCalled()
  })

  it("gives Analysis every published series with its unit, so a widget saved against another set's series charts it (Astra 5)", async () => {
    const read = recordedRead((state) => {
      state.series.push({
        ...state.series.find((series) => series.id === 'expenses-metro')!,
        id: 'expenses-far',
        label: 'Cheltuieli pe macroregiune',
        unit: 'RON',
        groupWorkspaceId: 'ws-test-far',
      })
      // The distribution widget saved against the other set's series.
      ;(state.analyticsWidgets as Array<Record<string, unknown>>).find((widget) => widget.key === 'distribution')!.seriesId = 'expenses-far'
    })
    renderPage({ search: { view: 'analysis' }, read })
    expect(await screen.findByTestId('analysis-widgets')).toBeInTheDocument()
    const props = analyticsProps.mock.lastCall?.[0] as {
      series: Array<{ id: string }>
      unitsBySeriesId: Map<string, string | undefined>
      valuesBySeriesId: Map<string, Map<string, string>>
    }
    expect(props.series.map((series) => series.id)).toContain('expenses-far')
    expect(props.unitsBySeriesId.get('expenses-far')).toBe('RON')
    expect(props.valuesBySeriesId.get('expenses-far')?.get('g-vest')).toBeDefined()
    expect((props as unknown as { widgets: Array<{ key: string; seriesId?: string }> }).widgets.find((widget) => widget.key === 'distribution')?.seriesId).toBe('expenses-far')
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

  it('hands the map to a new editable map, as today’s quick action, for a signed-in reader', () => {
    auth.isSignedIn = true
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make an editable copy' }))
    expect(handoff).toHaveBeenCalledWith(expect.objectContaining({ mapDescription: publicRead.data.description }))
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

  it.each([
    ['table', true],
    ['analysis', true],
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
    expect(screen.queryByRole('status', { name: 'Loading…' })).not.toBeInTheDocument()
    // One alert on the page: the title card's is for the map view.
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
