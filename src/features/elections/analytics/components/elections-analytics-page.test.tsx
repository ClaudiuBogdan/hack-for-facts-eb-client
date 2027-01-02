import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useMayoralties } from '../hooks/use-elections-analytics'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import {
  localMandatesResponseSchema,
  countyCouncilResponseSchema,
  countyMayorRacesResponseSchema,
  partyHistoryResponseSchema,
  partyResultsResponseSchema,
  placeTurnoutResponseSchema, referendumsResponseSchema } from '@/schemas/elections-results'
import turnoutFixture from '../lib/fixtures/turnout-1990-2025.json'
import { countyPlacesOf, countyTurnoutOf, countyTurnoutResponseSchema, turnoutDaysOf, turnoutDaysResponseSchema } from '../lib/turnout'
import type { ElectionsAnalyticsSearch } from '@/schemas/elections-search'
import fixture from '../lib/fixtures/local-2024-mandates.json'
import racesFixture from '../lib/fixtures/local-2024-mayor-races.json'
import partiesFixture from '../lib/fixtures/national-party-results.json'
import historyFixture from '../lib/fixtures/national-party-history.json'
import { countyCouncilOf, localMandatesOf } from '../lib/mandates'
import { partyHistoryOf, partyResultsOf } from '../lib/parties'
import { countyRacesOf } from '../lib/races'
import type { Line } from '../lib/lines'
import type { MapCounties, PlaceLines, PresidentMap } from '../lib/party-map'

const { readEdition, fetchMayoralties, fetchLocalMandates, fetchCountyCouncil, fetchCountyMayorRaces, fetchPartyResults, fetchPartyHistory, fetchTurnoutDays, fetchCountyTurnout, fetchPlaceTurnout, fetchMapCounties, fetchPresidentMap, fetchLocalityTable, fetchElectionEvents, fetchReferendums, fetchReferendumCounties } = vi.hoisted(() => ({
  readEdition: vi.fn(),
  fetchMayoralties: vi.fn(),
  fetchReferendums: vi.fn(),
  fetchReferendumCounties: vi.fn(),
  fetchPartyHistory: vi.fn(),
  fetchMapCounties: vi.fn(),
  fetchPresidentMap: vi.fn(),
  fetchLocalityTable: vi.fn(),
  fetchLocalMandates: vi.fn(),
  fetchCountyCouncil: vi.fn(),
  fetchCountyMayorRaces: vi.fn(),
  fetchPartyResults: vi.fn(),
  fetchTurnoutDays: vi.fn(),
  fetchCountyTurnout: vi.fn(),
  fetchPlaceTurnout: vi.fn(),
  fetchElectionEvents: vi.fn(),
}))

const countyViewport = vi.hoisted(() => ({ near: true, imports: vi.fn(), options: [] as ({ rootMargin?: string; skip?: boolean } | undefined)[] }))
// As the real hook: a skipped observer is not attached, so it never reports the section in view.
vi.mock('react-intersection-observer', () => ({
  useInView: (options?: { rootMargin?: string; skip?: boolean }) => {
    countyViewport.options.push(options)
    return { ref: () => undefined, inView: !options?.skip && countyViewport.near }
  },
}))
vi.mock('@/lib/graphql/graphql-client', async (original) => ({
  ...await original<typeof import('@/lib/graphql/graphql-client')>(),
  graphqlQuery: vi.fn().mockResolvedValue({ electionIssueDescriptions: [
    { code: 'PROTOCOL_LIST_TOTAL', description: 'Descriere exemplu.' },
    { code: 'HISTORICAL_UAT_BOUNDARIES', description: 'Descriere exemplu pentru limitele istorice.' },
  ] }),
}))

const geometryImports = vi.hoisted(() => vi.fn())
vi.mock('@/lib/chunk-recovery', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/chunk-recovery')>()
  return { ...original, quietImport: <T,>(load: () => Promise<T>) => {
    if (load.toString().includes('uat-map-geometry')) geometryImports()
    if (load.toString().includes('county-shapes.json')) countyViewport.imports()
    return original.quietImport(load)
  } }
})

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    className,
    onClick,
    ...rest
  }: {
    readonly children: ReactNode
    readonly params?: { readonly siruta?: string }
    readonly to: string
    readonly search?: unknown
    readonly className?: string
    readonly onClick?: () => void
    readonly 'aria-current'?: 'location' | 'page'
  }) => (
    <a
      href={params?.siruta ? to.replace('$siruta', params.siruta) : to}
      className={className}
      aria-current={rest['aria-current']}
      // The address the link writes, from an empty one: what a test can read of a search function.
      data-search={typeof search === 'function' ? JSON.stringify((search as (previous: object) => object)({})) : undefined}
      // The same, from an address that names the map's election and party: what a link keeps or drops of them.
      data-search-carry={typeof search === 'function' ? JSON.stringify((search as (previous: object) => object)({ alegere: 'eu2024', partid: 'aur' })) : undefined}
      onClick={(event) => {
        event.preventDefault()
        onClick?.()
      }}
    >
      {children}
    </a>
  ),
}))
vi.mock('../api/elections-analytics-api', () => ({
  mayoraltyEditionQueryOptions: (year: string, county?: string) => ({
    queryKey: ['mayoralty-edition', year, county], queryFn: () => readEdition(year, county), staleTime: Infinity,
  }),
  fetchMayoralties, fetchLocalMandates, fetchCountyCouncil, fetchCountyMayorRaces, fetchPartyResults, fetchPartyHistory, fetchTurnoutDays, fetchCountyTurnout, fetchPlaceTurnout, fetchMapCounties, fetchPresidentMap, fetchLocalityTable, fetchReferendums, fetchReferendumCounties }))
// The analysis page reads every event in one page; the same mock answers it.
vi.mock('../../api/elections-catalog-api', () => ({ fetchElectionEventsPage: (_page: number, _size: number, signal?: AbortSignal) => fetchElectionEvents({}, signal) }))

const { ElectionsAnalyticsPage } = await import('./elections-analytics-page')

const MANDATES = localMandatesOf(localMandatesResponseSchema.parse(fixture.mandates))
const CJ_COUNCIL = countyCouncilOf(countyCouncilResponseSchema.parse(fixture.countyCouncilCJ))
const CJ_RACES = countyRacesOf([countyMayorRacesResponseSchema.parse(racesFixture.CJ)])
const PARTIES = partyResultsOf(partyResultsResponseSchema.parse(partiesFixture))
const HISTORY = partyHistoryOf(partyHistoryResponseSchema.parse(historyFixture))
const TURNOUT_DAYS = turnoutDaysOf(turnoutDaysResponseSchema.parse(turnoutFixture.days))
const COUNTY_TURNOUT = countyTurnoutOf(countyTurnoutResponseSchema.parse(turnoutFixture.counties))
const CJ_PLACES = countyPlacesOf([placeTurnoutResponseSchema.parse(turnoutFixture.placesCJ)])
/** Small county figures for the Hartă view: Cluj and Alba, with SOS only in 2024. */
const place = (code: string, rows: readonly (readonly [Line, number])[], name?: string): PlaceLines => ({
  code,
  ...(name ? { name } : {}),
  votes: rows.map(([line, value]) => ({ line, value, suspect: false })),
  whole: rows.reduce((sum, [, value]) => sum + value, 0),
  verified: true,
})
const MAPS: Readonly<Record<'c2012' | 'c2020' | 'c2024' | 'eu2024' | 'lc2024', MapCounties>> = {
  c2012: { ballot: 'c2012', counties: [place('CJ', [['usl', 50], ['ard', 30], ['other', 20]]), place('AB', [['usl', 70], ['ard', 10], ['other', 20]])] },
  c2024: { ballot: 'c2024', actors: { psd: ['partidul-social-democrat'], pnl: ['partidul-national-liberal'] }, counties: [place('CJ', [['psd', 20], ['pnl', 30], ['sos', 10], ['other', 40]]), place('AB', [['psd', 50], ['pnl', 20], ['sos', 5], ['other', 25]])] },
  c2020: { ballot: 'c2020', counties: [place('CJ', [['psd', 30], ['pnl', 30], ['other', 40]]), place('AB', [['psd', 40], ['pnl', 40], ['other', 20]])] },
  eu2024: { ballot: 'eu2024', counties: [place('CJ', [['aur', 25], ['psdpnl', 50], ['other', 25]]), place('AB', [['aur', 20], ['psdpnl', 60], ['other', 20]])] },
  lc2024: { ballot: 'lc2024', counties: [place('CJ', [['pnl', 40], ['psd', 30], ['other', 30]])] },
}
const LOCALITY_TABLE = {
  siruta: ['54975'], name: ['Localitatea Exemplu'], countyCode: ['CJ'], valid: ['100'], voted: ['40'], registered: ['80'], participationPercent: [null],
  reportedVotes: ['50'], optionVotes: [], actorVotes: [{ actorKey: 'partidul-social-democrat', votes: ['15'], share: [null] }], leader: [0], runnerUp: [1], leaderVotes: ['60'], runnerUpVotes: ['40'],
  competitors: [{ kind: 'party', label: 'Lista Exemplu A', actorKey: null }, { kind: 'party', label: 'Lista Exemplu B', actorKey: null }],
  tied: [false], competitorCount: [2], marginPoints: ['20'], marginVotes: ['20'], qualityDefaults: [], qualityExceptions: [], unmatched: { count: 1, placeKeys: ['uat:9999'] },
}
/** A presidential round: a party's candidate, two independents (made-up names), as the map's read folds them. */
const PRESIDENT: PresidentMap = {
  ballot: 'p2025a',
  candidates: [
    { label: 'AUR', line: 'aur', votes: 100 },
    { label: 'POPESCU ION', line: 'ind', votes: 90 },
    { label: 'IONESCU ANA', line: 'ind', votes: 80 },
  ],
  counties: [
    { code: 'CJ', votes: [20, 50, 30], whole: 100, verified: true, suspect: [false, false, false] },
    { code: 'AB', votes: [40, 40, null], whole: 80, verified: false, suspect: [false, true, false] },
  ],
}
/** Two referendum days: 2018 (quorum not met) and 2009 (two questions); county reads with and without rates. */
const referendumResult = (yes: string, no: string) => ({
  tallies: [
    { measure: 'votes', value: '900', status: 'VERIFIED', share: { percent: yes }, competitor: { kind: 'ballot_option', label: 'Da' } },
    { measure: 'votes', value: '100', status: 'VERIFIED', share: { percent: no }, competitor: { kind: 'ballot_option', label: 'Nu' } },
  ],
  turnout: [
    { measure: 'registered', value: '18000', status: 'VERIFIED', issues: [], includesDiaspora: false },
    { measure: 'voted', value: '3800', status: 'VERIFIED', issues: [], includesDiaspora: true },
  ],
  participation: null,
})
const REFERENDUMS = referendumsResponseSchema.parse({
  c_r2018: { ballotQuestion: 'Sunteți de acord cu legea de revizuire?' },
  n_r2018: referendumResult('93.40', '6.60'),
  c_r2009a: { ballotQuestion: 'Prima întrebare din 2009?' },
  n_r2009a: referendumResult('77.78', '22.22'),
  c_r2009b: { ballotQuestion: 'A doua întrebare din 2009?' },
  n_r2009b: referendumResult('88.84', '11.16'),
})
const referendumCounty = (code: string, rate: string | null) => ({ code, yes: 0.9, rate: rate === null ? null : Number(rate) / 100, voted: 400, registered: 1000, notes: ['domestic-roll'], verified: true })
const REFERENDUM_RATES = { counties: [referendumCounty('CJ', '21.00'), referendumCounty('AB', '25.00')], notes: ['domestic-roll'], rated: true }
const REFERENDUM_COUNTS = { counties: [referendumCounty('CJ', null), referendumCounty('AB', null)], notes: ['domestic-roll'], rated: false }
const REFERENDUM_EVENTS = {
  items: [
    { eventKey: 'ro:referendum:2018', family: 'referendum', year: 2018, publication: null, occurrences: [{ occurrenceKey: 'ro:referendum:2018:2018-10-06', referendumValidity: 'quorum_not_met' }] },
    { eventKey: 'ro:referendum:2009', family: 'referendum', year: 2009, publication: null, occurrences: [{ occurrenceKey: 'ro:referendum:2009:2009-11-22', referendumValidity: 'valid_consultative' }] },
  ],
  page: 1,
  pageSize: 20,
  total: 2,
  hasMore: false,
}
const BARE: ElectionsAnalyticsSearch = { pereche: undefined, tip: undefined, dupa: undefined, judet: undefined, alegere: undefined, partid: undefined, candidat: undefined, referendum: undefined, an: undefined }
const onSearchChange = vi.fn()

function renderPage(search: Partial<ElectionsAnalyticsSearch> = {}, initial: typeof MANDATES | null = MANDATES) {
  return render(<ElectionsAnalyticsPage search={{ ...BARE, ...search }} onSearchChange={onSearchChange} {...(initial ? { initialMandates: initial } : {})} />, {
    queryClient: createTestQueryClient(),
  })
}

const sectionTitles = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

beforeEach(() => {
  fetchMayoralties.mockReset().mockResolvedValue({
    issues: ['HISTORICAL_UAT_BOUNDARIES'],
    places: [{ siruta: '54975', name: 'Loc Exemplu', county: 'CJ', before: { key: 'psd', label: 'PSD' }, after: { key: 'psd', label: 'PSD' }, status: 'kept', annulled: false }],
    totals: { kept: 1, changed: 0, incomparable: 0, missing: 0 }, counties: new Map([['CJ', { kept: 1, changed: 0, incomparable: 0, missing: 0 }]]), unmatched: 0,
  })
  countyViewport.near = true
  countyViewport.options.length = 0
  readEdition.mockReset().mockImplementation(async (year: string) => {
    const labels = [...Array.from({ length: 10 }, () => year === '2012' ? 'USL' : 'PSD'), 'Exemplu', year === '2020' ? null : 'PNL']
    return {
      places: new Map(labels.map((label, index) => [String(index), {
        winner: label && { key: label.toLowerCase(), label }, winnerIssues: [],
      }])),
      county: null, unmatched: new Set(),
    }
  })
  fetchLocalMandates.mockReset().mockResolvedValue(MANDATES)
  fetchCountyCouncil.mockReset()
  fetchCountyMayorRaces.mockReset()
  fetchPartyResults.mockReset()
  fetchPartyHistory.mockReset().mockResolvedValue(HISTORY)
  fetchTurnoutDays.mockReset().mockResolvedValue(TURNOUT_DAYS)
  fetchCountyTurnout.mockReset().mockResolvedValue(COUNTY_TURNOUT)
  fetchPlaceTurnout.mockReset().mockResolvedValue(CJ_PLACES)
  fetchMapCounties.mockReset().mockImplementation((ballot: keyof typeof MAPS) => Promise.resolve(MAPS[ballot]))
  fetchLocalityTable.mockReset().mockResolvedValue(LOCALITY_TABLE)
  fetchPresidentMap.mockReset().mockImplementation((ballot: PresidentMap['ballot']) => Promise.resolve({ ...PRESIDENT, ballot }))
  fetchElectionEvents.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0, hasMore: false })
  fetchReferendums.mockReset().mockResolvedValue(REFERENDUMS)
  fetchReferendumCounties.mockReset().mockImplementation((key: string) => Promise.resolve(key === 'r2009a' ? REFERENDUM_COUNTS : REFERENDUM_RATES))
  onSearchChange.mockReset()
  Element.prototype.scrollIntoView = vi.fn()
})

