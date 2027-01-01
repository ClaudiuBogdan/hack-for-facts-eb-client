import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import type { ElectionContest, ElectionEvent, ElectionResult } from '@/schemas/elections-catalog'
import { contest, event, independent, result, turnout, votes } from '../test/catalog-fixtures'

const { fetchElectionContest, fetchElectionResult, fetchElectionEvent, fetchElectionScopePlaces } = vi.hoisted(() => ({
  fetchElectionScopePlaces: vi.fn(),
  fetchElectionContest: vi.fn(),
  fetchElectionResult: vi.fn(),
  fetchElectionEvent: vi.fn(),
}))

vi.mock('@/lib/graphql/graphql-client', async (original) => ({
  ...await original<typeof import('@/lib/graphql/graphql-client')>(),
  graphqlQuery: vi.fn().mockResolvedValue({ electionIssueDescriptions: [{ code: 'OFFICIAL_TOTAL_DIFFERS', description: 'Descriere exemplu.' }] }),
}))

vi.mock('@tanstack/react-router', async () => {
  const { MockElectionsLink } = await import('@/features/elections/test/elections-router-mock')
  return { Link: MockElectionsLink, useNavigate: () => vi.fn() }
})
vi.mock('../api/elections-catalog-api', () => ({
  fetchElectionEvent,
  fetchElectionContests: vi.fn(),
  fetchElectionContest,
  fetchElectionResult,
  fetchElectionScopePlaces,
}))

const { ElectionContestPage } = await import('./election-contest-page')

const CONTEST = contest()
const KEY = CONTEST.contestKey
const EVENT = event()
/** Three lists: a ranking. The fixture's own two are drawn against each other. */
const THIRD = votes('LISTA EXEMPLU', '116', '6.36')
const RESULT = result({ tallies: [...result().tallies, THIRD] })

/** The rows of the full ranking, in the results band. */
const ranking = () => Array.from(within(document.getElementById('rezultate')!).getAllByRole('list')[0]!.children)
const ballots = () => screen.getByTestId('scrutin-prezenta')
/** Opens the reason the API gives no rate of participation. */
const missingRate = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'De ce lipsește rata prezenței' }))
  return screen.findByRole('dialog', { name: 'De ce lipsește rata prezenței' })
}

function renderContest(seed: { readonly scopeKey?: string; readonly initialContest?: ElectionContest; readonly initialResult?: ElectionResult | null; readonly initialEvent?: ElectionEvent } = {}) {
  return render(<ElectionContestPage contestKey={seed.initialContest?.contestKey ?? KEY} {...seed} />, { queryClient: createTestQueryClient() })
}

const NATION = { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null } as const
/** One day only: the page then asks for no other day of the race. */
const ONE_DAY = event({ occurrences: [EVENT.occurrences[0]!] })
const factOf = (label: string) => screen.getAllByText(label, { selector: 'dt' })[0]?.nextElementSibling

beforeEach(() => {
  for (const mock of [fetchElectionContest, fetchElectionResult, fetchElectionEvent, fetchElectionScopePlaces]) mock.mockReset()
  fetchElectionScopePlaces.mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0, hasMore: false })
  // A contest beside this one that the API does not have.
  fetchElectionResult.mockResolvedValue(null)
})

