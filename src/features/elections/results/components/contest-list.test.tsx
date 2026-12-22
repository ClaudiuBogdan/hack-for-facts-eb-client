import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import type { ElectionContestPage, ElectionContestsSearch } from '@/schemas/elections-catalog'
import { contest, event, independent, pageOf } from '../../test/catalog-fixtures'

const { fetchElectionContests, location } = vi.hoisted(() => ({ fetchElectionContests: vi.fn(), location: { hash: '' } }))

vi.mock('@tanstack/react-router', async () => {
  const { MockElectionsLink } = await import('@/features/elections/test/elections-router-mock')
  return { Link: MockElectionsLink, useLocation: () => location }
})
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
vi.mock('../../api/elections-catalog-api', () => ({
  fetchElectionEvents: vi.fn(),
  fetchElectionEvent: vi.fn(),
  fetchElectionContests,
  fetchElectionContest: vi.fn(),
  fetchElectionResult: vi.fn(),
}))

const { ContestList } = await import('./contest-list')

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
const listOf = () => document.querySelector('details')!

function draw(search: ElectionContestsSearch = {}, initialContests?: { readonly occurrenceKey: string; readonly page: ElectionContestPage }) {
  return render(<ContestList event={EVENT} search={search} onSearchChange={onSearchChange} {...(initialContests ? { initialContests } : {})} />, { queryClient: createTestQueryClient() })
}

/** The list as a reader has it once open: by the address, or by hand. */
function renderList(...asked: Parameters<typeof draw>) {
  const view = draw(...asked)
  if (!listOf().open) {
    listOf().open = true
    fireEvent(listOf(), new Event('toggle'))
  }
  return view
}

beforeEach(() => {
  auth.value = auth.signedIn
  location.hash = ''
  fetchElectionContests.mockReset()
  onSearchChange.mockReset()
  Element.prototype.scrollIntoView = vi.fn()
})

describe('the list of contests', () => {
  it('is closed and reads nothing until it is opened, whatever day the address names', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA]))
    draw({ data: '2024-06-23' })
    expect(listOf().open).toBe(false)
    // The day named, with that day's own count (2 runoffs), never the whole election's.
    expect(screen.getByText(/^2 scrutine publicate/u)).toHaveTextContent('June 23, 2024')
    expect(fetchElectionContests).not.toHaveBeenCalled()
    listOf().open = true
    fireEvent(listOf(), new Event('toggle'))
    expect(await screen.findByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
  })

  it.each<[string, ElectionContestsSearch]>([
    ['an office', { functie: 'mayor' }],
    ['a kind of place', { arie: 'uat' }],
    ['a county', { judet: 'CJ' }],
    ['a later page', { pagina: 2 }],
    ['a day the election has not', { data: '2024-01-01' }],
  ])('is open where the address asks for %s', (_what, search) => {
    fetchElectionContests.mockResolvedValue(pageOf([]))
    draw(search)
    expect(listOf().open).toBe(true)
  })

  it('is left out where the election has no contest, unless the address asks for it', () => {
    const none = event({ occurrences: [{ ...EVENT.occurrences[0]!, offices: [{ office: 'chamber', contests: 0 }] }] })
    fetchElectionContests.mockResolvedValue(pageOf([]))
    const list = (search: ElectionContestsSearch) => render(<ContestList event={none} search={search} onSearchChange={onSearchChange} />, { queryClient: createTestQueryClient() })
    const { unmount } = list({})
    expect(document.querySelector('details')).toBeNull()
    unmount()
    list({ functie: 'chamber' })
    expect(listOf().open).toBe(true)
  })

  it('counts the whole election where no day is named', () => {
    draw()
    expect(screen.getByText(/^6[.,]374 (?:de )?scrutine publicate$/u)).toBeInTheDocument()
  })

  it('says a first read that failed, with its own retry', async () => {
    fetchElectionContests.mockRejectedValueOnce(new Error('upstream down')).mockResolvedValueOnce(pageOf([VICTORIA]))
    renderList()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Lista scrutinelor nu s-a încărcat.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
  })

  it('keeps the page’s result and county when another day is chosen', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderList({ total: 'mayor', zona: 'CJ', functie: 'mayor' })
    const [, second] = within(await screen.findByRole('navigation', { name: 'Zilele de vot' })).getAllByRole('link')
    expect(JSON.parse(second!.dataset.search ?? '{}')).toEqual({ data: '2024-06-23', total: 'mayor', zona: 'CJ' })
  })

  it('opens on its own address, #scrutine', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA]))
    location.hash = 'scrutine'
    draw()
    await waitFor(() => expect(listOf().open).toBe(true))
  })

  it('offers each ballot day, and reads the first day’s contests when the address names none', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA]))
    renderList()

    const days = within(await screen.findByRole('navigation', { name: 'Zilele de vot' })).getAllByRole('link')
    expect(days.map((link) => link.textContent)).toEqual(['June 9, 2024vot general', 'June 23, 2024balotaj'])
    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(fetchElectionContests).toHaveBeenCalledWith(FIRST_DAY, {}, expect.any(AbortSignal))
  })

  it('reads the day the address names by its date', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderList({ data: '2024-06-23' })
    await screen.findByText('Ziua de vot nu are scrutine în date.')
    expect(fetchElectionContests).toHaveBeenCalledWith('ro:local:2024:2024-06-23', { data: '2024-06-23' }, expect.any(AbortSignal))
  })

  it('says a date the event has no day on, reading no contests', async () => {
    renderList({ data: '2024-01-01' })
    expect(await screen.findByText('Alegerea nu are o zi de vot la data 2024-01-01.')).toBeInTheDocument()
    expect(fetchElectionContests).not.toHaveBeenCalled()
  })

  it('lists the contests in the API’s order with their office, county and first by votes, never a winner', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([CLUJ, VICTORIA], { total: 6416, hasMore: true }))
    renderList()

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
    const race = VICTORIA.race
    if (!race) throw new Error('fixture has a race')
    const partial = contest({ contestKey: 'k:partial', race: { ...race, geographicCompleteness: 'partial', finality: 'provisional', issues: ['MISSING_SCOPE:uat:1'] } })
    fetchElectionContests.mockResolvedValue(pageOf([partial, CLUJ, VICTORIA]))
    renderList()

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
    const race = VICTORIA.race
    if (!race) throw new Error('fixture has a race')
    fetchElectionContests.mockResolvedValue(pageOf([contest({ race: { ...race, leader: { ...race.leader, competitor: { ...independent(), label: 'ION EXEMPLU' } } } })]))
    renderList()
    const list = await screen.findByRole('list', { name: 'Scrutinele zilei de vot' })
    expect(list).toHaveTextContent('Primul la voturi: Ion Exemplu · independent, 61.62%')
  })

  it('offers the day’s own offices with their counts, and applies office, place type and county from the first page, on the same day', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA], { total: 40 }))
    renderList({ data: '2024-06-09', pagina: 2, total: 'mayor', zona: 'AB' })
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
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderList({ data: '2024-06-23', judet: 'CJ' })
    expect(await screen.findByText('Niciun scrutin al zilei nu corespunde filtrelor.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(onSearchChange).toHaveBeenLastCalledWith({ data: '2024-06-23' })
  })

  it('stands on the server’s first contests without reading them again', () => {
    renderList({}, { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA]) })
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(fetchElectionContests).not.toHaveBeenCalled()
  })

  it('never seeds a day with another day’s contests', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([]))
    renderList({ data: '2024-06-23' }, { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA]) })
    await screen.findByText('Ziua de vot nu are scrutine în date.')
    expect(screen.queryByRole('link', { name: 'VICTORIA' })).not.toBeInTheDocument()
  })

  it('says when the contests’ refresh fails, keeping the last page', async () => {
    const view = renderList({}, { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA]) })
    fetchElectionContests.mockRejectedValueOnce(new Error('upstream down'))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contests'] }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Datele nu s-au putut actualiza. Se afișează ultimul răspuns primit.')
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
  })
})

