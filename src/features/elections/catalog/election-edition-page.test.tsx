import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import type { ElectionContestPage, ElectionContestsSearch, ElectionEvent } from '@/schemas/elections-catalog'
import { contest, event, independent, pageOf, result, turnout } from '../test/catalog-fixtures'

const { fetchElectionEvent, fetchElectionContests, fetchElectionResult, fetchElectionScopePlaces } = vi.hoisted(() => ({ fetchElectionEvent: vi.fn(), fetchElectionContests: vi.fn(), fetchElectionResult: vi.fn(), fetchElectionScopePlaces: vi.fn() }))

vi.mock('@tanstack/react-router', async () => {
  const { MockElectionsLink } = await import('@/features/elections/test/elections-router-mock')
  return { Link: MockElectionsLink }
})
vi.mock('@/hooks/use-warm-route-code', () => ({ useWarmRouteCode: () => undefined }))
// The paging gate reads the visitor (owner, 1 December 2026: an anonymous visitor reads the first page only). The sign-in
// control's own button reads the auth context, which no test mounts: it renders its child as it is.
const auth = vi.hoisted(() => {
  const signedIn = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user_1' }, signOut: async () => {} }
  return {
    signedIn,
    anonymous: { ...signedIn, isSignedIn: false, user: null },
    pending: { ...signedIn, isLoaded: false, isSignedIn: false, user: null },
    value: signedIn as Record<string, unknown>,
  }
})
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))
vi.mock('../api/elections-catalog-api', () => ({
  fetchElectionEvents: vi.fn(),
  fetchElectionEvent,
  fetchElectionContests,
  fetchElectionContest: vi.fn(),
  fetchElectionResult,
  fetchElectionScopePlaces,
}))

const { ElectionEditionPage } = await import('./election-edition-page')

const EVENT = event()
const FIRST_DAY = 'ro:local:2024:2024-06-09'
const VICTORIA = contest()
const CLUJ = contest({
  contestKey: 'ro:local:2024:2024-06-09:county_council:county:CJ',
  office: 'county_council',
  jurisdiction: { placeKey: 'county:CJ', placeType: 'county', sirutaCode: null, countyCode: 'CJ', name: 'CLUJ', countyName: 'CLUJ' },
  race: null,
})

const onSearchChange = vi.fn()

function renderEvent(
  search: ElectionContestsSearch = {},
  seed: { readonly initialEvent?: ElectionEvent; readonly initialContests?: { readonly occurrenceKey: string; readonly page: ElectionContestPage } } = {},
) {
  return render(<ElectionEditionPage electionKey="ro:local:2024" search={search} onSearchChange={onSearchChange} {...seed} />, {
    queryClient: createTestQueryClient(),
  })
}

const factOf = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling

beforeEach(() => {
  auth.value = auth.signedIn
  fetchElectionEvent.mockReset()
  fetchElectionContests.mockReset()
  fetchElectionResult.mockReset()
  fetchElectionScopePlaces.mockReset().mockResolvedValue({items: [],hasMore:false})
  onSearchChange.mockReset()
  Element.prototype.scrollIntoView = vi.fn()
})

