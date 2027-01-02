import { mockAllIsIntersecting } from 'react-intersection-observer/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import type { ElectionContestPage, ElectionContestsSearch, ElectionEvent, ElectionOccurrence, ElectionResult } from '@/schemas/elections-catalog'
import { contest, day, event, independent, pageOf, result, turnout, votes } from '../test/catalog-fixtures'
import type { ElectionSeed } from '../results/lib/election-views'

/**
 * The election page against its reads, one kind of election at a time: what its first screen says and draws, where each
 * address leads, and what it says when a read fails. The sections' own tests stand beside them.
 */

const api = vi.hoisted(() => ({
  fetchElectionEventsPage: vi.fn(),
  fetchElectionEvent: vi.fn(),
  fetchElectionContests: vi.fn(),
  fetchElectionContest: vi.fn(),
  fetchElectionResult: vi.fn(),
  fetchElectionScopePlaces: vi.fn(),
  fetchEditionResults: vi.fn(),
}))
const analytics = vi.hoisted(() => ({ readEdition: vi.fn(), fetchMapCounties: vi.fn(), fetchPresidentMap: vi.fn(), fetchReferendumCounties: vi.fn(), fetchReferendums: vi.fn(), fetchTurnoutDays: vi.fn() }))

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const { MockElectionsLink } = await import('@/features/elections/test/elections-router-mock')
  return { ...(await importOriginal<typeof import('@tanstack/react-router')>()), Link: MockElectionsLink, useLocation: () => ({ hash: '' }) }
})
vi.mock('@/hooks/use-warm-route-code', () => ({ useWarmRouteCode: () => undefined }))
vi.mock('@/features/landing/components/search/deferred-landing-search', () => ({ DeferredLandingSearch: () => <input aria-label="Localitatea ta" /> }))
vi.mock('../api/elections-catalog-api', () => api)
vi.mock('../analytics/api/elections-analytics-api', () => ({
  mayoraltyEditionQueryOptions: (year: string) => ({ queryKey: ['mayoralties', year], queryFn: () => analytics.readEdition(year), retry: false }),
  fetchMapCounties: analytics.fetchMapCounties,
  fetchPresidentMap: analytics.fetchPresidentMap,
  fetchReferendumCounties: analytics.fetchReferendumCounties,
  fetchReferendums: analytics.fetchReferendums,
  fetchTurnoutDays: analytics.fetchTurnoutDays,
}))

const { ElectionEditionPage } = await import('./election-edition-page')

const election = (family: ElectionEvent['family'], year: number, days: readonly (readonly [string, Partial<ElectionOccurrence>])[]): ElectionEvent =>
  event({ eventKey: `ro:${family}:${year}`, family, year, occurrences: days.map(([date, extra]) => day(date, { occurrenceKey: `ro:${family}:${year}:${date}`, eventKey: `ro:${family}:${year}`, ...extra })) })
const office = (name: string, hasNationalTotals = false, contests = 1) => ({ office: name, contests, hasNationalTotals })
const presidents = election('presidential', 1996, [['1996-11-03', { offices: [office('president')] }], ['1996-11-17', { round: 'r2', kind: 'runoff', offices: [office('president')] }]])
const parliament = election('parliamentary', 2020, [['2020-12-06', { offices: [office('chamber', true, 44), office('senate', true, 43)] }]])
const local = election('local', 2024, [['2024-06-09', { offices: [office('mayor', true, 3186), office('county_council', true, 41)] }]])

const round = (voted: string, ...rows: readonly (readonly [string, string, string])[]) =>
  result({ tallies: rows.map(([name, value, percent]) => votes(independent(name), value, percent)), turnout: [turnout('voted', voted)] })
const FIRST = round('13988388', ['ANA EXEMPLU', '40', '40.00'], ['ION EXEMPLU', '35', '35.00'], ['DAN EXEMPLU', '25', '25.00'])
const LAST = round('13078883', ['ION EXEMPLU', '54', '54.41'], ['ANA EXEMPLU', '46', '45.59'])
const byRound = async (target: { readonly occurrenceKey: string }): Promise<ElectionResult> => (target.occurrenceKey.endsWith('11-17') ? LAST : FIRST)
const chamber = (first: string, second: string) =>
  result({ tallies: [votes(first, '60', '60.00'), votes(second, '40', '40.00'), votes(first, '80', null, { measure: 'mandates', allocationPhase: 'final' }), votes(second, '50', null, { measure: 'mandates', allocationPhase: 'final' })], race: null })