describe('the analysis page', () => {
  it('draws no arc for an all-zero published allocation', () => {
    renderPage({}, { ...MANDATES, countyCouncil: { first: [{ line: 'psd', value: 0, suspect: false }], second: null } })
    const council = within(document.getElementById('mandate-consiliu')!)
    const chart = council.getByRole('img', { name: /Prima repartizare: PSD 0/u })
    expect(chart.querySelector('path')).toBeNull()
  })

  it('reads the two older waffles near Pe alegeri and preserves the published 2024 counts', async () => {
    countyViewport.near = false
    const { rerender } = renderPage()
    expect(readEdition).not.toHaveBeenCalled()
    countyViewport.near = true
    rerender(<ElectionsAnalyticsPage search={BARE} onSearchChange={onSearchChange} />)
    const panel = within(document.getElementById('mandate-alegeri')!)
    await waitFor(() => expect(panel.getAllByRole('img')).toHaveLength(3))
    expect(readEdition.mock.calls).toEqual([['2016', undefined], ['2020', undefined]])
    expect(panel.getAllByRole('img')[0]).toHaveAccessibleName('PSD 10, PNL 1, Alte partide 1')
    expect(panel.getAllByRole('img')[1]).toHaveAccessibleName('PSD 10, Alte partide 1')
    expect(panel.getAllByRole('img')[2]).toHaveAccessibleName(/^PSD 1,674/u)
    expect(panel.getByText('2020 (rezultat derivat din voturi)')).toBeVisible()
    expect(panel.getByText('2024')).toBeVisible()
    expect(panel.getAllByText('Un pătrat = 20 mandate')).toHaveLength(3)
  })

  it('leaves the counties the published 2024 total leaves out out of the earlier waffles, and counts the places without a winner', async () => {
    const at = (county: string, key: string | null) => ({ winner: key && { key, label: key.toUpperCase() }, county, winnerIssues: [] })
    readEdition.mockImplementation(async (year: string) => ({
      places: new Map([['1', at('CJ', 'psd')], ['2', at('B', 'pnl')], ['3', at('CJ', year === '2020' ? null : 'psd')], ['4', at('B', null)]]),
      county: null, unmatched: new Set(),
    }))
    renderPage({ dupa: 'alegeri' }, { ...MANDATES, missing: ['B'], mayorMissing: ['B'] })
    const panel = within(document.getElementById('mandate-alegeri')!)
    await waitFor(() => expect(panel.getAllByRole('img')).toHaveLength(3))
    expect(panel.getAllByRole('img')[0]).toHaveAccessibleName('PSD 2')
    expect(panel.getAllByRole('img')[1]).toHaveAccessibleName('PSD 1')
    // București's place without a winner is out of scope too; only 2020 has one left.
    expect(panel.getAllByText(/^Fără rezultat: /u).map(line => line.textContent)).toEqual(['Fără rezultat: 1'])
  })

  it('drops nothing from the earlier waffles when only the council tallies miss a county', async () => {
    const at = (county: string, key: string) => ({ winner: { key, label: key.toUpperCase() }, county, winnerIssues: [] })
    readEdition.mockImplementation(async () => ({
      places: new Map([['1', at('CJ', 'psd')], ['2', at('B', 'pnl')]]), county: null, unmatched: new Set(),
    }))
    renderPage({ dupa: 'alegeri' }, { ...MANDATES, missing: ['B'], mayorMissing: [] })
    const panel = within(document.getElementById('mandate-alegeri')!)
    await waitFor(() => expect(panel.getAllByRole('img')).toHaveLength(3))
    expect(panel.getAllByRole('img')[0]).toHaveAccessibleName('PSD 1, PNL 1')
  })

  it('drops nothing from the earlier waffles when the published data names no missing county', async () => {
    const at = (county: string, key: string) => ({ winner: { key, label: key.toUpperCase() }, county, winnerIssues: [] })
    readEdition.mockImplementation(async () => ({
      places: new Map([['1', at('CJ', 'psd')], ['2', at('B', 'pnl')]]), county: null, unmatched: new Set(),
    }))
    renderPage({ dupa: 'alegeri' }, { ...MANDATES, missing: [], mayorMissing: [] })
    const panel = within(document.getElementById('mandate-alegeri')!)
    await waitFor(() => expect(panel.getAllByRole('img')).toHaveLength(3))
    expect(panel.getAllByRole('img')[0]).toHaveAccessibleName('PSD 1, PNL 1')
    expect(panel.queryByText(/^Fără rezultat: /u)).toBeNull()
  })

  it('reads Pe alegeri only once it is on screen, with no margin ahead of it', async () => {
    renderPage()
    const panel = within(document.getElementById('mandate-alegeri')!)
    await waitFor(() => expect(panel.getAllByRole('img')).toHaveLength(3))
    expect(countyViewport.options.length).toBeGreaterThan(0)
    expect(countyViewport.options.every(options => options?.rootMargin === '0px')).toBe(true)
  })

  it('keeps Pe alegeri the same height before its read starts and while it is pending', async () => {
    countyViewport.near = false
    const { rerender } = renderPage()
    const skeletons = () => [...document.getElementById('mandate-alegeri')!.querySelectorAll('.animate-pulse')].map(node => node.className)
    const idle = skeletons()
    expect(idle).toHaveLength(2)
    readEdition.mockReturnValue(new Promise(() => undefined))
    countyViewport.near = true
    rerender(<ElectionsAnalyticsPage search={BARE} onSearchChange={onSearchChange} />)
    await waitFor(() => expect(readEdition).toHaveBeenCalledTimes(2))
    expect(skeletons()).toEqual(idle)
  })

  it('opens Pe alegeri immediately for the chosen county and retries a failed waffle', async () => {
    countyViewport.near = false
    fetchCountyCouncil.mockResolvedValue(CJ_COUNCIL)
    readEdition.mockRejectedValueOnce(new Error('down'))
    renderPage({ judet: 'CJ', dupa: 'alegeri' })
    const panel = within(document.getElementById('mandate-alegeri')!)
    fireEvent.click(await panel.findByRole('button', { name: 'Încearcă din nou' }))
    await waitFor(() => expect(panel.getAllByRole('img')).toHaveLength(3))
    expect(readEdition.mock.calls).toEqual([['2016', 'CJ'], ['2020', 'CJ'], ['2016', 'CJ']])
    expect(panel.getAllByText('Un pătrat = un mandat')).toHaveLength(3)
  })

  it('retries the INS import after a load error in Tip', async () => {
    const chunks = await import('@/lib/chunk-recovery')
    const load = vi.spyOn(chunks, 'quietImport').mockRejectedValueOnce(new Error('geometry'))
    try {
      renderPage({ tip: 'prezenta', judet: 'CJ' })
      const tip = within(document.getElementById('prezenta-tip')!)
      const retry = await tip.findByRole('button', { name: 'Încearcă din nou' })
      fireEvent.click(retry)
      await waitFor(() => expect(tip.queryByRole('alert')).toBeNull())
      expect(load).toHaveBeenCalledTimes(2)
    } finally {
      load.mockRestore()
    }
  })

  it('attributes the May and November 2007 referendums to their separate publications', async () => {
    const event = (eventKey: string, activatedAt: string) => ({ eventKey, occurrences: [], publication: { activatedAt } })
    fetchElectionEvents.mockResolvedValue({ items: [event('ro:referendum:2007', '2026-10-01'), event('ro:referendum:2007:2007-11-25', '2026-10-02')] })
    renderPage({ tip: 'referendum' })
    const footer = screen.getByRole('contentinfo')
    await waitFor(() => expect(footer).toHaveTextContent('October 2, 2026'))
    expect(footer).toHaveTextContent('referendum din May 19, 2007 pe October 1, 2026')
    expect(footer).toHaveTextContent('referendum din November 25, 2007 pe October 2, 2026')
  })

  it('opens on the Mandate view for the whole country, with the six views in the bar and its five sections', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cine a obținut mandatele la alegerile locale din 2024, în toată țara')
    const views = within(screen.getByRole('navigation', { name: 'Ce citești' })).getAllByRole('link')
    // A soft hyphen breaks the long name on a phone; it reads as one word.
    expect(views.map((link) => link.textContent?.replace(/\u00ad/gu, ''))).toEqual(['Partide', 'Mandate', 'Hartă', 'Prezență', 'Curse', 'Referendumuri'])
    expect(screen.getByRole('link', { name: 'Mandate' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Partide' })).not.toHaveAttribute('aria-current')
    expect(sectionTitles()).toEqual([
      'Primăriile, pe partide',
      'Primăriile, la ultimele trei alegeri locale',
      'Consiliile județene, cele două repartizări',
      'Cine are cele mai multe primării, pe județe',
      'Consilierii locali, pe partide',
    ])
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })

  it('draws the mandates by party, with a SUSPECT line marked and the two county-council phases apart', () => {
    renderPage()
    const mayors = document.getElementById('mandate-primarii') as HTMLElement
    expect(within(mayors).getByRole('img')).toHaveAccessibleName(expect.stringMatching(/^PSD 1,674, PNL 1,133, UDMR 200, AUR 30, ADU 28, PSD \+ PNL 24, USR 10, REPER 2, PMP 0, POT 0, PRO România 0, PRM 0, SOS România 0, Independenți 43, Alte partide 34$/u))
    expect(within(mayors).getAllByText('defect cunoscut').length).toBeGreaterThan(0)
    const council = document.getElementById('mandate-consiliu') as HTMLElement
    expect(within(council).getByText('Prima repartizare')).toBeInTheDocument()
    expect(within(council).getByText('A doua repartizare')).toBeInTheDocument()
    expect(within(council).getByText('1,261')).toBeInTheDocument()
    expect(within(council).getByText('77')).toBeInTheDocument()
  })

  it('reads county and city councils and preserves the missing-data state', async () => {
    fetchCountyCouncil.mockResolvedValue(CJ_COUNCIL)
    const { unmount } = renderPage({ judet: 'CJ' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('în județul Cluj')
    const council = document.getElementById('mandate-consiliu') as HTMLElement
    expect(await within(council).findByText('33')).toBeInTheDocument()
    expect(fetchCountyCouncil).toHaveBeenCalledWith('CJ', expect.any(AbortSignal))
    unmount()

    fetchCountyCouncil.mockResolvedValue({ first:null,second:null })
    renderPage({ judet: 'B' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('în București')
    expect(await within(document.getElementById('mandate-primarii') as HTMLElement).findByText('Nu e încă în date.')).toBeInTheDocument()
    expect(await within(document.getElementById('mandate-consiliu') as HTMLElement).findByText('Consiliul General al Municipiului București')).toBeInTheDocument()
    expect(screen.getByText('București: mandatele nu sunt încă în date.')).toBeInTheDocument()
    expect(fetchCountyCouncil).toHaveBeenCalledWith('B',expect.any(AbortSignal))
  })

  it('shows the separately published General Council phases and final seats', async () => {
    const line = (value:number) => [{line:'psd',value,suspect:false}]
    fetchCountyCouncil.mockResolvedValue({first:line(51),second:line(4),final:line(55)})
    renderPage({judet:'B'})
    const council=within(document.getElementById('mandate-consiliu') as HTMLElement)
    expect(await council.findByText('Mandate în repartizarea finală')).toBeInTheDocument()
    expect(council.getAllByText('55').length).toBeGreaterThan(0)
    expect(council.getAllByText('51').length).toBeGreaterThan(0)
    expect(council.getAllByText('4').length).toBeGreaterThan(0)
  })

  it('distinguishes undetermined, tied and missing county results on the tiles, and a tile chooses its county', () => {
    const mayors = (line: Line, value: number) => ({ line, value, suspect: false })
    renderPage({}, {
      ...MANDATES,
      counties: [
        ...MANDATES.counties,
        { code: 'AR', mayors: [mayors('psd', 9), mayors('other', 10)], councillors: null },
        { code: 'IS', mayors: [mayors('psd', 9), mayors('pnl', 9)], councillors: null },
      ],
    })
    const tiles = document.getElementById('mandate-judete') as HTMLElement
    expect(within(tiles).getByRole('button', { name: 'Cluj: PNL 51' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'București: nu e încă în date' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'Iași: egalitate' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'Arad: lider nedeterminat' })).not.toHaveClass('border-dashed')
    fireEvent.click(within(tiles).getByRole('button', { name: 'Cluj: PNL 51' }))
    expect(onSearchChange).toHaveBeenCalledWith({ ...BARE, judet: 'CJ' })
  })

  it('marks a tile whose leading party has a known defect, in its label and on the tile', () => {
    const counties = MANDATES.counties.map((county) =>
      county.code === 'CJ' ? { ...county, mayors: (county.mayors ?? []).map((row, index) => (index === 0 ? { ...row, suspect: true } : row)) } : county,
    )
    renderPage({}, { ...MANDATES, counties })
    const tiles = document.getElementById('mandate-judete') as HTMLElement
    expect(within(tiles).getByRole('button', { name: 'Cluj: PNL 51, defect cunoscut' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'Covasna: UDMR 34' })).toBeInTheDocument()
  })

  it('says what the national figures leave out, as the API names it', () => {
    const { unmount } = renderPage()
    expect(screen.getByRole('region', { name: 'Cifre-cheie' })).toHaveTextContent('fără București')
    unmount()
    renderPage({}, { ...MANDATES, missing: ['B', 'CJ'] })
    expect(screen.getByRole('region', { name: 'Cifre-cheie' })).toHaveTextContent('fără București, Cluj')
    expect(screen.getByRole('button', { name: /2 atenționări/u })).toBeInTheDocument()
  })


  it('links each view keeping the county and dropping the section, and opens on the section the address names', () => {
    renderPage({ judet: 'CJ', dupa: 'consilieri' })
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Curse' })).toHaveAttribute('data-search', JSON.stringify({ tip: 'curse', judet: 'CJ' }))
    expect(screen.getByRole('link', { name: 'Curse' })).toHaveAttribute('href', '/alegeri/analize')
  })

  it('shows a failed read as a failure with a retry, never as zero', async () => {
    fetchLocalMandates.mockRejectedValue(new Error('down'))
    renderPage({}, null)
    const errors = await screen.findAllByText('Nu am putut citi mandatele.')
    expect(errors).toHaveLength(5)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })
})

describe('the Curse view', () => {
  it('asks for a county first, reads nothing, and a tile chooses one', () => {
    renderPage({ tip: 'curse' }, null)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cât de strânse au fost cursele pentru primărie, într-un județ · locale 2024')
    expect(screen.getByRole('combobox', { name: 'Județul' })).toHaveDisplayValue('Alege un județ')
    expect(screen.getAllByText('Alege un județ mai sus.')).toHaveLength(4)
    expect(fetchCountyMayorRaces).not.toHaveBeenCalled()
    expect(fetchLocalMandates).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('list', { name: 'Alege un județ' })).getByRole('button', { name: 'Cluj' }))
    expect(onSearchChange).toHaveBeenCalledWith({ ...BARE, tip: 'curse', judet: 'CJ' })
  })

  it('draws a county’s races: the figures, the gaps, the closest races and the candidates', async () => {
    fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
    renderPage({ tip: 'curse', judet: 'CJ' })
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(await within(figures).findByText('Curse pentru primărie')).toBeInTheDocument()
    expect(fetchCountyMayorRaces).toHaveBeenCalledWith('CJ', 'ro:local:2024:2024-06-09', expect.any(AbortSignal))
    const closest = within(document.getElementById('curse-stranse') as HTMLElement).getAllByRole('listitem')
    expect(closest).toHaveLength(10)
    expect(closest[0]).toHaveTextContent('1.63 puncte')
    expect(within(document.getElementById('curse-candidati') as HTMLElement).getByText('10+')).toBeInTheDocument()
    // Said once under each of the two gap charts; CSS shows one of them.
    expect(within(document.getElementById('curse-diferente') as HTMLElement).getAllByText(/3 cu un singur candidat/u)).toHaveLength(2)
  })

  it('names an independent in the closest races', async () => {
    const withIndependent = {
      ...CJ_RACES,
      races: [{ ...CJ_RACES.races[0], marginPoints: 0.01, leader: { line: 'ind' as const, label: 'Ion Exemplu', votes: 10 } } as (typeof CJ_RACES.races)[number], ...CJ_RACES.races.slice(1)],
    }
    fetchCountyMayorRaces.mockResolvedValue(withIndependent)
    renderPage({ tip: 'curse', judet: 'CJ', dupa: 'stranse' })
    const first = (await within(document.getElementById('curse-stranse') as HTMLElement).findAllByRole('listitem'))[0]
    expect(first).toHaveTextContent('Ion Exemplu')
  })

  it('shows a failed read as a failure with a retry, never as no races', async () => {
    fetchCountyMayorRaces.mockRejectedValue(new Error('down'))
    renderPage({ tip: 'curse', judet: 'CJ' })
    await screen.findAllByText('Nu am putut citi cursele.')
    const failed = ['diferente', 'stranse', 'candidati', 'tip'].filter((key) => within(document.getElementById(`curse-${key}`) as HTMLElement).queryByText('Nu am putut citi cursele.'))
    expect(failed).toEqual(['diferente', 'stranse', 'candidati', 'tip'])
  })

  it('reads no mandates: another view never pays for the Mandate view’s read', () => {
    renderPage({ tip: 'curse' }, null)
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })
})

describe('the Partide view', () => {
  const section = (key: string) => document.getElementById(`partide-${key}`) as HTMLElement

  it('defers the ranking and the published comparison until Clasament approaches', async () => {
    countyViewport.near = false
    fetchPartyResults.mockResolvedValue(PARTIES)
    const { rerender } = renderPage({ tip: 'partide' }, null)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cum au votat românii partidele, de la o alegere la alta')
    expect(screen.queryByRole('combobox', { name: 'Județul' })).not.toBeInTheDocument()
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(await within(figures).findByText('Cel mai votat la Cameră, 2024: PSD')).toBeInTheDocument()
    expect(within(figures).getByText('Cel mai mare câștig la Cameră: AUR')).toBeInTheDocument()
    expect(sectionTitles()).toEqual(['Camera, Senatul și Parlamentul European, de la o alegere la alta', 'Partid cu partid', 'Cine a câștigat și cine a pierdut', 'Cum s-au împărțit voturile la fiecare alegere', 'Primării câștigate de fiecare partid sau alianță'])
    expect(fetchPartyResults).toHaveBeenCalledTimes(1)
    expect(fetchLocalMandates).not.toHaveBeenCalled()
    expect(fetchPartyHistory).toHaveBeenCalledTimes(1)
    expect(readEdition).not.toHaveBeenCalled()
    countyViewport.near = true
    rerender(<ElectionsAnalyticsPage search={{ ...BARE, tip: 'partide' }} onSearchChange={onSearchChange} />)
    const table = await within(section('clasament')).findByRole('table')
    expect(readEdition).toHaveBeenCalledTimes(5)
    expect(fetchLocalMandates).toHaveBeenCalledTimes(1)
    // Newest first on every screen (owner, 21 December 2026): the year the ranking is sorted by is the first in view.
    expect(within(table).getAllByRole('columnheader').slice(1).map(cell => cell.textContent)).toEqual([
      '2024 (rezultat derivat din voturi)', '2020 (rezultat derivat din voturi)', '2016', '2012', '2004',
    ])
    const usl = within(table).getByRole('row', { name: /^USL/u })
    expect(within(usl).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['—', '—', '—', '10', '—'])
    // The pooled row is named by its visible label; its lines are listed, with their totals, under the table.
    expect(within(table).getByRole('rowheader', { name: 'Alte liste (2)' })).toBeVisible()
    const pooled = within(section('clasament')).getByText('Ce cuprinde „Alte liste”').closest('details') as HTMLElement
    expect(within(pooled).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Exemplu: 5', 'PNL: 4'])
    // Named by the section's title, and its scroll box reachable by keyboard.
    expect(table).toHaveAttribute('aria-labelledby', 'partide-clasament-titlu')
    expect(table).toHaveAccessibleName('Primării câștigate de fiecare partid sau alianță')
    // The scroll box is a named group, not a second landmark: only the section is a region by that name.
    const scroller = within(section('clasament')).getByRole('group', { name: 'Primării câștigate de fiecare partid sau alianță' })
    expect(scroller).toHaveAttribute('tabindex', '0')
    expect(scroller).toContainElement(table)
    expect(screen.getAllByRole('region', { name: 'Primării câștigate de fiecare partid sau alianță' })).toEqual([section('clasament')])
    expect(within(within(table).getByRole('row', { name: /^Fără rezultat/u })).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['0', '1', '0', '0', '0'])
  })

  it('cuts each name to two lines, keeps the full name for hover and screen readers, and a tap opens it', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide', dupa: 'clasament' }, null)
    const table = await within(section('clasament')).findByRole('table')
    const name = within(within(table).getByRole('rowheader', { name: 'Alte liste (2)' })).getByRole('button', { name: 'Alte liste (2)' })
    expect(name).toHaveAttribute('type', 'button')
    expect(name).toHaveAttribute('title', 'Alte liste (2)')
    expect(name).toHaveAttribute('aria-expanded', 'false')
    expect(name).toHaveClass('line-clamp-2')
    fireEvent.click(name)
    expect(name).toHaveAttribute('aria-expanded', 'true')
    expect(name).not.toHaveClass('line-clamp-2')
    // Only that row opens.
    expect(within(within(table).getByRole('rowheader', { name: 'USL' })).getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(name)
    expect(name).toHaveAttribute('aria-expanded', 'false')
    expect(name).toHaveClass('line-clamp-2')
  })

  it('attaches the Clasament observer only once the Partide sections above it have their data', async () => {
    let answer: (value: typeof PARTIES) => void = () => undefined
    fetchPartyResults.mockReturnValue(new Promise(resolve => { answer = resolve }))
    renderPage({ tip: 'partide' }, null)
    await waitFor(() => expect(fetchPartyResults).toHaveBeenCalledTimes(1))
    // The sections above are still skeletons, so the section sits higher than it will: no observer yet, no read.
    expect(countyViewport.options[countyViewport.options.length - 1]).toMatchObject({ rootMargin: '0px', skip: true })
    expect(readEdition).not.toHaveBeenCalled()
    await act(async () => answer(PARTIES))
    await within(section('clasament')).findByRole('table')
    expect(countyViewport.options[countyViewport.options.length - 1]).toMatchObject({ rootMargin: '0px', skip: false })
    expect(readEdition).toHaveBeenCalledTimes(5)
  })

  it('opens Clasament immediately and keeps the served difference behind the notes marker', async () => {
    countyViewport.near = false
    fetchPartyResults.mockResolvedValue(PARTIES)
    fetchLocalMandates.mockResolvedValue({ ...MANDATES, mayors: [{ line: 'psd', value: 7, suspect: false }] })
    renderPage({ tip: 'partide', dupa: 'clasament' }, null)
    await within(section('clasament')).findByRole('table')
    expect(section('clasament')).not.toHaveTextContent('diferență')
    fireEvent.click(screen.getByRole('button', { name: /atențion|Despre aceste cifre/u }))
    expect(await screen.findByText(/2024.*12.*7.*diferență.*5/u)).toBeVisible()
    expect(screen.getByText(/Alte liste.*10.*Fără rezultat/u)).toBeVisible()
  })

  it('retries a failed ranking edition without reading successful years again', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    readEdition.mockRejectedValueOnce(new Error('down'))
    renderPage({ tip: 'partide', dupa: 'clasament' })
    const ranking = within(section('clasament'))
    fireEvent.click(await ranking.findByRole('button', { name: 'Încearcă din nou' }))
    await ranking.findByRole('table')
    expect(readEdition).toHaveBeenCalledTimes(6)
  })

  it('shows the ranking when the mandates read fails, and only leaves the published comparison out', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    fetchLocalMandates.mockRejectedValue(new Error('down'))
    renderPage({ tip: 'partide', dupa: 'clasament' }, null)
    const ranking = within(section('clasament'))
    expect(await ranking.findByRole('table')).toBeVisible()
    expect(fetchLocalMandates).toHaveBeenCalled()
    expect(ranking.queryByRole('button', { name: 'Încearcă din nou' })).not.toBeInTheDocument()
    expect(ranking.queryByText('Nu am putut citi rezultatele pentru primării.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /atențion|Despre aceste cifre/u }))
    expect(screen.queryByText(/clasamentul numără/u)).not.toBeInTheDocument()
  })

  it('draws a party only at the elections it ran in, never from zero; USR PLUS on the USR line', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const [chamber] = await within(section('timp')).findAllByRole('img')
    expect(chamber).toHaveAccessibleName(expect.stringContaining('SOS România: 2024 7.4%;'))
    expect(chamber).toHaveAccessibleName(expect.stringContaining('USR: 2016 8.9%, 2020 15.4%, 2024 12.4%'))
    // The marks themselves: SOS has its 2024 point and no segment; USR has three points and two segments.
    expect(chamber?.querySelectorAll('[data-line="sos"] circle')).toHaveLength(1)
    expect(chamber?.querySelectorAll('[data-line="sos"] line')).toHaveLength(0)
    expect(chamber?.querySelectorAll('[data-line="usr"] circle')).toHaveLength(3)
    expect(chamber?.querySelectorAll('[data-line="usr"] line')).toHaveLength(2)
  })

  it('draws the older lists as on the ballot: alliances and renamed parties on lines of their own', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const [chamber] = await within(section('timp')).findAllByRole('img')
    expect(chamber).toHaveAccessibleName(expect.stringContaining('USL: 2012 58.6%'))
    expect(chamber).toHaveAccessibleName(expect.stringContaining('FDSN: 1992 27.7%'))
    expect(chamber).toHaveAccessibleName(expect.stringContaining('CDR: 1992 20.0%, 1996 30.2%'))
    // PSD's line starts with the list under its own name, 2016; FDSN and PDSR are lines of their own.
    expect(chamber).toHaveAccessibleName(expect.stringMatching(/PSD: 2016 45\.5%, 2020 /u))
    expect(fetchPartyHistory).toHaveBeenCalledTimes(1)
  })

  it('ties a family’s forms with striped joins in both forms’ colours, and names them', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const [chamber] = await within(section('timp')).findAllByRole('img')
    expect(chamber).toHaveAccessibleName(expect.stringContaining('Aceeași familie politică, sub alt nume sau în alianță: FDSN 1992 → PDSR 1996'))
    expect(chamber).toHaveAccessibleName(expect.stringContaining('USL 2012 → PSD 2016'))
    const join = chamber?.querySelector('[data-join="usl>psd"]')
    const stripes = [...(join?.querySelectorAll('line') ?? [])].map((stripe) => [stripe.getAttribute('class'), stripe.getAttribute('stroke-dasharray'), stripe.getAttribute('stroke-dashoffset')])
    // Two dashed strokes, the second offset by one dash: the colours alternate along the join.
    expect(stripes).toEqual([
      [expect.stringContaining('stroke-[#d84315]'), '6 6', null],
      [expect.stringContaining('stroke-[#d7262e]'), '6 6', '6'],
    ])
    expect(within(section('timp')).getAllByText('dungi: aceeași familie politică, sub alt nume sau în alianță')).toHaveLength(3)
  })

  it('marks a known defect wherever a figure built on it appears', async () => {
    const c2020 = PARTIES.c2020 && { ...PARTIES.c2020, votes: PARTIES.c2020.votes.map((row) => (row.line === 'psd' ? { ...row, suspect: true } : row)) }
    fetchPartyResults.mockResolvedValue({ ...PARTIES, c2020 })
    renderPage({ tip: 'partide' }, null)
    const [chamber] = await within(section('timp')).findAllByRole('img')
    expect(chamber).toHaveAccessibleName(expect.stringContaining('2020 28.9%, defect cunoscut, 2024 22.0%'))
    const psdCard = within(section('fise')).getAllByRole('listitem')[0] as HTMLElement
    expect(within(psdCard).getAllByText('defect cunoscut')).toHaveLength(1)
    expect(within(section('castiguri')).getAllByText('defect cunoscut')).toHaveLength(2)
    expect(within(section('ponderi')).getByRole('img', { name: /^2020: PSD 28\.9%, defect cunoscut/u })).toBeInTheDocument()
  })

  it('labels the missing seat territory on party cards and keeps the national vote share complete', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    expect(await within(section('fise')).findAllByText(/mandate \(fără București\)/u)).not.toHaveLength(0)
    expect(within(section('fise')).queryByText(/% \(fără București\)/u)).not.toBeInTheDocument()
  })

  it('draws no change when an election is missing, rather than calling every party new', async () => {
    fetchPartyResults.mockResolvedValue({ ...PARTIES, c2020: null })
    renderPage({ tip: 'partide' }, null)
    expect(await within(section('castiguri')).findAllByText('Una dintre cele două alegeri nu e încă în date.')).toHaveLength(2)
    expect(within(section('castiguri')).queryByText(/Doar în 2024/u)).not.toBeInTheDocument()
  })

  it('shows a missing election’s column as missing, and the others fill their whole', async () => {
    fetchPartyResults.mockResolvedValue({ ...PARTIES, eu2024: null })
    renderPage({ tip: 'partide' }, null)
    const columns = section('ponderi')
    expect(await within(columns).findByText('Nu e încă în date.')).toBeInTheDocument()
    const chamberGroup = within(columns).getByRole('heading', { name: 'Camera Deputaților' }).parentElement as HTMLElement
    const chamber = within(chamberGroup).getByRole('img', { name: /^2024: /u })
    const grown = [...chamber.querySelectorAll<HTMLElement>('[data-line]')].reduce((sum, block) => sum + Number(block.style.flexGrow), 0)
    expect(grown).toBeCloseTo(1, 9)
  })

  it('dates each election in the sources line', async () => {
    const event = (eventKey: string, activatedAt: string) => ({ eventKey, publication: { activatedAt } })
    fetchElectionEvents.mockResolvedValue({
      items: [event('ro:parliamentary:2020', '2026-10-22T10:00:00Z'), event('ro:parliamentary:2024', '2026-10-22T10:00:00Z'), event('ro:european:2024', '2026-10-22T10:00:00Z'), event('ro:local:2024', '2026-10-20T10:00:00Z')],
      page: 1,
      pageSize: 20,
      total: 4,
      hasMore: false,
    })
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    // The elections of one day named together.
    expect(await screen.findByText('Surse: rezultatele oficiale, publicate în platformă: parlamentare 2020, parlamentare 2024, europarlamentare 2024 pe October 22, 2026; locale 2024 pe October 20, 2026.')).toBeInTheDocument()
  })

  it('shows gains only for parties both elections name, and lists the others', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const gains = section('castiguri')
    expect(await within(gains).findAllByText('+8.9 pp')).toHaveLength(1)
    expect(within(gains).getByText('Doar în 2024: SOS România, POT. Doar în 2020: PMP, PRO România.')).toBeInTheDocument()
    expect(within(gains).getByText('Doar în 2024: SOS România, POT.')).toBeInTheDocument()
  })

  it('uses reported votes throughout a stack containing a folded line without a published share', async () => {
    const votes = [{ line: 'psd', value: 40, suspect: false, share: 0.2 }, { line: 'usr', value: 40, suspect: false }]
    fetchPartyResults.mockResolvedValue({ ...PARTIES, c2024: { ...PARTIES.c2024, votes, whole: 80 } })
    renderPage({ tip: 'partide' }, null)
    const stack = await within(section('ponderi')).findByRole('img', { name: '2024: PSD 50.0%, USR 50.0%' })
    expect(stack.querySelector<HTMLElement>('[data-line="psd"]')?.style.flexGrow).toBe('0.5')
  })

  it('stacks the Senate’s votes too, every election from 1992', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const columns = section('ponderi')
    expect(await within(columns).findByRole('heading', { name: 'Senatul' })).toBeInTheDocument()
    const senate = within(columns).getByRole('heading', { name: 'Senatul' }).parentElement as HTMLElement
    expect(within(senate).getAllByRole('img').map((column) => column.getAttribute('aria-label')?.slice(0, 4))).toEqual(['1992', '1996', '2000', '2004', '2008', '2012', '2016', '2020', '2024'])
    expect(within(senate).getByRole('img', { name: /^2012: USL 60\.1%/u })).toBeInTheDocument()
  })

  it('stacks each election’s votes, the European column with the joint lists, the local one without București', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const columns = section('ponderi')
    expect(await within(columns).findByRole('img', { name: /^Europarlamentare 2024: PSD \+ PNL 48\.6%, ADU 8\.7%, UDMR 6\.5%, AUR 14\.9%/u })).toBeInTheDocument()
    expect(within(columns).queryByText('fără București')).not.toBeInTheDocument()
  })

  it('puts its caveats behind the one marker before the ranking is in view', async () => {
    countyViewport.near = false
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    // Three from the latest results, two from the history: the 1992 lists' incomplete roster, unverified older figures.
    expect(await screen.findByRole('button', { name: /5 atenționări/u })).toBeInTheDocument()
  })

  it('shows a failed read as a failure with a retry, never as zero, and the retry draws the figures', async () => {
    fetchPartyResults.mockRejectedValueOnce(new Error('down')).mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    await waitFor(() => expect(screen.getAllByText('Nu am putut citi rezultatele partidelor.')).toHaveLength(4))
    for (const key of ['timp', 'fise', 'castiguri', 'ponderi']) expect(within(section(key)).queryByText('0')).toBeNull()
    fireEvent.click(within(section('timp')).getByRole('button', { name: /Reîncearcă|Încearcă din nou/u }))
    expect(await within(section('timp')).findAllByRole('img')).toHaveLength(3)
  })
})

