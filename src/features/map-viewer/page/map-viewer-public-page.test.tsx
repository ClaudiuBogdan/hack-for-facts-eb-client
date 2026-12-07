import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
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
}))
// No WebGL in jsdom: the map is a marked box that reports its selection.
vi.mock('../map/map-viewer-map-lazy', () => ({
  MapViewerMapPlace: () => <div data-testid="map-place" />,
  MapViewerMapLazy: ({ selected, startView }: { selected: unknown; startView?: unknown }) => (
    <div data-testid="map" data-selected={JSON.stringify(selected)} data-start-view={JSON.stringify(startView ?? null)} />
  ),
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
function renderPage({ search = {}, read = recordedRead(), seeded = true }: { search?: Record<string, unknown>; read?: unknown; seeded?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['geoJsonData', 'UAT', '/geojson/uat-2026-10-28.json'], geometry.data)
  if (seeded) client.setQueryData(['advanced-map-analytics', 'public', PUBLIC_ID], decodePublicMapPayload(read))
  const searches: Record<string, unknown>[] = []
  function Harness() {
    const [current, setCurrent] = useState<Record<string, unknown>>(search)
    searches.push(current)
    return <MapViewerPublicPage publicId={PUBLIC_ID} search={current} onSearchChange={(update) => setCurrent((previous) => update(previous))} />
  }
  const view = render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  )
  return { ...view, client, lastSearch: () => searches[searches.length - 1] ?? {} }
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

  it('shows the map unavailable card for an unknown or unpublished map', async () => {
    fetchPayload.mockRejectedValue(new AdvancedMapAnalyticsApiError('Public map not found', 404))
    renderPage({ seeded: false })
    expect(await screen.findByText('Public map unavailable')).toBeInTheDocument()
    expect(screen.getByText('This map does not exist or is no longer public.')).toBeInTheDocument()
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
