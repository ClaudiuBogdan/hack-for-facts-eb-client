import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToString } from 'react-dom/server'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import publicRead from '../model/__fixtures__/public-read-test-map.json'

vi.mock('maplibre-gl', () => {
  throw new Error('MapLibre must not load on the server')
})
vi.mock('@/lib/auth', () => ({ useOptionalUser: () => null, hasAuthSession: () => false, useAuth: () => ({ isSignedIn: false }) }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: unknown }) => <a href="/">{children as never}</a>,
}))

type RecordedState = Record<string, unknown> & { series: Array<Record<string, unknown>> }

function recordedRead(edit?: (state: RecordedState) => void): unknown {
  const data = structuredClone(publicRead.data) as unknown as { snapshot: { state: RecordedState } }
  edit?.(data.snapshot.state)
  return data
}

const setPopulation = (enabled: boolean) => (state: RecordedState) => {
  const population = state.series.find((series) => series.id === 'population-2021')
  if (!population) throw new Error('The recorded map has no population series.')
  population.enabled = enabled
}
const withoutPopulation = setPopulation(false)

/** The page as the server renders it, from the cache the route's loader filled (the map, and the rows' names when it read them). */
async function serverHtml({ read, search, names = true }: { read: unknown; search: Record<string, unknown>; names?: boolean }): Promise<string> {
  const { MapViewerPublicPage } = await import('./map-viewer-public-page')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['advanced-map-analytics', 'public', '73dyMJXG1FLg'], decodePublicMapPayload(read))
  if (names) client.setQueryData(['map-viewer-uat-names', 'UAT'], [['155243', 'Municipiu Timișoara', 'Timiș']])
  return renderToString(
    <QueryClientProvider client={client}>
      <MapViewerPublicPage publicId="73dyMJXG1FLg" search={search} onSearchChange={() => {}} />
    </QueryClientProvider>,
  )
}

/** The names of every place the TEST map's values are for: the report counts only the map's places (Astra r1 8). */
const ALL_PLACES = publicRead.data.groupedSeriesData.payload.data
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => {
    const code = row.split(',')[0]!
    return code === '155243' ? [code, 'Municipiu Timișoara', 'Timiș'] : [code, `UAT ${code}`, 'Test']
  })

/** The page as the server streams it, once every lazy part (the Analysis view's code) has arrived. */
async function streamedHtml({ read, search, names = [['155243', 'Municipiu Timișoara', 'Timiș']] }: { read: unknown; search: Record<string, unknown>; names?: unknown }): Promise<string> {
  const { MapViewerPublicPage } = await import('./map-viewer-public-page')
  const { renderToReadableStream } = await import('react-dom/server')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['advanced-map-analytics', 'public', '73dyMJXG1FLg'], decodePublicMapPayload(read))
  client.setQueryData(['map-viewer-uat-names', 'UAT'], names)
  const stream = await renderToReadableStream(
    <QueryClientProvider client={client}>
      <MapViewerPublicPage publicId="73dyMJXG1FLg" search={search} onSearchChange={() => {}} />
    </QueryClientProvider>,
  )
  await stream.allReady
  return new Response(stream).text()
}

// The server render: no window, and the shared hooks loaded afresh so they read it as the real server does.
beforeEach(() => {
  vi.stubGlobal('window', undefined)
  vi.resetModules()
})