describe('the Prezență view', () => {
  const section = (key: string) => document.getElementById(`prezenta-${key}`) as HTMLElement
  const ANNULLED = {
    items: [{ eventKey: 'ro:presidential:2024', publication: null, occurrences: [{ occurrenceKey: 'ro:presidential:2024:2024-11-24', status: 'annulled' }] }],
    page: 1,
    pageSize: 20,
    total: 1,
    hasMore: false,
  }

  it('answers for the country, asks a county only for the localities, and reads no mandates', async () => {
    renderPage({ tip: 'prezenta' }, null)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Câți au votat, unde și când, în toată țara')
    expect(screen.getByRole('combobox', { name: 'Județul' })).toHaveDisplayValue('Toată țara')
    expect(await within(section('localitati')).findByRole('list', { name: 'Alege un județ' })).toBeInTheDocument()
    expect(fetchPlaceTurnout).not.toHaveBeenCalled()
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })

  // Owner, 29 November 2026: a rate only where the API serves one; otherwise both counts with what each takes in.
  it('shows both counts every day, a rate only where the API serves one, what the counts take in, and the annulled round', async () => {
    fetchElectionEvents.mockResolvedValue(ANNULLED)
    renderPage({ tip: 'prezenta' }, null)
    // Every national ballot day 1990–2025, grouped by kind of election, each group one image.
    const timp = section('timp')
    const parliament = await within(timp).findByRole('img', { name: /^Câți au votat, Parlamentare:/u })
    const european = within(timp).getByRole('img', { name: /^Câți au votat, Europarlamentare:/u })
    const president = within(timp).getByRole('img', { name: /^Câți au votat, Prezidențiale:/u })
    expect(parliament).toHaveAccessibleName(expect.stringContaining('Parlamentare 1992, Sep 27, 1992:'))
    expect(president).toHaveAccessibleName(expect.stringContaining('Prezidențiale 1990, May 20, 1990:'))
    expect(european).toHaveAccessibleName(expect.stringContaining('Europarlamentare 2007, Nov 25, 2007:'))
    // Each note's number sits on the count it qualifies, numbered as the list under the rows.
    const noteNumber = (text: RegExp) => String(within(timp).getAllByRole('listitem').filter((item) => text.test(item.textContent ?? '')).map((item) => item.textContent?.match(/^\d+/u)?.[0])[0])
    const lists = noteNumber(/^\d+Formularul însumează/u)
    const roll = noteNumber(/^\d+Registrul cuprinde listele din țară/u)
    const postal = noteNumber(/^\d+Participanții includ și plicurile/u)
    expect(parliament).toHaveAccessibleName(expect.stringContaining(`Parlamentare 2024, Dec 1, 2024: 9.45 mil. [${postal}], rata nu e în date, înscriși pe liste: 19.50 mil. [${lists}]`))
    expect(european).toHaveAccessibleName(expect.stringContaining(`Europarlamentare 2024, Jun 9, 2024: 9.44 mil., rata nu e în date, înscriși pe liste: 18.03 mil. [${roll}]`))
    expect(president).toHaveAccessibleName(expect.stringContaining(`Prezidențiale 2025, turul 2, May 18, 2025: 11.64 mil. [${postal}], rata nu e în date, înscriși pe liste: 18.00 mil.`))
    expect(timp.textContent).not.toContain('calculată')
    expect(within(section('timp')).getByText('Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.')).toBeInTheDocument()
    expect(within(section('timp')).getByText('Participanții includ și plicurile votului prin corespondență.')).toBeInTheDocument()
    expect(await within(section('timp')).findByText('tur anulat')).toBeInTheDocument()
    expect(section('timp').querySelector('[data-day="p2024"]')?.className).toContain('repeating-linear-gradient')
  })

  it('draws abroad as a share of all votes, never a rate, and leaves the local elections out of it', async () => {
    renderPage({ tip: 'prezenta' }, null)
    const abroad = section('strainatate')
    expect(await within(abroad).findByText('Prezidențiale 2025, turul 2')).toBeInTheDocument()
    expect(within(abroad).getByText('14.1%')).toBeInTheDocument()
    expect(within(abroad).queryByText('Locale 2024')).not.toBeInTheDocument()
  })

  it('maps the counties on the days with served county rates, a chosen county ringed, and tables the local councils', async () => {
    renderPage({ tip: 'prezenta', judet: 'CJ' }, null)
    const maps = section('judete')
    expect(await within(maps).findByRole('list', { name: 'Prezidențiale 2025, turul 2' })).toBeInTheDocument()
    expect(within(maps).getAllByRole('button', { name: 'Cluj: 69.61%' })[0]).toHaveAttribute('aria-pressed', 'true')
    expect(within(maps).getByRole('button', { name: 'Alba: 55.93%' })).toBeInTheDocument()
    // Four maps and their steps: the local councils serve no county rate, so they get a table, not a map.
    expect(within(maps).queryByRole('list', { name: 'Locale 2024' })).not.toBeInTheDocument()
    expect(within(maps).getByRole('list', { name: 'Pașii prezenței' })).toBeInTheDocument()
    const table = within(maps).getByRole('table', { name: /^Locale 2024:/u })
    expect(within(table).getAllByRole('row')).toHaveLength(43)
    expect(within(within(table).getByRole('rowheader', { name: 'Cluj' }).closest('tr') as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['312,271', '623,716'])
    const senate = within(maps).getByRole('table', { name: /^Senat 2020:/u })
    expect(within(senate).getByRole('row', { name: /Cluj/u })).toHaveTextContent('Cluj0100')
    expect(within(maps).queryByRole('list', { name: 'Senat 2020' })).toBeNull()
    expect(within(maps).getAllByText(/^Formularul însumează mai multe liste/u).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /atenționări/u }))
    expect(await screen.findByText('În procesul-verbal, totalul alegătorilor înscriși poate include listele suplimentare, listele pentru urna mobilă și cele pentru votul prin corespondență. Procentul de participare nu se calculează pe baza acestui total.')).toBeInTheDocument()
  })

  it('keeps the counts of a county the map has no served rate for, in its tile and under the map', async () => {
    const eu = COUNTY_TURNOUT.days.eu2024 ?? { rates: [], counts: [], notes: [] }
    const gap = { ...COUNTY_TURNOUT, days: { ...COUNTY_TURNOUT.days, eu2024: { ...eu, rates: eu.rates.filter((county) => county.code !== 'CJ') } } }
    fetchCountyTurnout.mockResolvedValue(gap)
    renderPage({ tip: 'prezenta' }, null)
    const map = await within(section('judete')).findByRole('list', { name: 'Europarlamentare 2024' })
    expect(within(map).getByRole('button', { name: 'Cluj: fără rată; au votat 336,749, înscriși pe liste 614,765' })).toHaveClass('border-dashed')
    expect(within(map.closest('figure') as HTMLElement).getByText('Cluj: fără rată; au votat 336,749, înscriși pe liste 614,765')).toBeInTheDocument()
  })

  it('reads a county’s localities at the Chamber and keeps every one as a row of counts, with no rate ranking unserved', async () => {
    renderPage({ tip: 'prezenta', judet: 'CJ' }, null)
    const places = section('localitati')
    const table = await within(places).findByRole('table')
    expect(within(table).getAllByRole('rowheader')).toHaveLength(81)
    const cluj = within(table).getByRole('rowheader', { name: 'Municipiul Cluj-Napoca' }).closest('tr') as HTMLElement
    expect(within(cluj).getAllByRole('cell').slice(0, 2).map((cell) => cell.textContent)).toEqual(['156,743', '281,339'])
    expect(within(places).queryByRole('img', { name: /^Camera 2024:/u })).not.toBeInTheDocument()
    expect(within(places).queryByText('Cea mai mică prezență, 2024')).not.toBeInTheDocument()
    expect(fetchPlaceTurnout).toHaveBeenCalledWith('CJ', expect.any(AbortSignal))
    expect(fetchPlaceTurnout).toHaveBeenCalledTimes(1)
  })

  it('shows a failed read as a failure with a retry, never as zero, and the retry draws the days', async () => {
    fetchTurnoutDays.mockRejectedValueOnce(new Error('down')).mockResolvedValue(TURNOUT_DAYS)
    renderPage({ tip: 'prezenta' }, null)
    await waitFor(() => expect(screen.getAllByText('Nu am putut citi prezența.')).toHaveLength(2))
    expect(within(section('timp')).getByText('Nu am putut citi prezența.')).toBeInTheDocument()
    expect(within(section('strainatate')).getByText('Nu am putut citi prezența.')).toBeInTheDocument()
    expect(screen.queryByText('0 mil.')).not.toBeInTheDocument()
    fireEvent.click(within(section('timp')).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await within(section('timp')).findByRole('img', { name: /^Câți au votat, Parlamentare:/u })).toHaveAccessibleName(expect.stringContaining('Parlamentare 2024'))
  })

  it('marks the annulled round on the abroad rows too, even before the events load', async () => {
    fetchElectionEvents.mockReturnValue(new Promise(() => undefined))
    renderPage({ tip: 'prezenta' }, null)
    const row = (await within(section('strainatate')).findByText('Prezidențiale 2024, turul 1')).closest('li') as HTMLElement
    expect(within(row).getByText('tur anulat')).toBeInTheDocument()
  })

  it('makes no rate by type of place from localities without a served rate', async () => {
    renderPage({ tip: 'prezenta', judet: 'CJ' }, null)
    const kinds = section('tip')
    expect(await within(kinds).findByText('API-ul nu dă rate pe localitățile acestui județ; cifrele fiecărei localități sunt la Localități.')).toBeInTheDocument()
    expect(within(kinds).queryByText('Comune')).not.toBeInTheDocument()
  })
})

