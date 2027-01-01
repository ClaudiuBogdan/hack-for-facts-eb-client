import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { mockAllIsIntersecting } from 'react-intersection-observer/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { countyShapesQueryOptions } from '@/features/statistics/hooks/use-county-shapes'
import { fetchCountyTurnout, fetchLocalityTable, fetchLocalMandates, fetchMapCounties, fetchPresident2025 } from '../../analytics/api/elections-analytics-api'
import { parseElectionsAnalyticsSearch } from '@/schemas/elections-search'
import { electionUatTableSchema } from '@/schemas/election-uat-table'
import { presidentResponseSchema } from '@/schemas/elections-results'
import { president2025Of } from '../../analytics/lib/president'
import { presidentMapOf } from '../../analytics/lib/party-map'
import { ElectionsAnalyticsPage } from '../../analytics/components/elections-analytics-page'
import { MapBand } from './front-door-map'

const vote = (label: string, value: number) => ({
  measure: 'votes', value: String(value), allocationPhase: 'none', status: 'VERIFIED', issues: [], competitor: { kind: 'independent', actorKey: null, label },
})
const tallies = (a: number, b: number) => [vote('Ana Exemplu', a), vote('Ion Exemplu', b)]
const runoff = presidentResponseSchema.parse({
  r1: null, r2: { tallies: tallies(300, 200) }, counties: { total: 3, hasMore: false, items: [
    { place: { countyCode: 'CJ' }, tallies: tallies(4, 6) },
    { place: { countyCode: 'AB' }, tallies: tallies(8, 2) },
    { place: { countyCode: 'B' }, tallies: tallies(5, 5) },
  ] },
})
const locality = electionUatTableSchema.parse({
  publicationId: '1', occurrenceKey: 'ro:presidential:2025:2025-05-18', office: 'president', requestedCountyCode: 'CJ',
  siruta: ['54975'], name: ['Localitatea Exemplu'], countyCode: ['CJ'], competitors: tallies(300, 200).map((row) => row.competitor),
  leader: [1], runnerUp: [0], leaderVotes: ['75'], runnerUpVotes: ['25'], competitorCount: [2], tied: [false], awarded: [null],
  valid: ['100'], reportedVotes: ['100'], voted: ['100'], registered: ['200'], participationPercent: [null], marginVotes: ['50'], marginPoints: ['50'],
  actorVotes: [], optionVotes: [], qualityDefaults: [], qualityExceptions: [], unmatched: { count: 0, placeKeys: [] },
})

vi.mock('../../api/elections-catalog-api', () => ({
  fetchElectionEventsPage: vi.fn(async () => ({ items: [], total: 0, hasMore: false })),
}))

vi.mock('../../analytics/api/elections-analytics-api', () => ({
  fetchLocalMandates: vi.fn(async () => ({ counties: [
    { code: 'CJ', mayors: [{ line: 'pnl', value: 40 }] },
    { code: 'AB', mayors: [{ line: 'pnl', value: 10 }, { line: 'psd', value: 10 }] },
    { code: 'B', mayors: null },
  ] })),
  fetchPresident2025: vi.fn(async () => president2025Of(runoff)),
  fetchPresidentMap: vi.fn(async () => presidentMapOf('p2025b', { n: runoff.r2, counties: runoff.counties })),
  fetchLocalityTable: vi.fn(async () => locality),
  fetchMayoralties: vi.fn(async () => ({ places: [], counties: new Map(), totals: { kept: 0, changed: 0, missing: 0, incomparable: 0 }, unmatched: 0 })),
  fetchCountyTurnout: vi.fn(async () => ({ unchecked: [], days: { p2025b: { counts: [], rates: [{ code: 'CJ', rate: 0.5 }] } } })),
  fetchMapCounties: vi.fn(async (ballot: string) => ({ ballot, counties: [{ code: 'CJ', votes: [{ line: 'psd', value: 6, share: 0.6 }], whole: 10 }] })),
}))