describe('the list past its first page', () => {
  const pagesRead = () => fetchElectionContests.mock.calls.map(([, search]) => (search as ElectionContestsSearch).pagina ?? 1)

  it('shows an anonymous visitor the first page whatever the address asks, with the sign-in control in the pager’s place', async () => {
    auth.value = auth.anonymous
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA], { total: 45, hasMore: true }))
    renderList({ pagina: 3 })

    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(pagesRead()).toEqual([1])
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()
  })

  it('stands on the server’s first page while the visitor is not known, holding the pager on it', () => {
    auth.value = auth.pending
    renderList({ pagina: 3 }, { occurrenceKey: FIRST_DAY, page: pageOf([VICTORIA], { total: 45, hasMore: true }) })

    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(fetchElectionContests).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('reads the page the address asks for once the visitor is signed in', async () => {
    fetchElectionContests.mockResolvedValue(pageOf([VICTORIA], { total: 45, page: 3 }))
    renderList({ pagina: 3 })

    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(pagesRead()).toEqual([3])
    expect(screen.getByRole('navigation', { name: 'Paginare' })).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('offers to sign in again, not a retry, when the API refuses the page', async () => {
    fetchElectionContests.mockRejectedValue(Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }))
    renderList({ pagina: 3 })

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).not.toBeInTheDocument()
  })

  it('keeps a page whose refresh the API refuses, offering to sign in again instead of a retry', async () => {
    fetchElectionContests.mockResolvedValueOnce(pageOf([VICTORIA], { total: 45, page: 3 }))
    const view = renderList({ pagina: 3 })
    await screen.findByRole('link', { name: 'VICTORIA' })

    fetchElectionContests.mockRejectedValueOnce(Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contests'] }))

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('offers to sign in again on a refused refresh of a list with no pager (one page)', async () => {
    fetchElectionContests.mockResolvedValueOnce(pageOf([VICTORIA], { total: 1, page: 1 }))
    const view = renderList({})
    await screen.findByRole('link', { name: 'VICTORIA' })
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()

    fetchElectionContests.mockRejectedValueOnce(Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }))
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['elections-catalog', 'contests'] }))

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'VICTORIA' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