describe('MapViewerPublicPage on the server (spec §12)', () => {
  it('renders the title, the description, the control row, the frame and the source line', async () => {
    const html = await serverHtml({ read: recordedRead(), search: {} })
    expect(html).toContain('TEST public map viewer 2026-12-06')
    expect(html).toContain(publicRead.data.description)
    expect(html).toContain('aria-label="View"')
    expect(html).toContain('aria-label="Map settings"')
    expect(html).toContain('data-viewer-frame')
    expect(html).toContain('Source: ')
  })

  it.each(['map', 'table', 'analysis'])('renders the title and no figures for a map that came without them (%s view)', async (view) => {
    const { groupedSeriesData: _figures, ...read } = recordedRead(withoutPopulation) as typeof publicRead.data
    const html = await streamedHtml({ read, search: { view } })
    expect(html).toContain('TEST public map viewer 2026-12-06')
    expect(html).toContain('Loading')
    expect(html).not.toContain('<tbody><tr')
    expect(html).not.toContain('role="alert"')
  })

  describe('a map with a refused series', () => {
    const htmlOf = (search: Record<string, unknown>, edit: (state: RecordedState) => void = withoutPopulation) => {
      const read = recordedRead((state) => {
        edit(state)
        state.series.push({ id: 'ins', type: 'ins-series', enabled: true })
        state.activeGroupWorkspaceId = undefined
      }) as { groupedSeriesData: { warnings?: unknown[] } }
      read.groupedSeriesData.warnings = [{ type: 'INS_MAP_SELECTION_REFUSED', seriesId: 'ins', message: 'The INS selection is refused.' }]
      return streamedHtml({ read, search })
    }

    it.each(['map', 'table', 'analysis'])('calls it unavailable while it is shown, never without data (%s view)', async (view) => {
      const html = await htmlOf({ series: 'ins', view })
      expect(html).toContain('Serie indisponibilă')
      for (const other of ['The series has no values.', 'have data', 'No data', 'No rows available.', 'role="alert"']) expect(html).not.toContain(other)
    })

    it('says so in the middle of the map, in the server’s HTML', async () => {
      expect(await htmlOf({ series: 'ins', view: 'map' })).toMatch(/<p role="status"[^>]*>Serie indisponibilă</)
    })

    it('says so while the population of another series still loads', async () => {
      const html = await htmlOf({ series: 'ins', view: 'map' }, setPopulation(true))
      expect(html.match(/<p role="status"[^>]*>Serie indisponibilă</g)).toHaveLength(1)
      expect(html).not.toContain('Loading data…')
    })

    it('shows the other series as ever, and the refused one as unavailable only in its own column', async () => {
      expect(await htmlOf({ series: 'expenses', view: 'map' })).not.toContain('Serie indisponibilă')
      const table = await htmlOf({ series: 'expenses', view: 'table' })
      expect(table).toContain('Municipiu Timișoara')
      expect(table).toContain('Serie indisponibilă')
    })
  })

  it('renders the zoom buttons in place over the map, inert until the map attaches itself', async () => {
    const html = await serverHtml({ read: recordedRead(), search: {} })
    const group = /<div data-map-zoom=""[^>]*>(.*?)<\/div><\/div>/.exec(html)?.[1] ?? ''
    expect(group).toContain('aria-label="Zoom in"')
    expect(group).toContain('aria-label="Zoom out"')
    expect(group).toContain('aria-label="Show the whole country"')
    expect(group.match(/aria-disabled="true"/g)).toHaveLength(3)
    expect(html).toContain('data-slot="zoom"')
  })

  it('has no zoom buttons over the Table view', async () => {
    const html = await serverHtml({ read: recordedRead(), search: { view: 'table' } })
    expect(html).not.toContain('data-map-zoom')
  })

  it('renders the Table view’s rows when the address opens it and the bundle serves every value', async () => {
    const html = await serverHtml({ read: recordedRead(withoutPopulation), search: { view: 'table' } })
    expect(html).toContain('data-map-viewer-table')
    expect(html).toContain('Municipiu Timișoara')
    expect(html).toContain('Timișoara și vecinii')
  })

  it('renders no rows for a map whose values wait for the browser (a population series)', async () => {
    const html = await serverHtml({ read: recordedRead(), search: { view: 'table' } })
    expect(html).not.toContain('Municipiu Timișoara')
    expect(html).not.toContain('Timișoara și vecinii')
  })

  it('renders the Analysis report’s sections, on the series the view settles on, when the bundle serves every value', async () => {
    // The map saved on its grouped series (4 groups): the view analyses the fullest, decided during the server's render.
    const read = recordedRead((state) => {
      withoutPopulation(state)
      state.activeSeriesId = 'expenses-metro'
    })
    const html = await streamedHtml({ read, search: { view: 'analysis' }, names: ALL_PLACES })
    expect(html).toContain('Analysis: Cheltuieli<')
    for (const section of ['distribution', 'unusual', 'groups', 'relations']) expect(html).toContain(`data-report-section="${section}"`)
    expect(html).toContain('Timișoara și vecinii')
  })

  it('renders no rows in the map view', async () => {
    const html = await serverHtml({ read: recordedRead(withoutPopulation), search: {} })
    expect(html).not.toContain('data-map-viewer-table')
  })
})