describe('an election’s page', () => {
  it('lists only returned counties and preserves the selected office in a shared county address', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([]))
    fetchElectionResult.mockResolvedValue(null)
    fetchElectionScopePlaces.mockResolvedValue({page:1,hasMore:false,items:[
      {place:{placeKey:'county:CT',placeType:'county',name:'Constanța',countyName:'Constanța'}},
    ]})
    renderEvent({ total:'local_council' })
    await within(await screen.findByLabelText('Aria totalurilor')).findByRole('option', {name:'Constanța'})
    expect(fetchElectionScopePlaces).toHaveBeenCalledWith(expect.objectContaining({
      contestKey:null, office:'local_council', occurrenceKey:FIRST_DAY,
    }), 'county',1,'',expect.any(AbortSignal),100)
    fireEvent.change(screen.getByLabelText('Aria totalurilor'), { target: {value:'CT'} })
    expect(onSearchChange).toHaveBeenCalledWith({total:'local_council', zona:'CT'})
  })

  it('reads a whole-office result without a contest key and keeps it separate from the contest list', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA]))
    fetchElectionResult.mockResolvedValue(result({race: null, participation: null, turnout: [
      turnout('registered','12345',{issues:['PROTOCOL_LIST_TOTAL']}), turnout('voted','4567'),
    ]}))
    renderEvent({total:'mayor'})
    const band = await screen.findByRole('region', {name:'Rezultate pe funcție și zonă'})
    await within(band).findByText('12,345')
    expect(within(band).getByText('Au votat').nextElementSibling).toHaveTextContent('4,567')
    expect(within(band).getByText('Prezență').nextElementSibling).toHaveTextContent('Formularul însumează')
    expect(fetchElectionResult).toHaveBeenCalledWith({occurrenceKey:FIRST_DAY,office:'mayor',activatedAt:EVENT.publication.activatedAt,contestKey:null,jurisdiction:{placeKey:'national'}}, expect.any(AbortSignal))
  })

  it('names the event by family and year and states its facts', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderEvent()

    expect(await screen.findByRole('heading', { level: 1, name: 'Alegeri locale 2024' })).toBeInTheDocument()
    expect(factOf('Tip')).toHaveTextContent('Alegeri locale')
    expect(factOf('An')).toHaveTextContent(/^2024$/u)
    expect(factOf('Cifre publicate pe platformă')?.querySelector('time')).toHaveAttribute('dateTime', '2026-10-20T17:27:21.366Z')
    expect(factOf('Cifre publicate pe platformă')).toHaveTextContent('October 20, 2026')
    expect(factOf('Cheia alegerii')).toHaveTextContent('ro:local:2024')
  })

  it('offers each ballot day, and reads the first day’s contests when the address names none', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA]))
    renderEvent()

    const days = within(await screen.findByRole('navigation', { name: 'Zilele de vot' })).getAllByRole('link')
    expect(days.map((link) => link.textContent)).toEqual(['June 9, 2024vot general', 'June 23, 2024balotaj'])
    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(fetchElectionContests).toHaveBeenCalledWith(FIRST_DAY, {}, expect.any(AbortSignal))
  })

  it('reads the day the address names by its date', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderEvent({ data: '2024-06-23' })
    await screen.findByText('Ziua de vot nu are scrutine în date.')
    expect(fetchElectionContests).toHaveBeenCalledWith('ro:local:2024:2024-06-23', { data: '2024-06-23' }, expect.any(AbortSignal))
  })

  it('says a date the event has no day on, reading no contests', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    renderEvent({ data: '2024-01-01' })
    expect(await screen.findByText('Alegerea nu are o zi de vot la data 2024-01-01.')).toBeInTheDocument()
    expect(fetchElectionContests).not.toHaveBeenCalled()
  })

  it('answers an event the API does not have as missing, not as a failure', async () => {
    fetchElectionEvent.mockResolvedValue(null)
    renderEvent()
    expect(await screen.findByRole('heading', { name: 'Alegerea nu a fost găsită' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchElectionContests).not.toHaveBeenCalled()
  })

  it('shows a failed event read with its retry', async () => {
    fetchElectionEvent.mockRejectedValueOnce(new Error('upstream down')).mockResolvedValueOnce(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderEvent()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele alegerii nu s-au încărcat.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Alegeri locale 2024' })).toBeInTheDocument()
  })

  it('keeps the event when its contests fail, with the list’s own retry', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockRejectedValueOnce(new Error('upstream down')).mockResolvedValueOnce(pageOf([VICTORIA]))
    renderEvent()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Lista scrutinelor nu s-a încărcat.')
    expect(factOf('Tip')).toHaveTextContent('Alegeri locale')

    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
  })

  it('lists the contests in the API’s order with their office, county and first by votes, never a winner', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([CLUJ, VICTORIA], { total: 6416, hasMore: true }))
    renderEvent()

    const list = await screen.findByRole('list', { name: 'Scrutinele zilei de vot' })
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['CLUJ', 'VICTORIA'])
    expect(links[1]).toHaveAttribute('href', '/alegeri/contest/ro:local:2024:2024-06-09:mayor:uat:100004')
    expect(screen.getByText('6.416 scrutine publicate')).toBeInTheDocument()
    const [cluj, victoria] = within(list).getAllByRole('listitem')
    expect(cluj).toHaveTextContent('Consiliu județean')
    // No race is no computed ranking, never „no votes": the API withholds it where the votes are not comparable.
    expect(cluj).toHaveTextContent('Primul la voturi: necalculat')
    expect(cluj).not.toHaveTextContent('Fără voturi')
    expect(victoria).toHaveTextContent('Primar · IAȘI')
    expect(victoria).toHaveTextContent('Primul la voturi: PARTIDUL NAȚIONAL LIBERAL, 61.62%')
    expect(list).not.toHaveTextContent(/câștig|ales/iu)
  })

  it('marks a partial, provisional or flagged race on its row, and says the rest once behind the list’s marker', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    const race = VICTORIA.race
    if (!race) throw new Error('fixture has a race')
    const partial = contest({ contestKey: 'k:partial', race: { ...race, geographicCompleteness: 'partial', finality: 'provisional', issues: ['MISSING_SCOPE:uat:1'] } })
    fetchElectionContests.mockResolvedValue(pageOf([partial, CLUJ, VICTORIA]))
    renderEvent()

    const list = await screen.findByRole('list', { name: 'Scrutinele zilei de vot' })
    const [partialRow, , plainRow] = within(list).getAllByRole('listitem')
    expect(partialRow).toHaveTextContent('incomplet, provizoriu, cu semnalări')
    expect(plainRow).not.toHaveTextContent(/incomplet|provizoriu|semnalări/u)

    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    const notes = (await screen.findByText('De știut')).parentElement
    expect(notes).toHaveTextContent('Unele clasamente nu au un total publicat separat cu care să fie comparate.')
    expect(notes).toHaveTextContent('„Necalculat"')
    expect(notes).toHaveTextContent('e marcat pe rândul lui')
  })

  it('names an independent leader by the ballot name the API serves, and says they are independent', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    const race = VICTORIA.race
    if (!race) throw new Error('fixture has a race')
    fetchElectionContests.mockResolvedValue(pageOf([contest({ race: { ...race, leader: { ...race.leader, competitor: { ...independent(), label: 'ION EXEMPLU' } } } })]))
    renderEvent()
    const list = await screen.findByRole('list', { name: 'Scrutinele zilei de vot' })
    expect(list).toHaveTextContent('Primul la voturi: Ion Exemplu · independent, 61.62%')
  })

  it('offers the day’s own offices with their counts, and applies office, place type and county from the first page, on the same day', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA], { total: 40 }))
    renderEvent({ data: '2024-06-09', pagina: 2, total: 'mayor', zona: 'AB' })
    await screen.findByRole('link', { name: 'VICTORIA' })

    const office = screen.getByLabelText<HTMLSelectElement>('Funcție')
    expect([...office.options].map((option) => option.textContent)).toEqual(['Oricare', 'Primar (3,186)', 'Consiliu local (3,186)'])
    fireEvent.change(office, { target: { value: 'mayor' } })
    fireEvent.change(screen.getByLabelText('Tip de loc'), { target: { value: 'uat' } })
    fireEvent.change(screen.getByLabelText('Județ'), { target: { value: 'CJ' } })
    fireEvent.submit(screen.getByRole('search', { name: 'Filtrează scrutinele' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ data: '2024-06-09', total: 'mayor', zona: 'AB', functie: 'mayor', arie: 'uat', judet: 'CJ' })
  })

  it('says a filter that matches nothing is a genuine empty list, and clears filters on the same day', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderEvent({ data: '2024-06-23', judet: 'CJ' })
    expect(await screen.findByText('Niciun scrutin al zilei nu corespunde filtrelor.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ data: '2024-06-23' })
  })

  it('stands on the server’s event and first contests without reading them again', () => {
    renderEvent({}, { initialEvent: EVENT, initialContests: { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA]) } })
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(fetchElectionEvent).not.toHaveBeenCalled()
    expect(fetchElectionContests).not.toHaveBeenCalled()
  })

  it('never seeds a day with another day’s contests', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderEvent({ data: '2024-06-23' }, { initialEvent: EVENT, initialContests: { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA]) } })
    await screen.findByText('Ziua de vot nu are scrutine în date.')
    expect(screen.queryByRole('link', { name: 'VICTORIA' })).not.toBeInTheDocument()
  })

  it('says when the contests’ refresh fails, keeping the last page and the event', async () => {
    const view = renderEvent({}, { initialEvent: EVENT, initialContests: { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA]) } })
    fetchElectionContests.mockRejectedValueOnce(new Error('upstream down'))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contests'] }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele nu s-au putut actualiza. Se afișează ultimul răspuns primit.')
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(fetchElectionEvent).not.toHaveBeenCalled()
  })
})