describe('a contest’s page', () => {
  it('identifies the 2016 protected Chamber seats on the national contest page', () => {
    const eventKey = 'ro:parliamentary:2016'
    const occurrenceKey = eventKey + ':2016-12-11'
    const allocation = contest({
      eventKey, occurrenceKey, contestKey: occurrenceKey + ':chamber:national', office: 'chamber', race: null,
      jurisdiction: { placeKey: 'national', placeType: 'national', name: 'România', countyName: null, countyCode: null, sirutaCode: null },
    })
    renderContest({ initialContest: allocation, initialEvent: event({ eventKey, family: 'parliamentary', year: 2016 }), initialResult: result() })
    expect(screen.getByRole('heading', { level: 1, name: /^Mandate ale minorităților alocate la nivel național, 11 (?:decembrie|December) 2016$/u })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rezultatul din toată țara' })).toHaveAttribute('href', '/alegeri/ro:parliamentary:2016')
  })

  it('names the place and office, and states the contest’s facts with its ballot day', async () => {
    fetchElectionContest.mockResolvedValue(CONTEST)
    fetchElectionResult.mockResolvedValue(RESULT)
    fetchElectionEvent.mockResolvedValue(EVENT)
    renderContest()

    expect(await screen.findByRole('heading', { level: 1, name: 'Victoria (Iași), 2024' })).toBeInTheDocument()
    expect(factOf('Funcție')).toHaveTextContent('Primar')
    expect(factOf('Tip de loc')).toHaveTextContent('Localitate')
    expect(factOf('Județ')).toHaveTextContent('IAȘI')
    expect(factOf('Cod SIRUTA')).toHaveTextContent('100004')
    expect((await screen.findAllByText('June 9, 2024')).length).toBeGreaterThan(0)
    expect(screen.getByText(/județul Iași/u)).toBeInTheDocument()
    // One text in the HTML, for whoever reads it without a browser.
    expect(screen.getByRole('heading', { level: 1 }).childNodes).toHaveLength(1)
    expect(factOf('Ziua de vot')).toHaveTextContent('June 9, 2024, vot general')
    expect(factOf('Tur')).toHaveTextContent(/^1$/u)
    expect(factOf('Stare')).toHaveTextContent('Ținut')
    expect(factOf('Cheia scrutinului')).toHaveTextContent(KEY)
    expect(screen.getByRole('link', { name: 'Alegeri locale 2024' })).toHaveAttribute('href', '/alegeri/ro:local:2024')
    expect(screen.getByRole('link', { name: 'Rezultatul întregii alegeri' })).toHaveAttribute('href', '/alegeri/ro:local:2024')
    expect(fetchElectionResult).toHaveBeenCalledWith(CONTEST, expect.any(AbortSignal))
  })

  it('says who had the most votes and by how much, then every contender and the ballots', () => {
    renderContest({ initialContest: CONTEST, initialResult: RESULT, initialEvent: ONE_DAY })

    expect(screen.getByText('PNL a primit cele mai multe voturi: 61.62%, cu 540 peste PSD.')).toBeInTheDocument()
    expect(ranking().map((row) => row.textContent)).toEqual([expect.stringMatching(/^PNL61\.62%1[.,]124 de voturi$/u), expect.stringMatching(/^PSD32\.02%584 de voturi$/u), expect.stringMatching(/^Lista Exemplu6\.36%/u)])
    expect(factOf('puncte între primii doi')?.parentElement).toHaveTextContent('29.61')
    expect(ballots()).toHaveTextContent('Înscriși pe liste3,624')
    expect(ballots()).toHaveTextContent('Prezență: 52.76% (1,912 / 3,624)')
    // Blank votes are not in the data: said, never 0.
    expect(ballots()).toHaveTextContent('Nu sunt în date: voturi albe.')
    expect(document.body).not.toHaveTextContent(/câștig|\bales(?:ul|ă)?\b/iu)
    expect(fetchElectionContest).not.toHaveBeenCalled()
  })

  it('shows the printed name next to the short party name, and who received the seat', () => {
    const named = votes('PARTIDUL SOCIAL DEMOCRAT', '1', null, { candidate: { label: 'ANA EXEMPLU' } })
    // As the API serves it: the seat names the list, never the candidate.
    const seat = votes('PARTIDUL SOCIAL DEMOCRAT', '1', null, { measure: 'mandates', allocationPhase: 'final' })
    renderContest({ initialContest: CONTEST, initialEvent: ONE_DAY, initialResult: result({ tallies: [named, THIRD, seat] }) })
    const row = ranking().find((item) => item.textContent?.startsWith('Ana Exemplu · PSD'))
    expect(row).toHaveTextContent('a primit mandatul')
  })

  it('names an independent by the ballot name the API serves, and says they are independent', () => {
    const withIndependent = result({ tallies: [votes({ ...independent(), label: 'ION EXEMPLU' }, '6168642', '53.60'), votes('ALIANȚA PENTRU UNIREA ROMÂNILOR', '5339053', '46.40'), votes('LISTA EXEMPLU', '1', '0.00')] })
    renderContest({ initialContest: CONTEST, initialResult: withIndependent, initialEvent: ONE_DAY })
    expect(screen.getByText(/^Ion Exemplu \(independent\) a primit cele mai multe voturi/u)).toBeInTheDocument()
    expect(ranking()[0]).toHaveTextContent('Ion Exemplu · independent')
    expect(ranking()[1]).toHaveTextContent('AUR')
    expect(ranking()[1]).not.toHaveTextContent('independent')
  })

  it('draws two candidates against each other once, and says the gap alone', () => {
    const two = result({ tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '1124', '61.62'), votes('PARTIDUL SOCIAL DEMOCRAT', '700', '38.38')] })
    renderContest({ initialContest: CONTEST, initialResult: two, initialEvent: ONE_DAY })
    expect(screen.getByText('PNL a primit cele mai multe voturi, cu 540 peste PSD.')).toBeInTheDocument()
    expect(screen.getAllByText('61.62%')).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Prezența la vot' })).toContainElement(ballots())
  })

  it('presents an incomplete list as what was reported: no count of candidates, no complete list', () => {
    const roster = (label: string, value: string, percent: string) => votes(label, value, percent, { issues: ['INCOMPLETE_BALLOT_ROSTER'] })
    renderContest({ initialContest: CONTEST, initialResult: result({ race: null, tallies: [roster('LISTA A', '9', '50.00'), roster('LISTA B', '5', '30.00')] }), initialEvent: ONE_DAY })
    expect(screen.getByRole('region', { name: 'Cifrele raportate' })).toBeInTheDocument()
    expect(screen.queryByText('candidați')).not.toBeInTheDocument()
    // 80 of 100: the two are not set against each other, and the rest is nobody's.
    expect(screen.getByRole('img', { name: /nelistate în sursă 20$/u })).toBeInTheDocument()
  })

  it('says the votes are missing where only the seat is served, and who received it', () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ race: null, tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '1', null, { measure: 'mandates', allocationPhase: 'final' })] }), initialEvent: ONE_DAY })
    expect(screen.getByText('Voturile nu sunt în date.')).toBeInTheDocument()
    expect(ranking()[0]?.textContent).toBe('PSDa primit mandatul')
    expect(document.body).not.toHaveTextContent(/0 (?:de )?mandate/u)
    expect(screen.queryByText('candidați')).not.toBeInTheDocument()
  })

  it('says a tie, and names nobody first', () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ tallies: RESULT.tallies, race: { tied: true, marginVotes: '0', marginPoints: '0.00', issues: [] } }), initialEvent: ONE_DAY })
    expect(screen.getByText('Egalitate la voturi între primii doi.')).toBeInTheDocument()
    expect(screen.queryByText(/a primit cele mai multe voturi/u)).not.toBeInTheDocument()
  })

  it('names nobody first where the list of candidates is not complete, and says so', () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ tallies: [votes('LISTA A', '5', '60.00', { issues: ['INCOMPLETE_BALLOT_ROSTER'] })] }), initialEvent: ONE_DAY })
    expect(screen.getByText('Sursa nu stabilește lista completă a concurenților. Afișăm voturile raportate, fără clasament.')).toBeInTheDocument()
    expect(screen.queryByText(/a primit cele mai multe voturi/u)).not.toBeInTheDocument()
  })

  it('heads a runoff by its day, so two days of one race are two headings', () => {
    const key = 'ro:local:2024:2024-06-23:mayor:uat:100004'
    renderContest({ initialContest: contest({ contestKey: key, occurrenceKey: 'ro:local:2024:2024-06-23', ballotKind: 'runoff' }), initialResult: RESULT, initialEvent: EVENT })
    expect(screen.getByRole('heading', { level: 1, name: /^Victoria \(Iași\), (?:23 iunie 2024|23 June 2024)$/u })).toBeInTheDocument()
    // The heading holds the day: the line under it says only what kind of day it was.
    expect(screen.getByText(/județul Iași/u).textContent).toMatch(/^județul Iași · balotaj$/u)
  })

  it('puts what to know behind one marker: unchecked figures, missing mandates and the issue codes', async () => {
    const flagged = result({
      participation: null,
      tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '1124', null, { status: 'SUSPECT', issues: ['OFFICIAL_TOTAL_DIFFERS'] })],
      turnout: [turnout('voted', '1912', { issues: ['POSTAL_VOTED_ENVELOPES'] })],
    })
    renderContest({ initialContest: CONTEST, initialResult: flagged, initialEvent: EVENT })
    expect(ballots()).toHaveTextContent('Au votat1,912')
    expect(ranking()[0]).toHaveTextContent('defect cunoscut')
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    const notes = await screen.findByText('De știut')
    const list = notes.parentElement
    expect(list).toHaveTextContent('Unele cifre au un defect cunoscut; sunt marcate acolo unde apar.')
    expect(list).toHaveTextContent('Verificarea unora dintre cifre este incompletă.')
    expect(list).toHaveTextContent('Unele procente lipsesc')
    expect(list).toHaveTextContent('Mandatele nu sunt în date.')
    // A coverage cell's code explains a missing measure, so it is listed too. The test locale is English, which has its
    // own text for every known code even where the server dictionary lacks it (review, 13 December 2026).
    expect(list).toHaveTextContent('Documentele disponibile nu atestă repartizarea mandatelor pentru acest rezultat.')
    expect(await within(list!).findByText('Cifra diferă de totalul oficial folosit pentru comparație.')).toBeInTheDocument()
    expect(list).toHaveTextContent('Cifra de prezență include plicurile exterioare primite prin corespondență.')
    expect(list).not.toHaveTextContent(/NO_ALLOCATION_EVIDENCE|POSTAL_VOTED_ENVELOPES/u)
  })

  it('gives the plain reason where the rate is missing and no known cause is marked', async () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ participation: null }), initialEvent: ONE_DAY })
    expect(await missingRate()).toHaveTextContent('Nu se calculează din aceste cifre')
  })

  it.each([true, false])('explains the deferred European seat only for the flagged final award (%s)', (deferred) => {
    const award = votes('PARTIDUL SOCIAL DEMOCRAT', '9', null, { measure: 'mandates', allocationPhase: 'final', issues: deferred ? ['EUROPEAN_SEAT_EFFECTIVE_2020'] : [] })
    renderContest({ initialContest: contest({ office: 'european_parliament' }), initialResult: result({ tallies: [award] }), initialEvent: EVENT })
    expect(screen.queryByText(/Victor Negrescu/u) !== null).toBe(deferred)
    expect(screen.getByRole('heading', { name: 'Mandate: 9' })).toBeInTheDocument()
    expect(ranking()[0]).toHaveTextContent(/PSD9 (?:de )?mandate/u)
  })

  it('explains where European Parliament seats are allocated on a local result', async () => {
    renderContest({ initialContest: contest({ office: 'european_parliament' }), initialResult: result({ place: CONTEST.jurisdiction }), initialEvent: EVENT })
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText('Mandatele pentru Parlamentul European se repartizează la nivel național.')).toBeInTheDocument()
    expect(screen.queryByText(/Victor Negrescu/u)).not.toBeInTheDocument()
  })

  it('shows the polling interval, invalidation and unclassified participant difference', () => {
    const eventKey = 'ro:referendum:2018'
    const occurrenceKey = eventKey + ':2018-10-06'
    const day = { ...EVENT.occurrences[0]!, occurrenceKey, eventKey, ballotDate:'2018-10-06', ballotEndDate: '2018-10-07', referendumValidity: 'quorum_not_met' as const, offices:[{office:'referendum:q1',contests:1}] }
    const ballot = contest({contestKey:occurrenceKey+':referendum:q1:national', occurrenceKey,eventKey,office:'referendum:q1', ballotQuestion:'Întrebare', race:null, jurisdiction:{placeKey:'national',placeType:'national',name:'România',countyName:null,countyCode:null,sirutaCode:null}})
    const withPeriod = event({eventKey,family:'referendum',year:2018,occurrences:[day]})
    const figures = result({race:null,participation:null,tallies:[],turnout:[turnout('voted','3857308'),turnout('valid','3781144'),turnout('invalid','76111')]})
    renderContest({initialContest:ballot,initialResult:figures,initialEvent:withPeriod})
    expect(factOf('Perioada de vot')?.querySelector('time[datetime="2018-10-06"]')).toBeInTheDocument()
    expect(factOf('Perioada de vot')?.querySelector('time[datetime="2018-10-07"]')).toBeInTheDocument()
    expect(factOf('Validitatea referendumului')).toHaveTextContent('Cvorumul de participare nu a fost atins')
    expect(ballots()).toHaveTextContent('Participanți peste totalul voturilor valabile și nule: 53')
    // Said at the top too: the validity is this result's answer.
    expect(screen.getAllByText(/Cvorumul de participare nu a fost atins/u)).toHaveLength(2)
  })

  it.each(['Este aprobată propunerea?', null])('shows referendum choices without a race or a mandate (%s)', (question) => {
    const ballot = { ...CONTEST, office: 'referendum:q1', ballotQuestion: question }
    const answers = result({ race: null, tallies: [votes({kind: 'ballot_option', label: 'Da'}, '10', '62.50'), votes({kind: 'ballot_option', label: 'Nu'}, '6', '37.50')] })
    renderContest({ initialContest: ballot, initialResult: answers, initialEvent: EVENT })
    if (question) expect(screen.getByRole('heading', { name: question })).toBeInTheDocument()
    // Two answers stand against each other, once.
    expect(screen.getAllByText('62.50%')).toHaveLength(1)
    expect(screen.getByText('Da')).toBeInTheDocument()
    expect(screen.getByText('Nu')).toBeInTheDocument()
    expect(screen.queryByText(/a primit cele mai multe voturi/u)).not.toBeInTheDocument()
    expect(screen.queryByText('Mandatele nu sunt în date.')).not.toBeInTheDocument()
  })

  it('shows a county council’s two allocations apart, never summed, and the final one alone where it is served', () => {
    const seat = (value: string, allocationPhase: 'man_1' | 'man_2' | 'final') => votes('PARTIDUL NAȚIONAL LIBERAL', value, null, { measure: 'mandates', allocationPhase })
    const council = contest({ office: 'county_council' })
    const { unmount } = renderContest({ initialContest: council, initialResult: result({ tallies: [...RESULT.tallies, seat('12', 'man_1'), seat('1', 'man_2')] }), initialEvent: ONE_DAY })
    expect(screen.getByRole('heading', { name: 'Mandate, prima repartizare: 12' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mandate, a doua repartizare: 1' })).toBeInTheDocument()
    expect(screen.queryByText(/\b13\b/u)).not.toBeInTheDocument()
    unmount()

    renderContest({ initialContest: council, initialResult: result({ tallies: [...RESULT.tallies, seat('12', 'man_1'), seat('1', 'man_2'), seat('13', 'final')] }), initialEvent: ONE_DAY })
    expect(screen.getByRole('heading', { name: 'Mandate: 13' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /repartizare/u })).not.toBeInTheDocument()
  })

  it('says first that a contest with figures was annulled, and names nobody first', () => {
    renderContest({ initialContest: contest({ status: 'annulled' }), initialResult: RESULT, initialEvent: ONE_DAY })
    expect(screen.getByText('Scrutinul a fost anulat. Cifrele sunt cele numărate înainte de anulare.')).toBeInTheDocument()
    expect(screen.queryByText(/a primit cele mai multe voturi/u)).not.toBeInTheDocument()
  })

  it('says an annulled contest without figures has none, and that it was annulled', async () => {
    const annulled = contest({ status: 'annulled', race: null })
    renderContest({ initialContest: annulled, initialResult: null, initialEvent: EVENT })
    expect(screen.getByText('Locul scrutinului nu are cifre în date.')).toBeInTheDocument()
    expect(factOf('Stare')).toHaveTextContent('Anulat')
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText(/Scrutinul a fost anulat; cifrele lui/u)).toBeInTheDocument()
  })

  it('keeps the day in a heading whose event cannot be read, so a runoff never reads as the first round', async () => {
    fetchElectionEvent.mockRejectedValue(new Error('upstream down'))
    renderContest({ initialContest: contest({ contestKey: 'ro:presidential:2025:2025-05-18:president:national', occurrenceKey: 'ro:presidential:2025:2025-05-18', office: 'president', jurisdiction: NATION }), initialResult: RESULT })
    expect(await screen.findByRole('heading', { level: 1, name: /18 (?:mai|May) 2025$/u })).toBeInTheDocument()
  })

  it('puts a sector in București, not in a county', () => {
    renderContest({ initialContest: contest({ jurisdiction: { placeKey: 'uat:179150', placeType: 'uat', sirutaCode: '179150', countyCode: 'B', name: 'SECTORUL 2', countyName: 'MUNICIPIUL BUCUREȘTI' } }), initialResult: RESULT, initialEvent: ONE_DAY })
    expect(screen.getByRole('heading', { level: 1, name: 'Sectorul 2, 2024' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('județul Municipiul')
  })

  it('answers a contest the API does not have as missing, not as a failure', async () => {
    fetchElectionContest.mockResolvedValue(null)
    renderContest()
    expect(await screen.findByRole('heading', { name: 'Scrutinul nu a fost găsit' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })

  it('keeps the contest when its figures fail, with their own retry', async () => {
    fetchElectionResult.mockRejectedValueOnce(new Error('upstream down')).mockResolvedValueOnce(RESULT)
    renderContest({ initialContest: CONTEST, initialEvent: ONE_DAY })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Cifrele scrutinului nu s-au încărcat.')
    expect(screen.getByRole('heading', { level: 1, name: 'Victoria (Iași), 2024' })).toBeInTheDocument()
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    await vi.waitFor(() => expect(ranking()).toHaveLength(3))
  })

  it('shows the day’s key when the event cannot be read', async () => {
    fetchElectionEvent.mockRejectedValue(new Error('upstream down'))
    renderContest({ initialContest: CONTEST, initialResult: RESULT })
    await vi.waitFor(() => expect(factOf('Ziua de vot')).toHaveTextContent('ro:local:2024:2024-06-09'))
    expect(screen.getByRole('link', { name: 'Alegerea ro:local:2024' })).toBeInTheDocument()
    // What the event would have led to is unknown, not absent: said once, with a retry.
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele alegerii nu s-au încărcat.')
    fetchElectionEvent.mockResolvedValue(ONE_DAY)
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('says why the gap between the first two is missing when the place has votes but no race', async () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ race: null }), initialEvent: EVENT })
    expect(screen.queryByText(/a primit cele mai multe voturi|puncte între primii doi/u)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText(/Diferența dintre primii doi nu e calculată/u)).toBeInTheDocument()
  })

  it('takes the gap from the same read as the votes, never from the contest’s older record', () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ tallies: RESULT.tallies, race: { tied: false, marginVotes: '12', marginPoints: '0.66', issues: [] } }), initialEvent: EVENT })
    expect(screen.getByText('PNL a primit cele mai multe voturi: 61.62%, cu 12 peste PSD.')).toBeInTheDocument()
    expect(factOf('puncte între primii doi')?.parentElement).toHaveTextContent('0.66')
  })

  it('explains an election-day list total and keeps the published counts visible', async () => {
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({
      participation: null,
      turnout: [turnout('registered', '63246', {issues: ['PROTOCOL_LIST_TOTAL']}), turnout('voted', '21770')],
    }) })
    expect(ballots()).toHaveTextContent('Înscriși pe liste63,246')
    expect(ballots()).toHaveTextContent('Au votat21,770')
    expect(ballots()).not.toHaveTextContent('%')
    expect(await missingRate()).toHaveTextContent('Formularul însumează mai multe liste, inclusiv rubrica pentru listele suplimentare.')
  })

  it('shows the reported counts and the scope warning for an all-zero ordinary station return', async () => {
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({
      race: null, participation: null,
      tallies: [votes('PARTIDUL A','0',null),votes('PARTIDUL B','0',null)],
      turnout: [turnout('registered','0',{issues:['ZERO_ORDINARY_STATION_RETURN']}),turnout('voted','0'),turnout('valid','0')],
    }) })
    expect(ballots()).toHaveTextContent('Înscriși pe liste0')
    expect(screen.getByText('În această zonă, o secție obișnuită figurează în arhivă cu zero alegători înscriși, zero voturi și zero buletine primite.')).toBeInTheDocument()
    expect(screen.queryByText(/Egalitate la voturi/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText(/Unele procente lipsesc/u)).toBeInTheDocument()
    expect(screen.queryByText(/Diferența dintre primii doi nu e calculată/)).not.toBeInTheDocument()
    expect(ballots()).not.toHaveTextContent('%')
  })

  it('explains attendance from supplementary lists without hiding the original counts', async () => {
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({
      participation: null,
      turnout: [turnout('registered', '1374'), turnout('voted', '1440', {issues: ['TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS']})],
    }) })
    expect(ballots()).toHaveTextContent('Înscriși pe liste1,374')
    expect(ballots()).toHaveTextContent('Au votat1,440')
    expect(await missingRate()).toHaveTextContent('Participanții includ și alegători care au votat pe alte liste decât lista permanentă a zonei.')
  })

  it('names the measures on each side when the national figures disagree on the diaspora', async () => {
    const mixed = result({
      participation: null,
      tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '1124', '61.62', { includesDiaspora: true })],
      turnout: [turnout('registered', '3624', { includesDiaspora: false }), turnout('voted', '1912', { includesDiaspora: true })],
    })
    renderContest({ initialContest: CONTEST, initialResult: mixed, initialEvent: EVENT })
    expect(ballots()).toHaveTextContent('Au votat1,912')
    expect(await missingRate()).toHaveTextContent('Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    const notes = (await screen.findByText('De știut')).parentElement
    expect(notes).toHaveTextContent('Secțiile din străinătate contribuie la voturile competitorilor, votanții. Pentru înscrișii pe liste se folosesc evidențele din țară.')
    expect(notes).not.toHaveTextContent('Cifrele naționale includ diaspora.')
    expect(notes).not.toHaveTextContent('Cifrele naționale nu includ diaspora.')
  })

  it('says when a refresh of a place without figures fails, keeping that answer with a retry', async () => {
    const view = renderContest({ initialContest: CONTEST, initialResult: null, initialEvent: EVENT })
    fetchElectionResult.mockRejectedValueOnce(new Error('upstream down'))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'result'] }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele nu s-au putut actualiza. Se afișează ultimul răspuns primit.')
    expect(screen.getByText('Locul scrutinului nu are cifre în date.')).toBeInTheDocument()

    fetchElectionResult.mockResolvedValueOnce(RESULT)
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    await vi.waitFor(() => expect(ranking()).toHaveLength(3))
  })

  it('says when the contest’s refresh fails, keeping its last facts', async () => {
    const view = renderContest({ initialContest: CONTEST, initialResult: RESULT, initialEvent: EVENT })
    fetchElectionContest.mockRejectedValueOnce(new Error('upstream down'))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contest'] }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele nu s-au putut actualiza. Se afișează ultimul răspuns primit.')
    expect(factOf('Funcție')).toHaveTextContent('Primar')
  })
})