const byChamber = async (target: { readonly office: string }) => (target.office === 'senate' ? chamber('ALIANȚA USR PLUS', 'PARTIDUL SOCIAL DEMOCRAT') : chamber('PARTIDUL SOCIAL DEMOCRAT', 'ALIANȚA USR PLUS'))
const mayors = () => ({ places: new Map([['1', 'psd'], ['2', 'psd'], ['3', 'pnl']].map(([siruta, key]) => [siruta, { county: 'CJ', winner: { key, label: key!.toUpperCase(), families: [key] } }])), unmatched: new Set() })

const onSearchChange = vi.fn()
type Seeds = { readonly initialEvent?: ElectionEvent; readonly seed?: ElectionSeed; readonly openingContests?: { readonly occurrenceKey: string; readonly page: ElectionContestPage } }
function open(shown: ElectionEvent, search: ElectionContestsSearch = {}, seeds: Seeds = {}) {
  api.fetchElectionEvent.mockResolvedValue(shown)
  return render(<ElectionEditionPage electionKey={shown.eventKey} search={search} onSearchChange={onSearchChange} {...seeds} />, { queryClient: createTestQueryClient() })
}
const head = () => within(screen.getByRole('banner'))
const head2 = () => screen.findByRole('banner')

beforeEach(() => {
  vi.resetAllMocks()
  api.fetchElectionEventsPage.mockResolvedValue(pageOf([]))
  api.fetchElectionContests.mockResolvedValue(pageOf([]))
  api.fetchElectionScopePlaces.mockResolvedValue(pageOf([]))
  api.fetchEditionResults.mockResolvedValue([])
  analytics.readEdition.mockResolvedValue(mayors())
  analytics.fetchMapCounties.mockResolvedValue({ ballot: 'c2020', counties: [{ code: 'CJ', votes: [{ line: 'usr', value: 9, suspect: false }, { line: 'psd', value: 1, suspect: false }], whole: 10, verified: true }] })
  analytics.fetchTurnoutDays.mockResolvedValue([])
})

