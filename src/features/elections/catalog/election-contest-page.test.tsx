import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import type { ElectionContest, ElectionEvent, ElectionResult } from '@/schemas/elections-catalog'
import { contest, event, independent, result, turnout, votes } from '../test/catalog-fixtures'

const { fetchElectionContest, fetchElectionResult, fetchElectionEvent } = vi.hoisted(() => ({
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
  return { Link: MockElectionsLink }
})
vi.mock('../api/elections-catalog-api', () => ({
  fetchElectionEvents: vi.fn(),
  fetchElectionEvent,
  fetchElectionContests: vi.fn(),
  fetchElectionContest,
  fetchElectionResult,
}))

const { ElectionContestPage } = await import('./election-contest-page')

const CONTEST = contest()
const KEY = CONTEST.contestKey
const EVENT = event()
const RESULT = result()

function renderContest(seed: { readonly initialContest?: ElectionContest; readonly initialResult?: ElectionResult | null; readonly initialEvent?: ElectionEvent } = {}) {
  return render(<ElectionContestPage contestKey={seed.initialContest?.contestKey ?? KEY} {...seed} />, { queryClient: createTestQueryClient() })
}

const factOf = (label: string) => screen.getAllByText(label, { selector: 'dt' })[0]?.nextElementSibling

beforeEach(() => {
  for (const mock of [fetchElectionContest, fetchElectionResult, fetchElectionEvent]) mock.mockReset()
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
    expect(screen.getByRole('heading', { level: 1, name: /^Mandate ale minorităților alocate la nivel național · 11 (decembrie|December) 2016$/u })).toBeInTheDocument()
  })

  it('names the place and office, and states the contest’s facts with its ballot day', async () => {
    fetchElectionContest.mockResolvedValue(CONTEST)
    fetchElectionResult.mockResolvedValue(RESULT)
    fetchElectionEvent.mockResolvedValue(EVENT)
    renderContest()

    expect(await screen.findByRole('heading', { level: 1, name: /^VICTORIA \(IAȘI\) · 9 (iunie|June) 2024$/u })).toBeInTheDocument()
    expect(factOf('Funcție')).toHaveTextContent('Primar')
    expect(factOf('Tip de loc')).toHaveTextContent('Localitate')
    expect(factOf('Județ')).toHaveTextContent('IAȘI')
    expect(factOf('Cod SIRUTA')).toHaveTextContent('100004')
    expect(await screen.findByText('June 9, 2024')).toBeInTheDocument()
    expect(factOf('Ziua de vot')).toHaveTextContent('June 9, 2024, vot general')
    expect(factOf('Tur')).toHaveTextContent(/^1$/u)
    expect(factOf('Stare')).toHaveTextContent('Ținut')
    expect(factOf('Cheia scrutinului')).toHaveTextContent(KEY)
    expect(screen.getByRole('link', { name: 'Alegeri locale 2024' })).toHaveAttribute('href', '/alegeri/ro:local:2024')
    expect(fetchElectionResult).toHaveBeenCalledWith(CONTEST, expect.any(AbortSignal))
  })

  it('shows the votes in the API’s order with their shares, the gap between the first two and the turnout', async () => {
    renderContest({ initialContest: CONTEST, initialResult: RESULT, initialEvent: EVENT })

    const table = screen.getByRole('table')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual(['PARTIDUL NAȚIONAL LIBERAL1,12461.62%', 'PARTIDUL SOCIAL DEMOCRAT58432.02%'])
    expect(screen.getByText('Diferența dintre primii doi: 540 voturi, 29.61 puncte procentuale.')).toBeInTheDocument()
    expect(factOf('Înscriși pe liste')).toHaveTextContent('3,624')
    expect(factOf('Prezență')).toHaveTextContent('52.76% (1,912 / 3,624)')
    // Blank votes are not in the data: said, never 0.
    expect(factOf('Voturi albe')).toHaveTextContent('Nu e în date')
    expect(document.body).not.toHaveTextContent(/câștig|ales\b/iu)
    expect(fetchElectionContest).not.toHaveBeenCalled()
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })

  it('shows the printed name next to the short party name on single-seat votes and awards', () => {
    const named = votes('PARTIDUL SOCIAL DEMOCRAT', '1', null, { candidate: { label: 'ANA EXEMPLU' } })
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({ tallies: [named, { ...named, measure: 'mandates', allocationPhase: 'final' }] }) })
    expect(screen.getByRole('rowheader')).toHaveTextContent('Ana Exemplu · PSD')
    expect(screen.getByText('Mandate, repartizarea finală').parentElement).toHaveTextContent('Ana Exemplu · PSD')
  })

  it('names an independent by the ballot name the API serves, and says they are independent', () => {
    const withIndependent = result({ tallies: [votes({ ...independent(), label: 'ION EXEMPLU' }, '6168642', '53.60'), votes('ALIANȚA PENTRU UNIREA ROMÂNILOR', '5339053', '46.40')] })
    renderContest({ initialContest: CONTEST, initialResult: withIndependent, initialEvent: EVENT })
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('Ion Exemplu · independent')
    expect(rows[1]).toHaveTextContent('ALIANȚA PENTRU UNIREA ROMÂNILOR')
    expect(rows[1]).not.toHaveTextContent('independent')
  })

  it('puts what to know behind one marker: unchecked figures, missing mandates and the issue codes', async () => {
    const flagged = result({
      participation: null,
      tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '1124', null, { status: 'SUSPECT', issues: ['OFFICIAL_TOTAL_DIFFERS'] })],
      turnout: [turnout('voted', '1912', { issues: ['POSTAL_VOTED_ENVELOPES'] })],
    })
    renderContest({ initialContest: CONTEST, initialResult: flagged, initialEvent: EVENT })
    expect(factOf('Au votat')).toHaveTextContent('1,912')
    expect(factOf('Prezență')).toHaveTextContent('Nu se calculează din aceste cifre')

    expect(screen.getByText('defect cunoscut')).toBeInTheDocument()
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

  it.each([true, false])('explains the deferred European seat only for the flagged final award (%s)', (deferred) => {
    const award = votes('PARTIDUL SOCIAL DEMOCRAT', '9', null, { measure: 'mandates', allocationPhase: 'final', issues: deferred ? ['EUROPEAN_SEAT_EFFECTIVE_2020'] : [] })
    renderContest({ initialContest: contest({ office: 'european_parliament' }), initialResult: result({ tallies: [award] }), initialEvent: EVENT })
    expect(screen.queryByText(/Victor Negrescu/u) !== null).toBe(deferred)
    expect(screen.getByText('PARTIDUL SOCIAL DEMOCRAT').closest('li')).toHaveTextContent('9')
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
    expect(factOf('Participanți peste totalul voturilor valabile și nule')).toHaveTextContent('53')
  })

  it.each(['Este aprobată propunerea?', null])('shows referendum choices without a race or a mandate (%s)', (question) => {
    const ballot = { ...CONTEST, office: 'referendum:q1', ballotQuestion: question }
    const answers = result({ race: null, tallies: [votes({kind: 'ballot_option', label: 'Da'}, '10', '62.50'), votes({kind: 'ballot_option', label: 'Nu'}, '6', '37.50')] })
    renderContest({ initialContest: ballot, initialResult: answers, initialEvent: EVENT })
    if (question) expect(screen.getByRole('heading', { name: question })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Opțiune' })).toBeInTheDocument()
    expect(screen.getByText('Da')).toBeInTheDocument()
    expect(screen.queryByText('Mandatele nu sunt în date.')).not.toBeInTheDocument()
  })

  it('shows mandates per phase, never summed', () => {
    const withMandates = result({
      tallies: [
        ...RESULT.tallies,
        votes('PARTIDUL NAȚIONAL LIBERAL', '1', null, { measure: 'mandates', allocationPhase: 'man_1' }),
        votes('PARTIDUL NAȚIONAL LIBERAL', '2', null, { measure: 'mandates', allocationPhase: 'final' }),
      ],
    })
    renderContest({ initialContest: CONTEST, initialResult: withMandates, initialEvent: EVENT })
    expect(screen.getByRole('heading', { name: 'Mandate, prima repartizare' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mandate, repartizarea finală' })).toBeInTheDocument()
    expect(screen.queryByText('3')).not.toBeInTheDocument()
  })

  it('says an annulled contest without figures has none, and that it was annulled', async () => {
    const annulled = contest({ status: 'annulled', race: null })
    renderContest({ initialContest: annulled, initialResult: null, initialEvent: EVENT })
    expect(screen.getByText('Locul scrutinului nu are cifre în date.')).toBeInTheDocument()
    expect(factOf('Stare')).toHaveTextContent('Anulat')
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText(/Scrutinul a fost anulat/u)).toBeInTheDocument()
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
    renderContest({ initialContest: CONTEST, initialEvent: EVENT })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Cifrele scrutinului nu s-au încărcat.')
    expect(screen.getByRole('heading', { level: 1, name: /^VICTORIA \(IAȘI\) · 9 (iunie|June) 2024$/u })).toBeInTheDocument()
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

  it('shows the day’s key when the event cannot be read', async () => {
    fetchElectionEvent.mockRejectedValue(new Error('upstream down'))
    renderContest({ initialContest: CONTEST, initialResult: RESULT })
    await vi.waitFor(() => expect(factOf('Ziua de vot')).toHaveTextContent('ro:local:2024:2024-06-09'))
    expect(screen.getByRole('link', { name: 'Alegerea ro:local:2024' })).toBeInTheDocument()
  })

  it('says why the gap between the first two is missing when the place has votes but no race', async () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ race: null }), initialEvent: EVENT })
    expect(screen.queryByText(/Diferența dintre primii doi:/u)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText(/Diferența dintre primii doi nu e calculată/u)).toBeInTheDocument()
  })

  it('takes the gap from the same read as the votes, never from the contest’s older record', () => {
    renderContest({ initialContest: CONTEST, initialResult: result({ race: { tied: false, marginVotes: '12', marginPoints: '0.66', issues: [] } }), initialEvent: EVENT })
    expect(screen.getByText('Diferența dintre primii doi: 12 voturi, 0.66 puncte procentuale.')).toBeInTheDocument()
    expect(screen.queryByText(/540 voturi/u)).not.toBeInTheDocument()
  })

  it('explains an election-day list total and keeps the published counts visible', () => {
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({
      participation: null,
      turnout: [turnout('registered', '63246', {issues: ['PROTOCOL_LIST_TOTAL']}), turnout('voted', '21770')],
    }) })
    expect(factOf('Înscriși pe liste')).toHaveTextContent('63,246')
    expect(factOf('Au votat')).toHaveTextContent('21,770')
    expect(factOf('Prezență')).toHaveTextContent('Formularul însumează mai multe liste, inclusiv rubrica pentru listele suplimentare.')
  })

  it('shows the reported counts and the scope warning for an all-zero ordinary station return', async () => {
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({
      race: null, participation: null,
      tallies: [votes('PARTIDUL A','0',null),votes('PARTIDUL B','0',null)],
      turnout: [turnout('registered','0',{issues:['ZERO_ORDINARY_STATION_RETURN']}),turnout('voted','0'),turnout('valid','0')],
    }) })
    expect(factOf('Înscriși pe liste')).toHaveTextContent('0')
    expect(screen.getByText('În această zonă, o secție obișnuită figurează în arhivă cu zero alegători înscriși, zero voturi și zero buletine primite.')).toBeInTheDocument()
    expect(screen.queryByText(/Egalitate la voturi/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect(await screen.findByText(/Unele procente lipsesc/u)).toBeInTheDocument()
    expect(screen.queryByText(/Diferența dintre primii doi nu e calculată/)).not.toBeInTheDocument()
    expect(factOf('Prezență')).not.toHaveTextContent('%')
  })

  it('explains attendance from supplementary lists without hiding the original counts', () => {
    renderContest({ initialContest: CONTEST, initialEvent: EVENT, initialResult: result({
      participation: null,
      turnout: [turnout('registered', '1374'), turnout('voted', '1440', {issues: ['TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS']})],
    }) })
    expect(factOf('Înscriși pe liste')).toHaveTextContent('1,374')
    expect(factOf('Au votat')).toHaveTextContent('1,440')
    expect(factOf('Prezență')).toHaveTextContent('Participanții includ și alegători care au votat pe alte liste decât lista permanentă a zonei.')
  })

  it('names the measures on each side when the national figures disagree on the diaspora', async () => {
    const mixed = result({
      participation: null,
      tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '1124', '61.62', { includesDiaspora: true })],
      turnout: [turnout('registered', '3624', { includesDiaspora: false }), turnout('voted', '1912', { includesDiaspora: true })],
    })
    renderContest({ initialContest: CONTEST, initialResult: mixed, initialEvent: EVENT })
    expect(factOf('Au votat')).toHaveTextContent('1,912')
    expect(factOf('Prezență')).toHaveTextContent('Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.')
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
    expect(await screen.findByRole('table')).toBeInTheDocument()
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