async function openMap() {
  const root = createRootRoute()
  const front = createRoute({ getParentRoute: () => root, path: '/alegeri', component: () => <MapBand /> })
  const analysis = createRoute({
    getParentRoute: () => root, path: '/alegeri/analize', validateSearch: parseElectionsAnalyticsSearch,
    component: () => <ElectionsAnalyticsPage search={analysis.useSearch()} onSearchChange={(search) => void router.navigate({ to: '/alegeri/analize', search })} />,
  })
  const router = createRouter({
    routeTree: root.addChildren([front, analysis]),
    history: createMemoryHistory({ initialEntries: ['/alegeri'] }),
    defaultPreload: 'intent',
    defaultPreloadDelay: 0,
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
  })
  const queryClient = createTestQueryClient()
  render(<RouterProvider router={router} />, { queryClient })
  return { map: within(await screen.findByTestId('alegeri-harta')), router, queryClient }
}

const hrefOf = (mark: Element) => {
  const url = new URL(mark.getAttribute('href')!, 'https://example.test')
  expect(url.pathname).toBe('/alegeri/analize')
  return Object.fromEntries(url.searchParams)
}

describe('the front-door county map', () => {
  it('keeps geometry and dataset reads idle until near view and reads only the selected tab', async () => {
    vi.clearAllMocks()
    const { map, queryClient } = await openMap()
    fireEvent.click(screen.getByRole('radio', { name: 'Prezența' }))
    const geometryKey = countyShapesQueryOptions().queryKey
    expect(queryClient.getQueryState(geometryKey)).toMatchObject({ status: 'pending', fetchStatus: 'idle' })
    expect(fetchCountyTurnout).not.toHaveBeenCalled()
    mockAllIsIntersecting(true)
    await map.findByLabelText('Cluj: 50.0%')
    expect(screen.getByText(/18 mai 2025, calculată din cifrele oficiale/u, { selector: 'p' })).toBeVisible()
    expect(fetchCountyTurnout).toHaveBeenCalledOnce()
    expect(fetchLocalMandates).not.toHaveBeenCalled()
    expect(fetchPresident2025).not.toHaveBeenCalled()
    expect(fetchMapCounties).not.toHaveBeenCalled()
  })

  it('ignores a drag, then pins a touch link without preloading until it is followed', async () => {
    const { map, router } = await openMap()
    mockAllIsIntersecting(true)
    const mark = await map.findByLabelText(/^Cluj:/u)
    const preload = vi.spyOn(router, 'preloadRoute')
    fireEvent.mouseEnter(mark)
    const touch = { pointerType: 'touch', pointerId: 7, clientX: 10, clientY: 10 }
    fireEvent.pointerDown(mark, touch)
    fireEvent.touchStart(mark)
    fireEvent.pointerMove(mark, { ...touch, clientX: 25 })
    fireEvent.pointerUp(mark, touch)
    fireEvent.click(mark, { detail: 1 })
    expect(router.state.location.pathname).toBe('/alegeri')
    expect(document.querySelector('[data-county-tooltip="pinned"]')).toBeNull()

    fireEvent.pointerDown(mark, touch)
    fireEvent.touchStart(mark)
    fireEvent.pointerUp(mark, touch)
    fireEvent.click(mark, { detail: 1 })
    const open = map.getByRole('link', { name: /Deschide localitățile pe hartă/u })
    expect(open).toHaveAttribute('href', mark.getAttribute('href'))
    expect(router.state.location.pathname).toBe('/alegeri')
    fireEvent.focus(open)
    fireEvent.touchStart(open)
    expect(preload).not.toHaveBeenCalled()
    fireEvent.click(open, { detail: 1 })
    await waitFor(() => expect(router.state.location.pathname).toBe('/alegeri/analize'))
  })

  it('pins a missing mayoralty reading without an action and keeps a tied county link', async () => {
    const { map, router } = await openMap()
    mockAllIsIntersecting(true)
    const missing = await map.findByLabelText('București: nu e în date')
    expect(missing).toHaveAttribute('role', 'img')
    expect(missing.querySelector('path')).toHaveClass('[stroke-dasharray:2_1]')
    fireEvent.click(missing)
    const touch = { pointerType: 'touch', pointerId: 7 }
    fireEvent.pointerDown(missing, touch)
    fireEvent.pointerUp(missing, touch)
    fireEvent.click(missing, { detail: 1 })
    const tooltip = map.getByRole('group', { name: 'București' })
    expect(tooltip).toHaveTextContent('București: nu e în date')
    expect(within(tooltip).queryByRole('link')).toBeNull()
    expect(router.state.location.pathname).toBe('/alegeri')
    expect(hrefOf(map.getByRole('link', { name: 'Alba: egalitate' }))).toEqual({
      tip: 'harta', dupa: 'primarii', nivel: 'localitati', judet: 'AB', pereche: '2020-2024',
    })
  })

  it('follows the county leader into the runoff locality reading for the national runner-up', async () => {
    const { map } = await openMap()
    mockAllIsIntersecting(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Președintele' }))
    fireEvent.click(await map.findByRole('link', { name: 'Cluj: Ion Exemplu, 60.0% din voturile raportate' }))
    const candidate = await screen.findByRole('combobox', { name: 'Candidatul' })
    expect(fetchLocalityTable).toHaveBeenCalledWith({
      occurrence: 'ro:presidential:2025:2025-05-18', office: 'president', county: 'CJ', actorKeys: [],
    }, expect.any(AbortSignal))
    expect(candidate).toHaveValue('2')
    expect(candidate).toHaveDisplayValue('Ion Exemplu')
    const row = await screen.findByRole('row', { name: /Localitatea Exemplu/u })
    expect(within(row).getByRole('cell', { name: '75.0% din voturile raportate' })).toBeInTheDocument()
  })

  it.each([
    ['Primăriile, 2024', 'Cluj: PNL, 40 de primari', { tip: 'harta', dupa: 'primarii', nivel: 'localitati', judet: 'CJ', pereche: '2020-2024' }],
    ['Președintele', 'Cluj: Ion Exemplu, 60.0% din voturile raportate', { tip: 'harta', dupa: 'putere', nivel: 'localitati', judet: 'CJ', alegere: 'p2025b', candidat: '2' }],
    ['Prezența', 'Cluj: 50.0%', null],
    ['Europarlamentare', 'Cluj: PSD, 60.0%', null],
  ] as const)('shows the county reading and the applicable destination on %s', async (mode, label, search) => {
    const { map } = await openMap()
    mockAllIsIntersecting(true)
    fireEvent.click(screen.getByRole('radio', { name: mode }))
    const county = await map.findByLabelText(label)
    expect(map.getByText('CJ')).toBeInTheDocument()
    fireEvent.pointerEnter(county, { pointerType: 'mouse' })
    expect(document.querySelector('[data-county-tooltip]')?.textContent).toBe(label)
    const missing = map.getByLabelText('Brașov: nu e în date')
    expect(missing.querySelector('path')).toHaveClass('[stroke-dasharray:2_1]')
    fireEvent.focus(missing)
    expect(document.querySelector('[data-county-tooltip]')?.textContent).toBe('Brașov: nu e în date')
    if (search) expect(hrefOf(county)).toEqual(search)
    else expect(map.getByRole('group').querySelector('a, [role="button"]')).toBeNull()
    if (mode === 'Președintele') {
      expect(hrefOf(map.getByLabelText(/^Alba:/u))).toEqual({ tip: 'harta', dupa: 'putere', nivel: 'localitati', judet: 'AB', alegere: 'p2025b' })
      expect(map.getByRole('img', { name: 'București: egalitate' })).toBeInTheDocument()
      expect(missing).toHaveAttribute('role', 'img')
    }
  })
})