describe('the Hartă view', () => {
  const section = (key: string) => document.getElementById(`harta-${key}`) as HTMLElement
  const pinPlace = async (panel: HTMLElement, name: string) => {
    const row = await within(panel).findByRole('button', { name, hidden: true })
    const details = row.closest('details')
    if (details) details.open = true
    fireEvent.focus(row)
    expect(panel.querySelector('[data-uat-tooltip="hover"]')).toHaveTextContent(name)
    fireEvent.click(row)
    return within(panel).getByRole('group', { name })
  }
  const countyMark = (root: HTMLElement, name: string) => within(root).getByLabelText(new RegExp(`^${name}:`, 'u'))
  const countyReading = (root: HTMLElement, name: string) => {
    fireEvent.pointerEnter(countyMark(root, name), { pointerType: 'mouse' })
    return root.querySelector('[data-county-tooltip] p')?.textContent
  }

  it('keeps published and fallback shares, printed zero and absent counties distinct in the county table', async () => {
    const published = { ...place('CJ', [['psd', 30]]), votes: [{ line: 'psd' as const, value: 30, share: 0.6, suspect: true }] }
    fetchMapCounties.mockResolvedValue({ ballot: 'c2024', counties: [published, place('AB', [['psd', 12], ['other', 12]]), place('AR', [['psd', 0]])] })
    renderPage({ tip: 'harta', partid: 'psd' })
    const table = await within(section('putere')).findByRole('table')
    for (const [county, reading] of [['Cluj', '60.0% · defect cunoscut'], ['Alba', '50.0% din voturile raportate'], ['Arad', '0 voturi'], ['Suceava', 'nu e în date']]) {
      expect(within(table).getByRole('rowheader', { name: county }).closest('tr')?.cells[1]).toHaveTextContent(reading)
    }
  })

  it('omits the rank when one county has a published share and another uses reported votes', async () => {
    const published = { ...place('CJ', [['psd', 30]]), votes: [{ line: 'psd' as const, value: 30, share: 0.45, suspect: false }] }
    fetchMapCounties.mockResolvedValue({ ballot: 'c2024', counties: [published, place('AB', [['psd', 12], ['other', 12]])] })
    renderPage({ tip: 'harta', partid: 'psd' })
    const panel = section('putere')
    const county = await within(panel).findByRole('img', { name: /^Alba: PSD 50.0% din voturile raportate/u })
    expect(county).not.toHaveAccessibleName(/locul/u)
    expect(countyMark(panel, 'Cluj')).not.toHaveAccessibleName(/locul/u)
    countyReading(panel, 'Alba')
    expect(panel.querySelector('[data-county-tooltip]')).not.toHaveTextContent(/locul/u)
  })

  it('offers București as a separate county choice alongside the map', async () => {
    renderPage({ tip: 'harta', nivel: 'judete' })
    const picker = await within(section('putere')).findByRole('combobox', { name: 'Alege un județ' })
    expect(within(picker).getByRole('option', { name: 'București' })).toHaveValue('B')
    fireEvent.change(picker, { target: { value: 'B' } })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ dupa: 'putere', nivel: 'localitati', judet: 'B' }))
  })

  it.each(['putere', 'primarii'])('moves keyboard focus into %s localities and restores it on return', async (sectionKey) => {
    const initial = { ...BARE, tip: 'harta', dupa: 'diferente', nivel: 'judete', an: 2012 } as const
    const { rerender } = renderPage(initial)
    const panel = within(section(sectionKey))
    const cluj = await panel.findByRole('button', { name: /^Cluj:/u })
    act(() => cluj.focus())
    fireEvent.keyDown(cluj, { key: 'Enter' })
    const next = onSearchChange.mock.lastCall?.[0]
    expect(next).toMatchObject({ judet: 'CJ', dupa: sectionKey, nivel: 'localitati' })
    rerender(<ElectionsAnalyticsPage search={next} onSearchChange={onSearchChange} />)
    expect(panel.getByRole('heading', { level: 2 })).toHaveFocus()
    rerender(<ElectionsAnalyticsPage search={initial} onSearchChange={onSearchChange} />)
    expect(await panel.findByRole('button', { name: /^Cluj:/u })).toHaveFocus()
  })

  it('drills on Enter with the section, ballot, party and year still in the address', async () => {
    const search = { tip: 'harta', dupa: 'putere', alegere: 'c2024', partid: 'pnl', an: 2012, nivel: 'judete' } as const
    renderPage(search)
    const county = await within(section('putere')).findByRole('button', { name: /^Cluj: PNL/u })
    fireEvent.keyDown(county, { key: 'Enter' })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ ...search, nivel: 'localitati', judet: 'CJ' }))
  })

  it.each([['c2012', 'usl'], ['eu2024', 'aur']] as const)('reads %s without drilling when locality figures are unavailable', async (alegere, partid) => {
    renderPage({ tip: 'harta', alegere, partid })
    const panel = section('putere')
    const county = await within(panel).findByRole('img', { name: /^Cluj:/u })
    fireEvent.pointerDown(county, { pointerType: 'touch' })
    fireEvent.click(county, { detail: 1 })
    expect(panel.querySelector('[data-county-tooltip="pinned"]')).toHaveTextContent('numai pe județe')
    expect(onSearchChange).not.toHaveBeenCalled()
    expect(fetchLocalityTable).not.toHaveBeenCalled()
  })

  it('opens the selected referendum answer on the first tap and preserves the ballot and other search keys', async () => {
    const search = { tip: 'harta', alegere: 'r2019b', raspuns: 'nu', an: 2012, scrutin: 'eu2024', intindere: 'tara' } as const
    renderPage(search)
    const panel = section('putere')
    const county = await within(panel).findByRole('button', { name: /^Cluj:/u })
    fireEvent.pointerDown(county, { pointerType: 'touch' })
    expect(panel.querySelector('[data-county-tooltip]')).toHaveTextContent('Nu')
    fireEvent.click(county, { detail: 1 })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ ...search, dupa: 'putere', judet: 'CJ', nivel: 'localitati', intindere: undefined }))
  })

  it('loads one projected county asset when the maps approach, with no UAT import at county level', async () => {
    countyViewport.near = false
    countyViewport.imports.mockClear()
    geometryImports.mockClear()
    try {
      const search = { ...BARE, tip: 'harta', nivel: 'judete' } as const
      const { rerender } = renderPage(search)
      await within(section('putere')).findByRole('combobox', { name: 'Partidul' })
      expect(countyViewport.imports).not.toHaveBeenCalled()
      countyViewport.near = true
      rerender(<ElectionsAnalyticsPage search={search} onSearchChange={onSearchChange} />)
      await within(section('putere')).findByRole('button', { name: /^Cluj:/u })
      expect(countyViewport.imports).toHaveBeenCalledTimes(1)
      expect(geometryImports).not.toHaveBeenCalled()
    } finally {
      countyViewport.near = true
    }
  })

  it('keeps the county table open with real figures and a local retry when its outlines fail', async () => {
    countyViewport.imports.mockImplementation(() => { throw new Error('test county geometry failure') })
    try {
      renderPage({ tip: 'harta', nivel: 'judete' })
      const panel = section('putere')
      await within(panel).findByRole('button', { name: 'Încearcă din nou' })
      const table = within(panel).getByRole('table')
      expect(table.closest('details')).toHaveAttribute('open')
      expect(within(table).getByRole('row', { name: /^Cluj/u })).toHaveTextContent('20.0% din voturile raportate')
    } finally {
      countyViewport.imports.mockReset()
    }
  })

  it('keeps the candidate and mayoralty pair on their respective drills', async () => {
    fetchPresidentMap.mockResolvedValue({ ...PRESIDENT, candidates: PRESIDENT.candidates.map((candidate) => ({
      ...candidate, competitor: { kind: 'independent', actorKey: null, label: candidate.label },
    })) })
    const search = { tip: 'harta', alegere: 'p2025a', candidat: 2, pereche: '2016-2024', nivel: 'judete' } as const
    renderPage(search)
    fireEvent.click(await within(section('putere')).findByRole('button', { name: /^Cluj:/u }))
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ ...search, dupa: 'putere', judet: 'CJ', nivel: 'localitati' }))
    fireEvent.keyDown(await within(section('primarii')).findByRole('button', { name: /^Alba:/u }), { key: ' ' })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ ...search, dupa: 'primarii', judet: 'AB', nivel: 'localitati' }))
  })

  it('shows printed votes when every row is zero and a share is undefined', async () => {
    fetchMapCounties.mockImplementation((ballot) => Promise.resolve({ ballot, counties: [place('CJ', [['psd', 0]])] }))
    renderPage({ tip: 'harta', partid: 'psd' })
    const putere = section('putere')
    await within(putere).findByRole('group', { name: /PSD, Camera 2024/u })
    expect(countyReading(putere, 'Cluj')).toContain('0 voturi')
    expect(section('schimbare')).not.toHaveTextContent('Cluj: PSD fără listă')
    expect(section('schimbare').querySelector('table')).toHaveTextContent('0 voturi')
  })

  it('draws all six sections and shares one paired read between the mayoralty map and flows', async () => {
    renderPage({ tip: 'harta', judet: 'CJ' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Unde e puternic fiecare partid, în județul Cluj · Camera 2024')
    expect(sectionTitles()).toEqual([
      'Unde e puternic un partid',
      'Cât a câștigat sau a pierdut un partid, la Cameră, 2020–2024',
      'Primării',
      'Fluxuri',
      'Prezența pe județe și localități',
      'Diferența dintre primii doi la primărie',
    ])
    const pinned = await pinPlace(section('primarii'), 'Loc Exemplu')
    expect(pinned).toHaveTextContent('Păstrată')
    expect(pinned).toHaveTextContent('PSD')
    expect(within(pinned).getByRole('link')).toHaveAttribute('href', '/alegeri/loc/54975')
    expect(fetchMayoralties).toHaveBeenCalledTimes(1)
    expect(fetchMayoralties).toHaveBeenCalledWith('2020-2024', 'CJ', expect.any(AbortSignal), expect.objectContaining({ fetchQuery: expect.any(Function) }))
    const flows = within(section('fluxuri'))
    expect(await flows.findByText('PSD → PSD')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /atenționări/u }))
    expect(await screen.findByText('Rezultatul corespunde limitelor administrative ale localității la data votului. Acestea pot diferi de limitele actuale.')).toBeInTheDocument()
    fireEvent.change(flows.getByRole('combobox'), { target: { value: '2016-2024' } })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ pereche: '2016-2024', judet: 'CJ' }))
    expect(screen.queryByRole('region', { name: 'Cifre-cheie' })).not.toBeInTheDocument()
  })

  // A shared edition read can lose its own retry when the ranking's observers leave (review round 2): the pair keeps the app's.
  it('retries a failed pair read with the app’s default retry', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: (failures: number) => failures < 1, retryDelay: 0 } } })
    fetchMayoralties.mockRejectedValueOnce(new Error('503'))
    function Probe() {
      const query = useMayoralties('2020-2024', undefined)
      return <p>{query.status}</p>
    }
    render(<Probe />, { queryClient: client })
    expect(await screen.findByText('success')).toBeInTheDocument()
    expect(fetchMayoralties).toHaveBeenCalledTimes(2)
  })

  it('uses the same enabled query on first render with and without a browser, without prefetching', () => {
    function Probe() {
      const query = useMayoralties('2020-2024', undefined)
      return String(query.isEnabled)
    }
    const tree = <QueryClientProvider client={createTestQueryClient()}><Probe /></QueryClientProvider>
    expect(renderToString(tree)).toBe('true')
    vi.stubGlobal('window', undefined)
    try {
      expect(renderToString(tree)).toBe('true')
      expect(fetchMayoralties).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('lists an unmatched historical code as missing without a place link', async () => {
    const counts = { kept: 0, changed: 0, incomparable: 0, missing: 1 }
    fetchMayoralties.mockResolvedValue({
      places: [{ siruta: '90', name: '90', county: 'CJ', before: null, after: null, status: 'missing', annulled: false, unmatched: true }],
      totals: counts, counties: new Map([['CJ', counts]]), unmatched: 1,
    })
    renderPage({ tip: 'harta', judet: 'CJ' })
    const heading = await within(section('primarii')).findByRole('rowheader', { name: '90' })
    expect(heading.closest('tr')).toHaveTextContent('Lipsă')
    expect(within(heading).queryByRole('link')).toBeNull()
  })

  it('uses the open sector table for Bucharest mayoralties without drawing a citywide ordinary mayor', async () => {
    const sectors = ['179141', '179150', '179169', '179178', '179187', '179196']
    const counts = { kept: 0, changed: 0, incomparable: 0, missing: 6 }
    fetchMayoralties.mockResolvedValue({
      places: sectors.map((siruta, i) => ({ siruta, name: `Sectorul ${i + 1}`, county: 'B', before: null, after: null, status: 'missing', annulled: false, unmatched: false })),
      totals: counts, counties: new Map([['B', counts]]), unmatched: 0,
    })
    renderPage({ tip: 'harta', judet: 'B' })
    const table = await within(section('primarii')).findByRole('table')
    expect(within(table).getAllByRole('rowheader').map((header) => header.textContent)).toEqual(sectors.map((_, i) => `Sectorul ${i + 1}`))
    expect(table.closest('details')).toHaveAttribute('open')
    expect(section('primarii').querySelector('[data-uat-map]')).toBeNull()
  })

  it('distinguishes counties without comparable results from absent counties in outlines and table cells', async () => {
    const counts = { kept: 0, changed: 0, incomparable: 1, missing: 0 }
    const missing = { ...counts, incomparable: 0, missing: 2 }
    fetchMayoralties.mockResolvedValue({ places: [], totals: { ...counts, missing: 2 }, counties: new Map([['CJ', counts], ['AR', missing]]), unmatched: 0 })
    renderPage({ tip: 'harta' })
    const map = section('primarii')
    await within(map).findByRole('group', { name: /Ponderea primăriilor/u })
    expect(countyReading(map, 'Cluj')).toBe('Cluj: fără primării comparabile')
    expect(countyReading(map, 'Arad')).toBe('Arad: nu e în date')
    expect(countyReading(map, 'Alba')).toBe('Alba: nu e în date')
    const table = within(map).getByRole('table')
    for (const [county, label] of [['Cluj', 'fără primării comparabile'], ['Alba', 'nu e în date'], ['Arad', 'nu e în date']]) {
      expect(within(table).getByRole('rowheader', { name: county }).closest('tr')?.cells[1]).toHaveTextContent(label)
    }
  })

  it('labels the 2024 rule on both comparisons and lists a county share nationally', async () => {
    renderPage({ tip: 'harta', pereche: '2016-2024' })
    const mayors = within(section('primarii'))
    expect(await mayors.findByRole('group', { name: /Ponderea primăriilor/u })).toBeInTheDocument()
    expect(countyReading(section('primarii'), 'Cluj')).toContain('100.0%')
    for (const key of ['primarii', 'fluxuri']) {
      expect(within(section(key)).getByText(/primul la voturi — ales după regula turului unic \(derivat din voturi\)/u)).toBeInTheDocument()
    }
  })

  it.each(['2012-2020', '2004-2020'] as const)('answers an unavailable %s link without fetching a mayoralty comparison', (pereche) => {
    renderPage({ tip: 'harta', pereche })
    for (const key of ['primarii', 'fluxuri']) expect(within(section(key)).getByText('Încă nu e în date')).toBeInTheDocument()
    expect(fetchMayoralties).not.toHaveBeenCalled()
  })

  it('maps the most voted party by county on the Chamber 2024 first, and writes a chosen party or county to the address', async () => {
    renderPage({ tip: 'harta' })
    const putere = section('putere')
    expect(await within(putere).findByRole('group', { name: 'PSD, Camera 2024: ponderea voturilor, pe județe' })).toBeInTheDocument()
    expect(countyReading(putere, 'Cluj')).toBe('Cluj: PSD 20.0% din voturile raportate')
    expect(putere.querySelector('[data-county-tooltip]')).toHaveTextContent(/Voturi: 20.*Total voturi raportate: 100.*locul 2 din 2/u)
    expect(countyReading(putere, 'Alba')).toBe('Alba: PSD 50.0% din voturile raportate')
    // A county the read does not serve is not in the data, never 0.
    expect(countyReading(putere, 'Suceava')).toBe('Suceava: nu e în date')
    fireEvent.change(within(putere).getByRole('combobox', { name: 'Partidul' }), { target: { value: 'pnl' } })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ tip: 'harta', partid: 'pnl', alegere: undefined }))
    fireEvent.click(countyMark(putere, 'Alba'))
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ judet: 'AB', dupa: 'putere', nivel: 'localitati' }))
    expect(fetchLocalityTable).not.toHaveBeenCalled()
  })

  it.each([undefined, 'CJ'])('loads UAT geometry only after leaving county level (county %s)', async (judet) => {
    geometryImports.mockClear()
    const { rerender } = renderPage({ tip: 'harta', nivel: 'judete', judet })
    const mayors = within(section('primarii'))
    if (judet) {
      expect(await mayors.findByRole('rowheader', { name: 'Loc Exemplu' })).toBeInTheDocument()
      fireEvent.click(mayors.getByRole('button', { name: 'Localități' }))
      expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ judet, dupa: 'primarii', nivel: 'localitati' }))
    } else await mayors.findByRole('group', { name: /Ponderea primăriilor/u })
    await within(section('putere')).findByRole('group', { name: /pe județe$/u })
    expect(geometryImports).not.toHaveBeenCalled()
    rerender(<ElectionsAnalyticsPage search={{ ...BARE, tip: 'harta', dupa: 'putere', judet: 'CJ', nivel: 'localitati' }} onSearchChange={onSearchChange} />)
    await within(section('putere')).findByRole('img', { name: /· localități$/u })
    expect(geometryImports).toHaveBeenCalledTimes(1)
  })

  it.each([undefined, 'localitati'] as const)('loads the Primării drill-down for its county links (level %s)', async (nivel) => {
    renderPage({ tip: 'harta', dupa: 'primarii', judet: 'CJ', nivel })
    const map = await within(section('primarii')).findByRole('img')
    expect(map.querySelectorAll('a, title')).toHaveLength(0)
    expect(await pinPlace(section('primarii'), 'Loc Exemplu')).toHaveTextContent('Păstrată')
  })

  it('keeps the figures readable without links when locality geometry fails', async () => {
    geometryImports.mockImplementation(() => { throw new Error('test geometry failure') })
    try {
      renderPage({ tip: 'harta', dupa: 'putere', judet: 'CJ', nivel: 'localitati' })
      const panel = section('putere')
      const table = await within(panel).findByRole('table', { name: /· localități$/u })
      expect(within(table).getByRole('row', { name: /Localitatea Exemplu/u })).toHaveTextContent('30.0% din voturile raportate')
      expect(within(table).queryByRole('link')).toBeNull()
      expect(await within(panel).findByText('Nu am putut citi harta.')).toBeInTheDocument()
    } finally {
      geometryImports.mockImplementation(() => undefined)
    }
  })

  it('opens the county picker first on a phone, without requesting national locality figures or geometry', async () => {
    geometryImports.mockClear()
    renderPage({ tip: 'harta', nivel: 'localitati', dupa: 'prezenta' })
    const panel = section('prezenta')
    const chooser = within(panel).getByRole('list', { name: 'Alege un județ' })
    fireEvent.click(within(chooser).getByRole('button', { name: 'Cluj' }))
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ judet: 'CJ', dupa: 'prezenta', nivel: 'localitati' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Toată țara' }))
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ judet: undefined, intindere: 'tara' }))
    expect(fetchLocalityTable).not.toHaveBeenCalled()
    expect(geometryImports).not.toHaveBeenCalled()
  })

  it('keeps a label-only party at county level and explains it in the page marker', async () => {
    renderPage({ tip: 'harta', alegere: 'eu2024', partid: 'aur', nivel: 'localitati', intindere: 'tara' })
    await within(section('putere')).findByRole('group', { name: /pe județe$/u })
    expect(fetchLocalityTable).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /atențion/u }))
    expect(await screen.findByText(/Lista selectată nu are o cheie publică/u)).toBeInTheDocument()
  })

  it('pins the Chamber reading from a searched county row and restores keyboard focus on Escape', async () => {
    renderPage({ tip: 'harta', judet: 'CJ' })
    const panel = section('putere')
    await within(panel).findByRole('img', { name: /· localități$/u })
    const table = await within(panel).findByRole('table', { name: /· localități$/u })
    expect(within(table).getAllByRole('rowheader')).toHaveLength(81)
    const geometry = (await import('@/features/statistics/data/uat-map-geometry.json')).default
    const map = within(panel).getByRole('img', { name: /· localități$/u })
    const drawn = [...map.querySelectorAll('g > path')].map((path) => path.getAttribute('d'))
    const county = geometry.paths.filter((_, i) => geometry.county[i] === 'CJ' && geometry.siruta[i] !== '54975')
    expect(county).toHaveLength(80)
    expect(drawn).toEqual([geometry.paths[geometry.siruta.indexOf('54975')], county.join('')])
    const search = within(panel).getByRole('searchbox')
    fireEvent.change(search, { target: { value: '54975' } })
    const pinned = await pinPlace(panel, 'Localitatea Exemplu')
    expect(pinned).toHaveTextContent('30.0% din voturile raportate')
    expect(pinned).toHaveTextContent('Total voturi raportate: 50')
    const link = within(pinned).getByRole('link', { name: 'Pagina localității →' })
    expect(link).toHaveAttribute('href', '/alegeri/loc/54975')
    expect(link).toHaveFocus()
    fireEvent.keyDown(link, { key: 'Escape' })
    expect(within(table).getByRole('button', { name: 'Localitatea Exemplu' })).toHaveFocus()
    expect(panel.querySelector('[data-uat-tooltip]')).toBeNull()
    expect(fetchLocalityTable).toHaveBeenCalledWith({ occurrence: 'ro:parliamentary:2024:2024-12-01', office: 'chamber', county: 'CJ', actorKeys: ['partidul-social-democrat'] }, expect.any(AbortSignal))
  })

  it.each([
    ['da', '70.0%', '35'], ['nu', '30.0%', '15'],
  ] as const)('shows the served share and votes for %s on the selected referendum question', async (raspuns, share, votes) => {
    fetchLocalityTable.mockResolvedValue({ ...LOCALITY_TABLE, actorVotes: [], optionVotes: [
      { label: 'Da', votes: ['35'], share: ['70'] }, { label: 'Nu', votes: ['15'], share: ['30'] },
    ], valid: ['50'] })
    renderPage({ tip: 'harta', dupa: 'putere', nivel: 'localitati', alegere: 'r2019b', judet: 'CJ', raspuns })
    const panel = section('putere')
    await within(panel).findByRole('img', { name: /· localități$/u })
    expect(await pinPlace(panel, 'Localitatea Exemplu')).toHaveTextContent(share)
    const row = within(panel).getByRole('row', { name: /Localitatea Exemplu/u })
    expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([share, votes, '50', 'locul 1 din 1', 'Pondere publicată'])
    expect(fetchLocalityTable).toHaveBeenCalledWith(expect.objectContaining({ occurrence: 'ro:referendum:2019:2019-05-26', office: 'referendum:q2', actorKeys: [] }), expect.any(AbortSignal))
    expect(fetchReferendumCounties).not.toHaveBeenCalled()
  })

  it('keeps sector turnout in the table and scales the legend to places with outlines', async () => {
    fetchLocalityTable.mockResolvedValue({
      ...LOCALITY_TABLE, siruta: ['179132', '179141'], name: ['București', 'Sectorul 1'], countyCode: ['B', 'B'], participationPercent: ['25', '90'],
    })
    renderPage({ tip: 'harta', dupa: 'prezenta', nivel: 'localitati', judet: 'B' })
    const panel = section('prezenta')
    const legend = await within(panel).findByRole('list', { name: 'Legenda hărții' })
    expect(within(legend).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['25.0%', 'punctat: nu e în date'])
    expect(within(panel).getByRole('row', { name: /Sectorul 1/u })).toHaveTextContent('90.00%')
  })

  it('reads the selected referendum question and shows counts alongside its withheld locality rate', async () => {
    fetchLocalityTable.mockResolvedValue({
      ...LOCALITY_TABLE, qualityDefaults: [{ column: 'registered', issues: ['PROTOCOL_LIST_TOTAL'], status: 'VERIFIED', completeness: 'complete', finality: 'final' }],
    })
    renderPage({ tip: 'harta', dupa: 'prezenta', nivel: 'localitati', scrutin: 'r2009b', judet: 'CJ' })
    const table = await within(section('prezenta')).findByRole('table')
    expect(within(table).getByRole('row', { name: /Localitatea Exemplu/u })).toHaveTextContent('—4080')
    await waitFor(() => expect(table).toHaveTextContent('În procesul-verbal, totalul alegătorilor înscriși poate include listele suplimentare, listele pentru urna mobilă și cele pentru votul prin corespondență. Procentul de participare nu se calculează pe baza acestui total.'))
    expect(await pinPlace(section('prezenta'), 'Localitatea Exemplu')).toHaveTextContent('În procesul-verbal, totalul alegătorilor înscriși poate include listele suplimentare, listele pentru urna mobilă și cele pentru votul prin corespondență. Procentul de participare nu se calculează pe baza acestui total.')
    expect(fetchLocalityTable).toHaveBeenCalledWith(expect.objectContaining({ office: 'referendum:q2', occurrence: 'ro:referendum:2009:2009-11-22' }), expect.any(AbortSignal))
  })

  it('maps a party’s change at the Chamber in points, and a party new in 2024 as new, never as a change from zero', async () => {
    const { unmount } = renderPage({ tip: 'harta', partid: 'sos' })
    const schimbare = section('schimbare')
    await within(schimbare).findByRole('group', { name: /^SOS România, Camera/u })
    expect(countyReading(schimbare, 'Cluj')).toBe('Cluj: SOS România nou în 2024')
    unmount()
    renderPage({ tip: 'harta' })
    const psd = section('schimbare')
    await within(psd).findByRole('group', { name: /^PSD, Camera/u })
    expect(countyReading(psd, 'Cluj')).toBe('Cluj: PSD -10.0 pp · ponderi din voturile raportate')
    expect(countyReading(psd, 'Alba')).toBe('Alba: PSD +10.0 pp · ponderi din voturile raportate')
  })

  it('maps the turnout change between the 2025 rounds from the served county rates', async () => {
    renderPage({ tip: 'harta' })
    const prezenta = section('prezenta')
    await within(prezenta).findByRole('group', { name: /turul 2 față de turul 1/u })
    expect(countyReading(prezenta, 'Cluj')).toMatch(/^Cluj: 55\.99% → 69\.61% \(\+13\.6 pp\)$/u)
  })

  it('reads two different gaps from their shared fill, including both candidate counts in the pinned reading', async () => {
    fetchLocalityTable.mockResolvedValue({
      ...LOCALITY_TABLE, siruta: ['54975', '55357'], countyCode: ['CJ', 'CJ'], name: ['Localitatea Exemplu', 'Localitatea B'],
      leader: [0, 0], runnerUp: [1, 1], leaderVotes: ['60', '62'], runnerUpVotes: ['40', '38'], marginPoints: ['20', '24'], marginVotes: ['20', '24'],
    })
    renderPage({ tip: 'harta', dupa: 'diferente', nivel: 'localitati', judet: 'CJ' })
    const panel = section('diferente')
    const map = await within(panel).findByRole('img')
    const geometry = (await import('@/features/statistics/data/uat-map-geometry.json')).default
    const shaded = map.querySelector('g > path')!.getAttribute('d')!
    for (const code of ['54975', '55357']) expect(shaded).toContain(geometry.paths[geometry.siruta.indexOf(code)])
    expect(await pinPlace(panel, 'Localitatea Exemplu')).toHaveTextContent(/20 puncte.*Voturile primului clasat: 60.*Voturile celui de-al doilea clasat: 40/u)
    const other = await pinPlace(panel, 'Localitatea B')
    expect(other).toHaveTextContent(/24 puncte.*Voturile primului clasat: 62.*Voturile celui de-al doilea clasat: 38/u)
    expect(within(other).getByRole('link')).toHaveAttribute('href', '/alegeri/loc/55357')
  })

  it('maps the selected ranked mayor round nationwide, keeping the served gap and ballot labels', async () => {
    renderPage({ tip: 'harta', dupa: 'diferente', nivel: 'localitati', intindere: 'tara', an: '2004b' })
    const panel = section('diferente')
    await within(panel).findByRole('img', { name: /2004 · t2/u }, { timeout: 10000 })
    expect(await pinPlace(panel, 'Localitatea Exemplu')).toHaveTextContent('Lista Exemplu A / Lista Exemplu B · 20 puncte')
    const map = within(panel).getByRole('img', { name: /2004 · t2/u })
    expect(map.querySelectorAll('a, title')).toHaveLength(0)
    const fills = [...map.querySelectorAll('g > path')]
    expect(fills.length).toBeLessThanOrEqual(6)
    const geometry = (await import('@/features/statistics/data/uat-map-geometry.json')).default
    expect(new Set(geometry.siruta).size).toBe(3181)
    const present = geometry.siruta.indexOf('54975')
    expect(fills.map((p) => p.getAttribute('d'))).toEqual([geometry.paths[present], geometry.paths.filter((_, i) => i !== present).join('')])
    expect(fetchLocalityTable).toHaveBeenCalledWith({ occurrence: 'ro:local:2004:2004-06-20', office: 'mayor', county: undefined, actorKeys: [] }, expect.any(AbortSignal))
  })

  it('keeps the map’s election and party on the Hartă link only, and on the section links', () => {
    renderPage({ tip: 'harta', dupa: 'diferente', alegere: 'eu2024', partid: 'aur', an: 2012 })
    const bar = within(screen.getByRole('navigation', { name: 'Ce citești' }))
    const carried = (name: string) => JSON.parse(bar.getByRole('link', { name }).getAttribute('data-search-carry') ?? '{}') as Record<string, unknown>
    expect(carried('Hartă')).toMatchObject({ tip: 'harta', alegere: 'eu2024', partid: 'aur', an: 2012 })
    // From an address that names them, every other view drops both.
    for (const view of ['Partide', 'Mandate', 'Prezență', 'Curse']) {
      expect(carried(view)).not.toHaveProperty('alegere')
      expect(carried(view)).not.toHaveProperty('partid')
    }
    const sections = within(screen.getByRole('navigation', { name: 'Secțiunile vederii' }))
    expect(JSON.parse(sections.getByRole('link', { name: 'Schimbare' }).getAttribute('data-search-carry') ?? '{}')).toMatchObject({ alegere: 'eu2024', partid: 'aur', dupa: 'schimbare' })
  })

  it('lists every county in the Putere table, the ones the read does not serve as not in the data', async () => {
    renderPage({ tip: 'harta' })
    const table = await within(section('putere')).findByRole('table', { name: 'PSD, Camera 2024: ponderea voturilor, pe județe' })
    expect(within(table).getAllByRole('rowheader')).toHaveLength(42)
    expect(within(within(table).getByRole('rowheader', { name: 'Alba' }).closest('tr') as HTMLElement).getByRole('cell')).toHaveTextContent('50.0% din voturile raportate')
    expect(within(within(table).getByRole('rowheader', { name: 'Suceava' }).closest('tr') as HTMLElement).getByRole('cell')).toHaveTextContent('nu e în date')
  })

  it('maps a presidential candidate by county, each independent apart, the place in the address', async () => {
    renderPage({ tip: 'harta', alegere: 'p2025a', candidat: 2 })
    const picker = await within(section('putere')).findByRole('combobox', { name: 'Candidatul' })
    expect(within(picker).getAllByRole('option').map((option) => option.textContent)).toEqual(['AUR', 'POPESCU ION', 'IONESCU ANA'])
    expect(picker).toHaveValue('2')
    await waitFor(() => expect(countyReading(section('putere'), 'Cluj')).toBe('Cluj: POPESCU ION 50.0% din voturile raportate'))
    expect(countyReading(section('putere'), 'Alba')).toBe('Alba: POPESCU ION 50.0% din voturile raportate · defect cunoscut')
    fireEvent.change(picker, { target: { value: '3' } })
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ alegere: 'p2025a', candidat: 3 }))
  })

  it.each([null, 0])('keeps an all-zero presidential county unshaded with a served share of %s and distinguishes an absent row', async (share) => {
    fetchPresidentMap.mockResolvedValue({
      ...PRESIDENT,
      counties: [
        { ...PRESIDENT.counties[0], code: 'CJ', votes: [0, 0, null], shares: [null, share, null], whole: 0 },
        { ...PRESIDENT.counties[1], code: 'AB', votes: [20, null, 0], whole: 20 },
      ],
    })
    renderPage({ tip: 'harta', alegere: 'p2025a', candidat: 2 })
    const panel = section('putere')
    const table = await within(panel).findByRole('table')
    await within(panel).findByLabelText(/^Cluj:/u)
    expect(countyReading(panel, 'Cluj')).toContain('0 voturi')
    expect(countyMark(panel, 'Cluj').querySelector('path')).toHaveClass('fill-muted-foreground/25')
    expect(within(table).getByRole('row', { name: /Cluj/u })).toHaveTextContent('0 voturi')
    expect(within(table).getByRole('row', { name: /Alba/u })).toHaveTextContent('nu e în date')
  })

  it('titles and captions Putere by the election shown: a candidate for a presidential round', async () => {
    renderPage({ tip: 'harta', alegere: 'p2025a', candidat: 2 })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Unde e puternic un candidat')
    expect(within(section('putere')).getByRole('heading', { level: 2 })).toHaveTextContent('Unde e puternic un candidat')
    expect(within(section('putere')).getByText('Ponderea voturilor pentru candidat în fiecare județ, la Președinte 2025, turul 1.')).toBeInTheDocument()
  })

  it('keeps the election switch, and its focus, when the map turns from parties to a presidential round', async () => {
    const view = renderPage({ tip: 'harta', alegere: 'c2024' })
    const chip = within(await within(section('putere')).findByRole('radiogroup', { name: 'Alegerea' })).getByRole('radio', { name: 'Președinte' })
    chip.focus()
    view.rerender(<ElectionsAnalyticsPage search={{ ...BARE, tip: 'harta', alegere: 'p2025b' }} onSearchChange={onSearchChange} initialMandates={MANDATES} />)
    expect(document.activeElement).toBe(chip)
    expect(chip).toHaveAttribute('aria-checked', 'true')
  })

  it('draws the most voted when the address names a place the round does not have, and marks the annulled round', async () => {
    renderPage({ tip: 'harta', alegere: 'p2024a', candidat: 7 })
    expect(await within(section('putere')).findByText('Locul 7 nu există în acest tur; harta arată primul la voturi.')).toBeInTheDocument()
    expect(within(section('putere')).getByRole('combobox', { name: 'Candidatul' })).toHaveValue('1')
    await waitFor(() => expect(within(section('putere')).getByRole('group', { name: /Președinte 2024, turul 1 \(anulat\)/u })).toBeInTheDocument())
  })

  it('explains a substituted presidential candidate beside the locality picker', async () => {
    fetchPresidentMap.mockResolvedValue({ ...PRESIDENT, ballot: 'p2025b', candidates: PRESIDENT.candidates.slice(0, 2).map((candidate, i) => ({
      ...candidate, competitor: LOCALITY_TABLE.competitors[i],
    })) })
    renderPage({ tip: 'harta', alegere: 'p2025b', candidat: 3, nivel: 'localitati', judet: 'CJ' })
    const panel = within(section('putere'))
    await panel.findByRole('img', { name: /· localități$/u })
    expect(panel.getByRole('combobox', { name: 'Candidatul' })).toHaveValue('1')
    expect(panel.getByText('Locul 3 nu există în acest tur; harta arată primul la voturi.')).toBeInTheDocument()
  })

  it('picks the Putere election by kind, then year: a new election keeps the party and drops the candidate', async () => {
    renderPage({ tip: 'harta', alegere: 'c2024', partid: 'psd', candidat: 3 })
    const kinds = await within(section('putere')).findByRole('radiogroup', { name: 'Alegerea' })
    expect(within(kinds).getAllByRole('radio').map((chip) => chip.textContent)).toEqual(['Camera', 'Senat', 'Europarlamentare', 'Consilii județene', 'Consilii locale', 'Primari', 'Președinte', 'Referendumuri'])
    expect(within(within(section('putere')).getByRole('radiogroup', { name: 'Anul' })).getAllByRole('radio').map((chip) => chip.textContent)).toEqual(['2024', '2020', '2012'])
    fireEvent.click(within(kinds).getByRole('radio', { name: 'Consilii județene' }))
    const next = onSearchChange.mock.lastCall?.[0] as ElectionsAnalyticsSearch
    expect(next).toMatchObject({ tip: 'harta', alegere: 'cj2024', partid: 'psd' })
    expect(next.candidat).toBeUndefined()
  })

  it('maps an older election the switch names: the Chamber 2012, with its alliances as on the ballot', async () => {
    renderPage({ tip: 'harta', alegere: 'c2012', partid: 'usl' })
    const putere = section('putere')
    expect(await within(putere).findByRole('group', { name: 'USL, Camera 2012: ponderea voturilor, pe județe' })).toBeInTheDocument()
    expect(countyReading(putere, 'Cluj')).toBe('Cluj: USL 50.0% din voturile raportate')
    expect(fetchMapCounties).toHaveBeenCalledWith('c2012', expect.any(AbortSignal))
    // No localities at the Chamber 2012: a chosen county says why.
    expect(fetchLocalityTable).not.toHaveBeenCalled()
  })

  it('says so when the address names a party the election has no list for, and maps the most voted instead', async () => {
    renderPage({ tip: 'harta', alegere: 'eu2024', partid: 'psd' })
    expect(await within(section('putere')).findByText('PSD nu are o listă proprie la Europarlamentare 2024; harta arată PSD + PNL.')).toBeInTheDocument()
  })

  it('takes the turnout change from the served county rates, not from the counts', async () => {
    const runoff = COUNTY_TURNOUT.days.p2025b ?? { rates: [], counts: [], notes: [] }
    const changed = { ...COUNTY_TURNOUT, days: { ...COUNTY_TURNOUT.days, p2025b: { ...runoff, rates: runoff.rates.map((county) => (county.code === 'CJ' ? { ...county, rate: 0.5 } : county)) } } }
    fetchCountyTurnout.mockResolvedValue(changed)
    renderPage({ tip: 'harta' })
    const prezenta = section('prezenta')
    await within(prezenta).findByRole('group', { name: /turul 2 față de turul 1/u })
    expect(countyReading(prezenta, 'Cluj')).toBe('Cluj: 55.99% → 50.00% (-6.0 pp)')
  })

  it('draws București’s mayor gaps as a table: its sectors have no outline of their own', async () => {
    fetchLocalityTable.mockResolvedValue({ ...LOCALITY_TABLE, siruta: ['179141'], name: ['Sectorul 1'], countyCode: ['B'], marginPoints: ['0.69'] })
    renderPage({ tip: 'harta', judet: 'B' })
    const diferente = section('diferente')
    expect(await within(diferente).findByText(/Sectoarele Bucureștiului apar în tabel/u)).toBeInTheDocument()
    expect(diferente.querySelector('[data-uat-map]')).toBeNull()
    const row = within(within(diferente).getByRole('table')).getByRole('rowheader', { name: 'Sectorul 1' }).closest('tr') as HTMLElement
    expect(within(row).getAllByRole('cell')[0]).toHaveTextContent('0.69 puncte')
    expect(within(row).queryByRole('link')).toBeNull()
  })
})