describe('an election’s contests past the first page', () => {
  const pagesRead = () => fetchElectionContests.mock.calls.map(([, search]) => (search as ElectionContestsSearch).pagina ?? 1)

  it('shows an anonymous visitor the first page whatever the address asks, with the sign-in control in the pager’s place', async () => {
    auth.value = auth.anonymous
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA], { total: 45, hasMore: true }))
    renderEvent({ pagina: 3 })

    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(pagesRead()).toEqual([1])
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()
  })

  it('stands on the server’s first page while the visitor is not known, holding the pager on it', () => {
    auth.value = auth.pending
    renderEvent({ pagina: 3 }, { initialEvent: EVENT, initialContests: { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA], { total: 45, hasMore: true }) } })

    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(fetchElectionContests).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('reads the page the address asks for once the visitor is signed in', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA], { total: 45, page: 3 }))
    renderEvent({ pagina: 3 })

    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(pagesRead()).toEqual([3])
    expect(screen.getByRole('navigation', { name: 'Paginare' })).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('offers to sign in again, not a retry, when the API refuses the page', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockRejectedValue(Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }))
    renderEvent({ pagina: 3 })

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).not.toBeInTheDocument()
  })

  it('keeps a page whose refresh the API refuses, offering to sign in again instead of a retry', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValueOnce(pageOf([VICTORIA], { total: 45, page: 3 }))
    const view = renderEvent({ pagina: 3 })
    await screen.findByRole('link', { name: 'VICTORIA' })

    fetchElectionContests.mockRejectedValueOnce(Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contests'] }))

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('offers to sign in again on a refused refresh of a list with no pager (one page)', async () => {
    fetchElectionEvent.mockResolvedValue(EVENT)
    fetchElectionContests.mockResolvedValueOnce(pageOf([VICTORIA], { total: 1, page: 1 }))
    const view = renderEvent({})
    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()

    fetchElectionContests.mockRejectedValueOnce(Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contests'] }))

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