describe('a presidential election', () => {
  it('opens the named presidential office on the last round too', async () => {
    api.fetchElectionResult.mockImplementation(byRound)
    open(presidents, { total: 'president' })
    expect(await screen.findByRole('heading', { name: /^Turul 2, /u })).toBeInTheDocument()
    expect(head().getByText('54.41%')).toBeInTheDocument()
  })

  it('opens on the last round: its sentence, its two sides, and how many voted in each', async () => {
    api.fetchElectionResult.mockImplementation(byRound)
    open(presidents)
    expect(await screen.findByText('Ion Exemplu a primit cele mai multe voturi în turul 2.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alegeri prezidențiale 1996')
    expect(head().getByText('54.41%')).toBeInTheDocument()
    expect(head().getAllByRole('definition').map((item) => item.textContent)).toEqual(['13.99 mil.', '13.08 mil.', '3'])
    const first = screen.getByRole('region', { name: /^Turul 1, /u })
    expect(first).toHaveAttribute('id', 'rezultate-nationale')
    expect(within(first).getAllByText('în turul 2')).toHaveLength(2)
    expect(within(first).getByRole('heading', { name: 'Finaliștii, de la un tur la altul' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/a câștigat|a fost ales|președintele ales/iu)
  })

  it('says the last round failed, with a retry, and never tells the first round’s order in its place', async () => {
    api.fetchElectionResult.mockImplementation(async (target) => {
      if (target.occurrenceKey.endsWith('11-17')) throw new Error('down')
      return FIRST
    })
    open(presidents)
    const alert = await screen.findByRole('alert')
    expect(screen.getByRole('banner')).toContainElement(alert)
    expect(alert).toHaveTextContent('Rezultatele nu s-au încărcat.')
    expect(document.body).not.toHaveTextContent('cele mai multe voturi din primul tur')
    api.fetchElectionResult.mockImplementation(byRound)
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByText('Ion Exemplu a primit cele mai multe voturi în turul 2.')).toBeInTheDocument()
  })

  it('says why there are no counties, where the source has the country alone', async () => {
    api.fetchElectionResult.mockImplementation(byRound)
    open(presidents)
    expect(await screen.findByText(/Pentru această alegere, sursa publică numai totalul național, fără județe\./u)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Pe județe' })).toBeNull()
  })
})

describe('an annulled round', () => {
  const annulled = election('presidential', 2024, [['2024-11-24', { status: 'annulled', offices: [office('president')] }]])

  it.each<[string, () => void]>([
    ['its figures fail to load', () => api.fetchElectionResult.mockRejectedValue(new Error('down'))],
    ['the data has none', () => api.fetchElectionResult.mockResolvedValue(null)],
  ])('is said annulled in the head, though %s', async (_reason, arrange) => {
    arrange()
    open(annulled)
    expect(await head2()).toHaveTextContent('Alegerile au fost anulate.')
  })
})

describe('a parliament', () => {
  it.each([[2016, 2], [2028, 43]] as const)('does not deny county totals outside the map in %i', async (year, contests) => {
    const chamberOffice = { ...office('chamber', true, contests), firstCountyTotal: 'county:AB' }
    api.fetchElectionResult.mockImplementation(byChamber)
    open(election('parliamentary', year, [[`${year}-12-11`, { offices: [chamberOffice] }]]))
    const band = await screen.findByRole('region', { name: 'Prezența' })
    expect(band).not.toHaveTextContent('numai totalul național')
  })

  it('names the source of votes that no official document gives, only while they carry its mark', async () => {
    const byElection = election('parliamentary', 2014, [['2014-05-25', { kind: 'partial', offices: [office('chamber', true)] }]])
    const copied = (issues: string[]) => result({ tallies: [votes('PARTIDUL EXEMPLU A', '60', '60.00', { issues }), votes('PARTIDUL EXEMPLU B', '40', '40.00', { issues })], race: null })
    api.fetchElectionResult.mockResolvedValue(copied(['REFERENCE_SECONDARY_SOURCE']))
    const { unmount } = open(byElection)
    const note = await screen.findByText(/^Voturile pe liste vin din copia păstrată de Rezultate Vot și nu sunt verificate cu un document oficial\./u)
    // Said before the first share a reader meets, the head's sentence included.
    expect(note.compareDocumentPosition(screen.getAllByText(/60\.00/u)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText(/voturile pe liste: Rezultate Vot$/u)).toBeInTheDocument()
    unmount()
    api.fetchElectionResult.mockResolvedValue(copied([]))
    open(byElection)
    await screen.findAllByText(/60\.00/u)
    expect(document.body).not.toHaveTextContent('Rezultate Vot')
  })

  it('opens on the Chamber and changes to the Senate through the address', async () => {
    api.fetchElectionResult.mockImplementation(byChamber)
    open(parliament)
    expect(await screen.findByText('PSD a primit cele mai multe voturi la Cameră (60.00%), iar Alianța USR PLUS la Senat (60.00%).')).toBeInTheDocument()
    expect(head().getByRole('img', { name: 'Camera Deputaților: PSD 80, Alianța USR PLUS 50' })).toBeInTheDocument()
    fireEvent.click(head().getByRole('radio', { name: 'Senatul' }))
    expect(onSearchChange).toHaveBeenCalledWith({ total: 'senate' })
  })

  it('keeps only the applicable roster warning when all valid votes are listed', async () => {
    const marked = { issues: ['INCOMPLETE_BALLOT_ROSTER'] }
    api.fetchElectionResult.mockResolvedValue(result({
      tallies: [votes('LISTA A', '60', '60.00', marked), votes('LISTA B', '40', '40.00')],
      turnout: [turnout('valid', '100')], race: null,
    }))
    open(election('parliamentary', 2016, [['2016-12-11', { offices: [office('chamber', true)] }]]))
    await head2()
    fireEvent.click(await head().findByRole('button', { name: /De știut despre aceste cifre/u }))
    const notes = (await screen.findByText('De știut')).parentElement
    expect(notes).toHaveTextContent('voturile listate însumează toate voturile valabile')
    expect(notes).not.toHaveTextContent(/INCOMPLETE_BALLOT_ROSTER|De aceea nu afișăm clasamentul/u)
  })

  it('draws the chamber and the county the address names, an alliance under its printed name', async () => {
    api.fetchElectionResult.mockImplementation(byChamber)
    open(parliament, { total: 'senate', zona: 'CJ' })
    expect(await screen.findByRole('img', { name: 'Senatul: Alianța USR PLUS 80, PSD 50' })).toBeInTheDocument()
    mockAllIsIntersecting(true)
    const counties = screen.getByRole('region', { name: 'Pe județe' })
    expect(await within(counties).findByRole('heading', { name: 'Cluj' })).toBeInTheDocument()
    expect(within(counties).getAllByText('Alianța USR PLUS').length).toBeGreaterThan(0)
    expect(within(counties).getByRole('link', { name: 'Rezultatul complet din județ' })).toHaveAttribute('href', '/alegeri/contest/ro:parliamentary:2020:2020-12-06:senate:county:CJ')
    fireEvent.click(within(counties).getByRole('button', { name: 'Toată țara' }))
    expect(onSearchChange).toHaveBeenCalledWith({ total: 'senate', zona: undefined })
  })
})

describe('a county in the address', () => {
  const NOTE = /doar totalurile naționale/u

  it('is not denied to a result that is late or failed, nor to one whose counties stand further down', async () => {
    const modern = election('presidential', 2025, [['2025-05-04', { offices: [office('president')] }], ['2025-05-18', { round: 'r2', kind: 'runoff', offices: [office('president')] }]])
    api.fetchElectionResult.mockImplementation(async (target) => {
      if (target.occurrenceKey.endsWith('05-18')) throw new Error('down')
      return FIRST
    })
    const { unmount } = open(modern, { zona: 'CJ' })
    expect(await screen.findByRole('region', { name: 'Pe județe' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(NOTE)).toBeNull()
    unmount()

    const old = election('parliamentary', 2012, [['2012-12-09', { offices: [{ ...office('chamber', true, 44), firstCountyTotal: 'county:AB' }, { ...office('senate', true, 43), firstCountyTotal: 'county:AB' }] }]])
    api.fetchElectionResult.mockImplementation(byChamber)
    open(old, { total: 'senate', zona: 'CJ' })
    expect(await screen.findByRole('region', { name: 'Rezultatul dintr-un județ' })).toBeInTheDocument()
    expect(screen.queryByText(NOTE)).toBeNull()
  })
})

describe('a local election', () => {
  it('opens on the mayoralties it counts, with the place search under them', async () => {
    api.fetchElectionResult.mockResolvedValue(chamber('PARTIDUL SOCIAL DEMOCRAT', 'PARTIDUL NAȚIONAL LIBERAL'))
    open(local)
    expect(await screen.findByText('PSD a câștigat cele mai multe primării.')).toBeInTheDocument()
    expect(head().getByRole('img', { name: 'Primării câștigate: PSD 2, PNL 1' })).toBeInTheDocument()
    const search = within(screen.getByRole('region', { name: 'Cum s-a votat la tine' }))
    expect(search.getByRole('link', { name: 'Cluj-Napoca' })).toHaveAttribute('href', '/alegeri/loc/54975')
  })

  it('stands on the server’s counts, and says the counties failed when their table does', async () => {
    analytics.readEdition.mockRejectedValue(new Error('down'))
    api.fetchElectionResult.mockResolvedValue(null)
    const seed = { results: [], mayors: { lines: [{ key: 'psd', line: 'psd' as const, name: 'PSD', value: 7 }, { key: 'pnl', line: 'pnl' as const, name: 'PNL', value: 4 }], rest: 0, counted: 11, missing: 0 } }
    open(local, {}, { initialEvent: local, seed })
    expect(screen.getByText('PSD a câștigat cele mai multe primării.')).toBeInTheDocument()
    // Still coming is not failed.
    expect(screen.queryByText('Rezultatele pe județe nu s-au încărcat.')).toBeNull()
    expect(await screen.findByText('Rezultatele pe județe nu s-au încărcat.')).toBeInTheDocument()
    expect(screen.getByText('PSD a câștigat cele mai multe primării.')).toBeInTheDocument()
  })

  it('keeps the server’s counts when the address changes and brings none, while the table is still coming', () => {
    analytics.readEdition.mockReturnValue(new Promise(() => undefined))
    const seed = { results: [], mayors: { lines: [{ key: 'psd', line: 'psd' as const, name: 'PSD', value: 7 }, { key: 'pnl', line: 'pnl' as const, name: 'PNL', value: 4 }], rest: 0, counted: 11, missing: 0 } }
    const view = open(local, {}, { initialEvent: local, seed })
    view.rerender(<ElectionEditionPage electionKey={local.eventKey} search={{ data: '2024-06-09' }} onSearchChange={onSearchChange} initialEvent={local} />)
    expect(screen.getByText('PSD a câștigat cele mai multe primării.')).toBeInTheDocument()
    // The page's own table first: the other four wait for it.
    expect(analytics.readEdition.mock.calls.map(([year]) => year)).toEqual(['2024'])
  })

  it('puts the office the address names first in the full result, and says when it has no counties', async () => {
    const offices = election('local', 2024, [['2024-06-09', { offices: [office('mayor', true, 3186), office('county_council', true, 41), office('county_council_president', true, 41)] }]])
    api.fetchElectionResult.mockResolvedValue(chamber('PARTIDUL SOCIAL DEMOCRAT', 'PARTIDUL NAȚIONAL LIBERAL'))
    open(offices, { total: 'county_council_president', zona: 'CJ' })
    const results = await screen.findByRole('region', { name: 'Voturile, pe funcții' })
    await waitFor(() => expect(within(results).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Președinții consiliilor județene'))
    expect(await screen.findByText(/Pentru această funcție sunt disponibile aici doar totalurile naționale\./u)).toHaveTextContent('Președinții consiliilor județene')
  })

  it('draws a hundred votes, never one dot for each of the country’s councillors', async () => {
    const councils = election('local', 2024, [['2024-06-09', { offices: [office('local_council', true, 3186)] }]])
    api.fetchElectionResult.mockResolvedValue(chamber('PARTIDUL SOCIAL DEMOCRAT', 'PARTIDUL NAȚIONAL LIBERAL'))
    open(councils, { total: 'local_council' })
    expect(await head2()).toBeInTheDocument()
    expect(await head().findByRole('heading', { name: 'Din 100 de voturi valabile' })).toBeInTheDocument()
    expect(document.querySelector('header circle')).toBeNull()
  })

  it('shows by-elections as their contests, latest day first, with no picture of a country', async () => {
    const partial = election('local', 2025, [['2025-05-04', { kind: 'partial', offices: [office('mayor', false, 2)] }]])
    const page = pageOf([contest(), contest({ contestKey: 'k:2', race: null })])
    open(partial, {}, { initialEvent: partial, openingContests: { occurrenceKey: 'ro:local:2025:2025-05-04', page } })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alegeri locale parțiale 2025')
    const cards = within(screen.getByRole('region', { name: 'Scrutinele' })).getAllByRole('link')
    expect(cards[0]).toHaveTextContent(/PrimarVictoria \(Iași\)PNL61\.6%PSD32\.0%/u)
    expect(cards[1]).toHaveTextContent('Primul la voturi: necalculat')
    // Most county seats did not vote that day: under „Cum s-a votat la tine" they would read as if they had.
    const search = within(screen.getByRole('region', { name: 'Cum s-a votat la tine' }))
    expect(search.getByLabelText('Localitatea ta')).toBeInTheDocument()
    expect(search.queryAllByRole('link')).toEqual([])
    expect(head().queryByRole('img')).toBeNull()
  })
})

describe('a referendum', () => {
  const vote = election('referendum', 2019, [['2019-05-26', { offices: [office('referendum:q1')], referendumValidity: 'valid_consultative' }]])
  const question = (extra: Parameters<typeof contest>[0] = {}) =>
    contest({ contestKey: 'ro:referendum:2019:2019-05-26:referendum:q1:national', occurrenceKey: 'ro:referendum:2019:2019-05-26', office: 'referendum:q1', ballotQuestion: 'Sunteți de acord?', jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null }, ...extra })
  const answers = result({ tallies: [votes({ kind: 'ballot_option', label: 'DA' }, '86', '86.00'), votes({ kind: 'ballot_option', label: 'NU' }, '14', '14.00')], race: null })

  const two = election('referendum', 2019, [['2019-05-26', { offices: [office('referendum:q1'), office('referendum:q2')] }]])
  const second = question({ office: 'referendum:q2', contestKey: question().contestKey.replace(':q1:', ':q2:'), ballotQuestion: 'A doua întrebare?' })
  const counted = (value: string) => ({ ...answers, turnout: [turnout('voted', value)], participation: null })

  it('keeps the two turnout counts under their own question numbers', async () => {
    api.fetchElectionContests.mockResolvedValue(pageOf([question(), second]))
    api.fetchElectionResult.mockImplementation(async ({ office }: { office: string }) => counted(office === second.office ? '213' : '104'))
    open(two)
    await waitFor(() => expect(screen.getAllByTestId('scrutin-prezenta')).toHaveLength(2))
    const blocks = screen.getAllByTestId('scrutin-prezenta')
    expect(blocks[0]).toHaveTextContent('Întrebarea 1Au votat104')
    expect(blocks[1]).toHaveTextContent('Întrebarea 2Au votat213')
  })

  it.each(['error', 'missing'])('keeps the other answer and the question count on %s', async (state) => {
    api.fetchElectionContests.mockResolvedValue(pageOf([question(), second]))
    api.fetchElectionResult.mockImplementation(async ({ office }: { office: string }) => {
      if (office === second.office) return counted('213')
      if (state === 'error') throw new Error('down')
      return null
    })
    open(two)
    await head2()
    expect(await head().findByText('86.00%')).toBeInTheDocument()
    expect(screen.getByRole('banner')).toHaveTextContent('2 întrebări în aceeași zi.')
    expect(head().queryByRole('definition')).toBeNull()
    const first = head().getByRole('heading', { name: 'Sunteți de acord?' }).closest('li')
    const message = state === 'error' ? 'Rezultatele nu s-au încărcat.' : 'Totalurile pentru această selecție nu sunt disponibile în date.'
    await waitFor(() => expect(first).toHaveTextContent(message))
    expect(screen.getByTestId('scrutin-prezenta')).toHaveTextContent('Întrebarea 2Au votat213')
  })

  it('gives each question its answer, and the day its validity', async () => {
    api.fetchElectionContests.mockResolvedValue(pageOf([question()]))
    api.fetchElectionResult.mockResolvedValue(answers)
    open(vote)
    expect(await screen.findByRole('heading', { name: 'Sunteți de acord?' })).toBeInTheDocument()
    expect(await head().findByText('86.00%')).toBeInTheDocument()
    expect(head().getByText(/Referendumul a fost consultativ/u)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/a primit cele mai multe voturi|cine a avut/u)
  })

  it('leaves unrecognised years unlabelled unless the contest identifies a local vote', async () => {
    const { electionEventSchema } = await import('@/schemas/elections-catalog')
    const other = (year: number, scope?: string) => {
      const date = `${year}-06-14`
      const contestKey = scope && `ro:referendum:${year}:${date}:referendum:q1:${scope}`
      return electionEventSchema.parse(election('referendum', year, [[date, { offices: [{ ...office('referendum:q1'), contestKey }] }]]))
    }
    api.fetchElectionEventsPage.mockResolvedValue(pageOf([vote, other(2026, 'uat:119386'), other(2027), other(2028, 'national')]))
    api.fetchElectionContests.mockResolvedValue(pageOf([question()]))
    api.fetchElectionResult.mockResolvedValue(answers)
    analytics.fetchReferendums.mockResolvedValue({})
    open(vote)
    const strip = within(await screen.findByRole('navigation', { name: 'Celelalte ediții' }))
    expect(strip.getByText('2026').closest('a')).toHaveTextContent('local')
    for (const year of ['2027', '2028']) expect(strip.getByText(year).closest('a')?.textContent?.trim()).toBe(year)
  })

  it('is named by the place that voted, where one place did', async () => {
    api.fetchElectionContests.mockResolvedValue(pageOf([question({ jurisdiction: contest().jurisdiction })]))
    // The question names the place: its answer may fail.
    api.fetchElectionResult.mockRejectedValue(new Error('down'))
    open(vote)
    expect(await screen.findByText('Victoria (Iași)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Referendum local 2019')
  })
})

describe('any election', () => {
  it('states its record, closed, and offers the list of its contests', async () => {
    api.fetchElectionResult.mockImplementation(byRound)
    open(presidents)
    const facts = (await screen.findByText('Cheia alegerii', { selector: 'dt' })).closest('details')
    expect(facts).not.toHaveAttribute('open')
    expect(facts).toHaveTextContent('ro:presidential:1996')
    expect(facts?.querySelector('time')).toHaveAttribute('dateTime', '2026-10-20T17:27:21.366Z')
    expect(screen.getByText('Toate scrutinele')).toBeInTheDocument()
    expect(api.fetchElectionContests).not.toHaveBeenCalled()
  })

  it('answers one the API does not have as missing, not as a failure', async () => {
    api.fetchElectionEvent.mockResolvedValue(null)
    render(<ElectionEditionPage electionKey="ro:local:1999" search={{}} onSearchChange={onSearchChange} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByRole('heading', { name: 'Alegerea nu a fost găsită' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows a failed read of the election with its retry', async () => {
    api.fetchElectionResult.mockImplementation(byRound)
    api.fetchElectionEvent.mockRejectedValueOnce(new Error('down')).mockResolvedValue(presidents)
    render(<ElectionEditionPage electionKey={presidents.eventKey} search={{}} onSearchChange={onSearchChange} />, { queryClient: createTestQueryClient() })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele alegerii nu s-au încărcat.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alegeri prezidențiale 1996'))
  })
})