describe('the Referendumuri view', () => {
  const section = (key: string) => document.getElementById(`referendum-${key}`) as HTMLElement

  it('draws its three sections, each question with its wording, the API’s shares and the day’s validity as published', async () => {
    fetchElectionEvents.mockResolvedValue(REFERENDUM_EVENTS)
    renderPage({ tip: 'referendum' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ce au hotărât românii la referendumuri, 1991–2019')
    expect(sectionTitles()).toEqual(['Întrebările și răspunsurile, la fiecare referendum', 'Unde s-a votat „Da”, pe județe', 'Câți au votat la fiecare referendum'])
    const results = section('rezultate')
    expect(await within(results).findByText('„Sunteți de acord cu legea de revizuire?”')).toBeInTheDocument()
    await within(results).findByText('nevalid: cvorum neatins')
    // Each day has its own validity and shares: one day's never stand under another's date.
    const dayOf = (year: string) => within(within(results).getByRole('heading', { level: 3, name: new RegExp(year, 'u') }).closest('li')!)
    expect(dayOf('2018').getByText('nevalid: cvorum neatins')).toBeInTheDocument()
    expect(dayOf('2018').getByText('Da 93.4%')).toBeInTheDocument()
    expect(dayOf('2009').getByText('valid, consultativ')).toBeInTheDocument()
    expect(dayOf('2009').getByText('Da 77.8%')).toBeInTheDocument()
    expect(dayOf('2009').getByText('Întrebarea 2')).toBeInTheDocument()
  })

  it('draws the turnout of a question whose counties have no served rate as a table of counts, never a rate map', async () => {
    renderPage({ tip: 'referendum', referendum: 'r2009a' })
    const turnout = section('prezenta')
    const table = await within(turnout).findByRole('table')
    expect(turnout.querySelector('[data-county-map]')).toBeNull()
    const cluj = within(table).getByRole('row', { name: /Cluj/u })
    // The domestic-roll note qualifies who is on the lists: its mark sits beside that count, numbered as the list below.
    expect(cluj).toHaveTextContent(/^Cluj400\s*1,0001$/u)
    expect(within(turnout).getAllByText(/Registrul cuprinde listele din țară/u)).toHaveLength(1)
  })

  it('marks each count with its own note: the domestic roll beside who is on the lists, not beside who voted', async () => {
    fetchElectionEvents.mockResolvedValue(REFERENDUM_EVENTS)
    renderPage({ tip: 'referendum' })
    const counts = (await within(section('rezultate')).findAllByText(/^Au votat 3,800/u))[0]
    expect(counts?.textContent).toMatch(/^Au votat 3,800 · înscriși pe liste 18,0001$/u)
  })

  it('says a validity it could not read is a failed read with a retry, never missing', async () => {
    fetchElectionEvents.mockRejectedValue(new Error('down'))
    renderPage({ tip: 'referendum' })
    expect((await within(section('rezultate')).findAllByText('Validitatea nu a putut fi citită.')).length).toBeGreaterThan(0)
    expect(within(section('rezultate')).queryByText('validitatea nu e în date')).toBeNull()
  })

  it('keeps the national counts when the counties fail, and names a question by its number on a two-question day', async () => {
    fetchReferendumCounties.mockRejectedValue(new Error('down'))
    fetchReferendums.mockResolvedValue(referendumsResponseSchema.parse({ c_r2019a: { ballotQuestion: 'Prima?' }, n_r2019a: null, c_r2019b: { ballotQuestion: 'A doua?' }, n_r2019b: referendumResult('86.18', '13.82') }))
    renderPage({ tip: 'referendum', referendum: 'r2019b' })
    expect(await within(section('prezenta')).findByText(/^În toată țara, 2019 · întrebarea 2:/u)).toBeInTheDocument()
    expect(await within(section('prezenta')).findByText('Nu am putut citi prezența.')).toBeInTheDocument()
    expect(await within(section('rezultate')).findByText('Întrebarea 1')).toBeInTheDocument()
    expect(within(section('rezultate')).getByText('Întrebarea 2')).toBeInTheDocument()
  })

  it('reads the standalone answer and turnout on focus without a county action', async () => {
    renderPage({ tip: 'referendum', referendum: 'r2018' })
    for (const [panel, label] of [['harta', 'Cluj: Da 90.0%'], ['prezenta', 'Cluj: 21.0%']] as const) {
      const area = section(panel)
      const mark = await within(area).findByRole('img', { name: label })
      fireEvent.focus(mark)
      expect(area.querySelector('[data-county-tooltip]')?.textContent).toBe(label)
      fireEvent.keyDown(mark, { key: 'Enter' })
      fireEvent.click(mark)
      expect(area.querySelector('[data-county-map] a, [data-county-map] [role="button"], [data-county-tooltip] a')).toBeNull()
      expect(onSearchChange).not.toHaveBeenCalled()
    }
  })

  it('keeps the answer and withheld-turnout tables readable when the county outlines fail', async () => {
    const chunks = await import('@/lib/chunk-recovery')
    const load = vi.spyOn(chunks, 'quietImport').mockRejectedValue(new Error('geometry'))
    try {
      renderPage({ tip: 'referendum', referendum: 'r2009a' })
      const answers = within(section('harta'))
      expect(await answers.findByRole('alert')).toHaveTextContent('Conturul județelor nu s-a încărcat.')
      const answerTable = answers.getByRole('table')
      expect(answerTable.closest('details')).toHaveAttribute('open')
      expect(within(answerTable).getByRole('row', { name: /Cluj/u })).toHaveTextContent('90.0%')
      const turnout = within(section('prezenta')).getByRole('table')
      const counts = within(within(turnout).getByRole('row', { name: /Cluj/u })).getAllByRole('cell')
      expect(counts[0]).toHaveTextContent(/^400$/u)
      expect(counts[1]).toHaveTextContent(/^1,0001$/u)
    } finally {
      load.mockRestore()
    }
  })

  it('explains a grey county on the „Da” map', async () => {
    renderPage({ tip: 'referendum' })
    expect(await within(section('harta')).findByText('gri: „Da” nu e în date')).toBeInTheDocument()
  })

  it('picks the question once, above the map and the turnout, and writes it to the address', async () => {
    renderPage({ tip: 'referendum' })
    const [chips, ...more] = await screen.findAllByRole('radiogroup', { name: 'Referendumul' })
    expect(more).toHaveLength(0)
    expect(within(section('harta')).queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(within(section('prezenta')).queryByRole('radiogroup')).not.toBeInTheDocument()
    // Before the map's section in the page's order.
    expect(chips?.compareDocumentPosition(section('harta')) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    fireEvent.click(within(chips as HTMLElement).getByRole('radio', { name: '2003' }))
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ tip: 'referendum', referendum: 'r2003' }))
  })

  it('keeps the one picker when the page opens on the turnout', async () => {
    renderPage({ tip: 'referendum', dupa: 'prezenta', referendum: 'r2018' })
    const chips = await screen.findAllByRole('radiogroup', { name: 'Referendumul' })
    expect(chips).toHaveLength(1)
    expect(within(chips[0] as HTMLElement).getByRole('radio', { name: '2018' })).toHaveAttribute('aria-checked', 'true')
    // Opened on the turnout, below the picker: its counts name the question shown.
    expect(await within(section('prezenta')).findByText(/^În toată țara, 2018:/u)).toBeInTheDocument()
  })
})

describe('the Curse view’s years', () => {
  it('picks the year in the figures band, newest first, and keeps the county', async () => {
    fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
    renderPage({ tip: 'curse', judet: 'CJ' })
    const years = await screen.findByRole('radiogroup', { name: 'Anul' })
    expect(within(years).getAllByRole('radio').map((chip) => chip.textContent)).toEqual(['2024', '2020', '2016', '2012', '2004 · t2', '2004 · t1'])
    fireEvent.click(within(years).getByRole('radio', { name: '2012' }))
    expect(onSearchChange).toHaveBeenLastCalledWith(expect.objectContaining({ tip: 'curse', an: 2012, judet: 'CJ' }))
  })

  it('reads the chosen year’s ballot day', async () => {
    fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
    renderPage({ tip: 'curse', judet: 'CJ', an: '2004b' })
    await waitFor(() => expect(fetchCountyMayorRaces).toHaveBeenCalledWith('CJ', 'ro:local:2004:2004-06-20', expect.any(AbortSignal)))
    expect(fetchCountyMayorRaces).not.toHaveBeenCalledWith('CJ', 'ro:local:2024:2024-06-09', expect.anything())
  })

  it('counts places with the Romanian plural', async () => {
    fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
    renderPage({ tip: 'curse', judet: 'CJ', dupa: 'tip' })
    const kinds = document.getElementById('curse-tip') as HTMLElement
    expect(await within(kinds).findAllByText('1 localitate', {}, { timeout: 5000 })).toHaveLength(2)
    expect(within(kinds).getByText('4 localități')).toBeInTheDocument()
    expect(within(kinds).getByText('75 de localități')).toBeInTheDocument()
    expect(within(kinds).queryByText(/^1 localități$/u)).not.toBeInTheDocument()
  })

  it('draws a year the source does not rank as dashed panels, and reads nothing for it', async () => {
    renderPage({ tip: 'curse', judet: 'CJ', an: 2016 })
    expect(await screen.findAllByText('Încă nu e în date')).toHaveLength(4)
    // Said once on the page, with no internal ticket; the four panels say only that it is not in the data yet.
    expect(screen.getAllByText(/Sursa nu clasifică încă toate cursele din 2016/u)).toHaveLength(1)
    expect(screen.queryByText(/S11/u)).not.toBeInTheDocument()
    expect(fetchCountyMayorRaces).not.toHaveBeenCalled()
  })
})

describe('the Curse view’s sources', () => {
  it('names the year it draws', async () => {
    fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
    fetchElectionEvents.mockResolvedValue({ items: [{ eventKey: 'ro:local:2012', publication: { activatedAt: '2026-11-29T11:00:00.000Z' }, occurrences: [] }], page: 1, pageSize: 20, total: 1, hasMore: false })
    renderPage({ tip: 'curse', judet: 'CJ', an: 2012 })
    expect(await screen.findByText(/Surse: rezultatele oficiale \(locale 2012\), publicate în platformă pe/u)).toBeInTheDocument()
  })
})

it('explains unavailable county breakdowns on older Putere links', async () => {
  fetchMapCounties.mockResolvedValue({ ballot: 'm2012', counties: [], noBreakdown: true })
  renderPage({ tip: 'harta', dupa: 'putere', alegere: 'm2012' })
  expect(await within(document.getElementById('harta-putere') as HTMLElement).findByText(/Nu avem voturile pe partide și județe/u)).toBeVisible()
})

it('keeps zero voters and zero abroad share and counts same-date ballots', async () => {
  fetchTurnoutDays.mockResolvedValue([
    { ...TURNOUT_DAYS[0], voted: 100, abroad: 0, abroadShare: 0 },
    { ...TURNOUT_DAYS[1], voted: 0, abroad: null, abroadShare: null },
  ])
  renderPage({ tip: 'prezenta' }, null)
  const figures = within(screen.getByRole('region', { name: 'Cifre-cheie' }))
  expect(await figures.findByText('Scrutine în date')).toBeVisible()
  expect(figures.getByText('Au votat, Parlamentare 1990')).toBeVisible()
  expect(figures.getByText('Voturi din străinătate, Prezidențiale 1990')).toBeVisible()
})

it('draws the gaps twice, ten 10-point columns for phones and twenty 5-point columns from sm up, with one shown at a time', async () => {
  fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
  renderPage({ tip: 'curse', judet: 'CJ' })
  const panel = within(document.getElementById('curse-diferente') as HTMLElement)
  const narrow = await panel.findByRole('group', { name: 'Cursele, după diferența dintre primii doi, în pași de 10 puncte' })
  const wide = panel.getByRole('group', { name: 'Cursele, după diferența dintre primii doi, în pași de 5 puncte' })
  const figures = [narrow, wide].map(group => group.closest('figure') as HTMLElement)
  // Without a window read: CSS shows one, and the other is display:none, so assistive technology meets one group.
  expect(figures[0]?.parentElement).toHaveClass('sm:hidden')
  expect(figures[1]?.parentElement).toHaveClass('hidden', 'sm:block')
  const [phone, desktop] = figures.map(figure => within(figure))
  expect(within(narrow).getAllByRole('button')).toHaveLength(10)
  expect(within(wide).getAllByRole('button')).toHaveLength(20)
  expect(within(narrow).getAllByRole('button')[0]).toHaveAccessibleName(/^0–10 puncte: /u)
  expect(within(wide).getAllByRole('button')[0]).toHaveAccessibleName(/^0–5 puncte: /u)
  expect(phone?.getByText(/Fiecare coloană: 10 puncte de diferență/u)).toBeInTheDocument()
  expect(desktop?.getByText(/Fiecare coloană: 5 puncte de diferență/u)).toBeInTheDocument()
  // Each group has its own reading line and legend.
  expect(phone?.getByTestId('curse-diferente-reading-phone')).toBeInTheDocument()
  expect(desktop?.getByTestId('curse-diferente-reading')).toBeInTheDocument()
  expect(document.querySelectorAll('[data-testid="curse-diferente-reading"]')).toHaveLength(1)
  // The axis labels sit on column edges: 10-point columns are never labelled mid-column, and none crowds „100 puncte”.
  const ticks = (figure: HTMLElement | undefined) => [...(figure?.querySelectorAll('[data-tick]') ?? [])].map(tick => tick.textContent)
  expect(ticks(figures[0])).toEqual(['0', '30', '50', '70', '100 puncte'])
  expect(ticks(figures[1])).toEqual(['0', '25', '50', '75', '100 puncte'])
  fireEvent.focus(within(narrow).getAllByRole('button')[0] as HTMLElement)
  expect(phone?.getByTestId('curse-diferente-reading-phone')).toHaveTextContent(/^0–10 puncte: /u)
  expect(desktop?.getByTestId('curse-diferente-reading')).toBeEmptyDOMElement()
})

it('exposes the party split of each gap bin on focus, tap and hover, announced once by the bin’s name', async () => {
  fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
  renderPage({ tip: 'curse', judet: 'CJ' })
  const section = within(document.getElementById('curse-diferente') as HTMLElement)
  const panel = within((await section.findByRole('group', { name: /în pași de 5 puncte/u })).closest('figure') as HTMLElement)
  const bin = await panel.findByRole('button', { name: /^0–5 puncte: .*PSD/u })
  const other = panel.getByRole('button', { name: /^95–100 puncte: /u })
  expect(bin.closest('[role="img"]')).toBeNull()
  // The button's name carries the reading; the line under the chart is for the eye only (review, 13 December 2026).
  const reading = panel.getByTestId('curse-diferente-reading')
  expect(reading).toHaveAttribute('aria-hidden', 'true')
  expect(panel.queryByRole('status')).toBeNull()
  fireEvent.focus(bin)
  expect(reading.textContent).toBe(bin.getAttribute('aria-label'))
  // The pointer passing over another bin shows it, and leaving falls back to the focused bin.
  fireEvent.pointerEnter(other)
  expect(reading.textContent).toBe(other.getAttribute('aria-label'))
  fireEvent.pointerLeave(other)
  expect(reading.textContent).toBe(bin.getAttribute('aria-label'))
  fireEvent.blur(bin)
  expect(reading).toBeEmptyDOMElement()
  fireEvent.pointerEnter(bin)
  expect(reading.textContent).toBe(bin.getAttribute('aria-label'))
  fireEvent.pointerLeave(bin)
  expect(reading).toBeEmptyDOMElement()
  fireEvent.click(bin)
  expect(reading.textContent).toBe(bin.getAttribute('aria-label'))
  fireEvent.keyDown(bin, { key: 'Escape' })
  expect(reading).toBeEmptyDOMElement()
})

it('offers the September 2020 gap map while keeping 2016 guarded', async () => {
  renderPage({ tip: 'harta', dupa: 'diferente', nivel: 'localitati', judet: 'CJ', an: 2020 })
  const year = within(document.getElementById('harta-diferente') as HTMLElement).getByRole('combobox', { name: 'Anul' })
  expect(year).toHaveDisplayValue('2020')
  expect(within(year).queryByRole('option', { name: '2016' })).toBeNull()
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Primari 2020')
})

it.each([
  ['primarii', '2004-2012', 'Primării · 2004 → 2012'],
  ['fluxuri', undefined, 'Fluxuri · 2020 → 2024'],
] as const)('heads %s with its pair even with a retained president', (dupa, pereche, title) => {
  renderPage({ tip: 'harta', dupa, pereche, alegere: 'p2025b' })
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
})

it.each([
  [{ dupa: 'diferente', judet: 'CJ', an: 2012 }, /Diferența dintre primii doi la primărie.*Primari 2012/u],
  [{ dupa: 'schimbare' }, /Cât a câștigat sau a pierdut un partid, la Cameră, 2020–2024/u],
  [{ dupa: 'prezenta' }, /Prezența la prezidențiale, turul 2 față de turul 1, 2025, pe județe/u],
] as const)('heads the section shown, not the ballot the address keeps: %o', (choice, title) => {
  renderPage({ tip: 'harta', alegere: 'eu2024', ...choice })
  const heading = screen.getByRole('heading', { level: 1 })
  expect(heading).toHaveTextContent(title)
  expect(heading).not.toHaveTextContent('Europarlamentare')
})