const PRESIDENT = contest({ contestKey: 'ro:presidential:2025:2025-05-18:president:national', occurrenceKey: 'ro:presidential:2025:2025-05-18', office: 'president', jurisdiction: NATION })
const COUNTY_PLACE = { placeKey: 'county:CJ', placeType: 'county', sirutaCode: null, countyCode: 'CJ', name: 'CLUJ', countyName: 'CLUJ' } as const
const heading = () => screen.getByRole('heading', { level: 1 }).textContent

describe('a contest in another place', () => {
  it('keeps the county list, and the focus in it, when a county is chosen', async () => {
    fetchElectionScopePlaces.mockResolvedValue({ items: [{ place: COUNTY_PLACE }], page: 1, pageSize: 100, total: 1, hasMore: false })
    fetchElectionResult.mockReturnValue(new Promise(() => undefined))
    const view = renderContest({ initialContest: PRESIDENT, initialEvent: ONE_DAY, initialResult: RESULT })
    const list = await screen.findByRole('combobox', { name: 'Județ' })
    await vi.waitFor(() => expect(list).toBeEnabled())
    list.focus()
    view.rerender(<ElectionContestPage contestKey={PRESIDENT.contestKey} initialContest={PRESIDENT} initialEvent={ONE_DAY} scopeKey="county:CJ" />)
    expect(screen.getByRole('combobox', { name: 'Județ' })).toBe(list)
    expect(list).toHaveFocus()
    expect(list).toHaveValue('county:CJ')
  })

  it('names the place in the heading, before and after its result arrives, never its key', async () => {
    let answer: (value: ElectionResult) => void = () => undefined
    fetchElectionResult.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    renderContest({ initialContest: PRESIDENT, initialEvent: ONE_DAY, scopeKey: 'county:CJ' })
    expect(heading()).toMatch(/^Județul Cluj, /u)
    await act(async () => answer({ ...RESULT, place: COUNTY_PLACE }))
    expect(heading()).toMatch(/^Județul Cluj, /u)
  })

  it('reads and shows the chosen county’s own votes, and the country’s again after it', async () => {
    const votesFor = (first: string, second: string) => [votes(independent('ANA EXEMPLU'), first, null), votes(independent('ION EXEMPLU'), second, null)]
    const country = result({ tallies: votesFor('7001', '6002') })
    const county = result({ tallies: votesFor('503', '404'), place: COUNTY_PLACE })
    fetchElectionResult.mockImplementation(async (target: { readonly jurisdiction: { readonly placeKey: string } }) => (target.jurisdiction.placeKey === 'county:CJ' ? county : country))
    const page = (scopeKey?: string) => <ElectionContestPage contestKey={PRESIDENT.contestKey} initialContest={PRESIDENT} initialEvent={ONE_DAY} {...(scopeKey ? { scopeKey } : {})} />
    const view = renderContest({ initialContest: PRESIDENT, initialEvent: ONE_DAY, initialResult: country })
    expect(ranking()[0]).toHaveTextContent(/7[.,]001/u)
    view.rerender(page('county:CJ'))
    await vi.waitFor(() => expect(ranking()[0]).toHaveTextContent(/503/u))
    expect(ranking().map((row) => row.textContent)).toEqual([expect.stringMatching(/503/u), expect.stringMatching(/404/u)])
    expect(document.body).not.toHaveTextContent(/7[.,]001|6[.,]002/u)
    view.rerender(page())
    await vi.waitFor(() => expect(ranking()[0]).toHaveTextContent(/7[.,]001/u))
  })

  it('holds a locality’s name while it is read, and goes back to the contest’s own where the place has no result', async () => {
    let answer: (value: null) => void = () => undefined
    fetchElectionResult.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    renderContest({ initialContest: PRESIDENT, initialEvent: ONE_DAY, scopeKey: 'uat:54975' })
    expect(heading()).toMatch(/^Se încarcă, /u)
    await act(async () => answer(null))
    expect(await screen.findByText('Zona selectată nu are rezultate pentru acest scrutin.')).toBeInTheDocument()
    expect(document.body.querySelector('h1')).not.toHaveTextContent(/uat:|Se încarcă/u)
    expect(screen.getByRole('link', { name: 'Rezultatul întregului scrutin' })).toBeInTheDocument()
  })

  it('leads to the chosen locality’s own page, and draws nothing of the contest’s own surroundings', () => {
    renderContest({ initialContest: PRESIDENT, initialEvent: ONE_DAY, scopeKey: 'uat:100004', initialResult: { ...RESULT, place: CONTEST.jurisdiction } })
    expect(screen.getByRole('link', { name: 'Toate alegerile din Victoria (Iași)' })).toHaveAttribute('href', '/alegeri/loc/100004')
    expect(screen.queryByRole('region', { name: 'Aici, la celelalte alegeri' })).not.toBeInTheDocument()
  })

  it('never gives a referendum’s national validity as the place’s own answer', () => {
    const occurrenceKey = 'ro:referendum:2018:2018-10-06'
    const vote = { ...EVENT.occurrences[0]!, occurrenceKey, eventKey: 'ro:referendum:2018', ballotDate: '2018-10-06', referendumValidity: 'quorum_not_met' as const, offices: [{ office: 'referendum:q1', contests: 1 }] }
    const ballot = contest({ contestKey: `${occurrenceKey}:referendum:q1:national`, occurrenceKey, eventKey: 'ro:referendum:2018', office: 'referendum:q1', ballotQuestion: 'Întrebare', race: null, jurisdiction: NATION })
    renderContest({ initialContest: ballot, initialEvent: event({ eventKey: 'ro:referendum:2018', family: 'referendum', year: 2018, occurrences: [vote] }), scopeKey: 'county:CJ', initialResult: result({ race: null, place: COUNTY_PLACE }) })
    expect(screen.getByText(/^În toată țara:/u)).toHaveTextContent('Cvorumul de participare nu a fost atins')
  })

  it('says a city’s referendum of the city, in a sector too', () => {
    const occurrenceKey = 'ro:referendum:2024:2024-11-24'
    const vote = { ...EVENT.occurrences[0]!, occurrenceKey, eventKey: 'ro:referendum:2024', ballotDate: '2024-11-24', referendumValidity: 'valid_binding' as const, offices: [{ office: 'referendum:q1', contests: 1 }] }
    const city = { placeKey: 'uat:179132', placeType: 'uat', sirutaCode: '179132', countyCode: 'B', name: 'MUNICIPIUL BUCUREȘTI', countyName: 'MUNICIPIUL BUCUREȘTI' } as const
    const ballot = contest({ contestKey: `${occurrenceKey}:referendum:q1:uat:179132`, occurrenceKey, eventKey: 'ro:referendum:2024', office: 'referendum:q1', ballotQuestion: 'Întrebare', race: null, jurisdiction: city })
    renderContest({ initialContest: ballot, initialEvent: event({ eventKey: 'ro:referendum:2024', family: 'referendum', year: 2024, occurrences: [vote] }), scopeKey: 'uat:179169', initialResult: result({ race: null, place: { ...city, placeKey: 'uat:179169', sirutaCode: '179169', name: 'SECTORUL 3' } }) })
    expect(screen.getByText(/^Municipiul București: Validat/u)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('În toată țara')
  })
})
