import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The "Ordinea de zi" list (`/parlament/agenda`, design B): the newest agenda opened on the unfiltered first page, the
 * ledger, the pages (an anonymous reader reads the first page only, owner 1 December 2026), the states, and the
 * address (`lang` kept, filters as the API reads them).
 */

const state = vi.hoisted(() => ({
  address: { lang: 'en' } as Record<string, unknown>,
  locale: 'ro' as 'ro' | 'en',
}))

const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    to,
    params,
    search,
    children,
    className,
  }: {
    to: string
    params?: Record<string, string>
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
    children: ReactNode
    className?: string
  }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const next = typeof search === 'function' ? search(state.address) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return (
      <a href={query ? `${path}?${query}` : path} className={className}>
        {children}
      </a>
    )
  },
}))

vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => state.locale }))

// The paging gate reads the visitor. The sign-in control's own button reads the auth context, which no test mounts.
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

const useParliamentAgenda = vi.fn()
const useParliamentAgendas = vi.fn()
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentAgenda: () => useParliamentAgenda(),
  useParliamentAgendas: (...args: unknown[]) => useParliamentAgendas(...args) as unknown,
}))

const fetchAgendaPoints = vi.fn()
vi.mock('../api/parliament-agenda-points-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/parliament-agenda-points-api')>()),
  fetchAgendaPoints: (...args: unknown[]) => fetchAgendaPoints(...args) as unknown,
}))

const { ParliamentAgendaDetailPage } = await import('./parliament-agenda-detail-page')
const { ParliamentAgendaPage } = await import('./parliament-agenda-page')

const agenda = (key: string, overrides: Record<string, unknown> = {}) => ({
  agendaKey: key,
  chamber: 'camera_deputatilor',
  title: 'Ordinea de zi pentru sedinţele Camerei Deputaţilor din zilele de 7 si 9 decembrie 2026',
  approvedDate: '2026-12-05',
  sourceUrl: 'https://example.org',
  itemCount: 86,
  billCount: 83,
  namedBillCount: 83,
  sittings: [
    { sittingKey: `${key}:1`, chamber: 'camera_deputatilor', date: '2026-12-07', dateSource: 'stenogram_session', stenogramSessionKey: 's1' },
    { sittingKey: `${key}:2`, chamber: 'camera_deputatilor', date: '2026-12-09', dateSource: 'stenogram_session' },
  ],
  ...overrides,
})

const settled = { isLoading: false, isError: false, error: null, refetch: vi.fn() }
const refusal = () => Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' })

const points = {
  agendaKey: 'a-1',
  itemCount: 86,
  points: [
    { agendaItemKey: 'p1', numberText: '1.', billKey: '22790', billLabel: 'Pl-x 507/2025', titleText: 'Proiectul de Lege pentru Codul fiscal', lawCategory: 'lege ordinară', procedureUrgency: false, debateReservation: true },
    { agendaItemKey: 'p2', numberText: '2.', billLabel: 'Pl-x 9/2026', titleText: 'Un proiect fără pagină aici', procedureUrgency: true, debateReservation: false },
  ],
  debateCount: 83,
  urgentCount: 37,
  reservedCount: 23,
}

function renderPage(search: Record<string, unknown>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ParliamentAgendaPage search={search} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  auth.value = auth.signedIn
  state.address = { lang: 'en' }
  state.locale = 'ro'
  navigate.mockClear()
  useParliamentAgendas.mockReset().mockImplementation((page: number) => ({
    ...settled,
    data: { agendas: [agenda(`a-${String(page)}`), agenda(`b-${String(page)}`, { title: 'Ordinea de zi pentru sedinţa comună a Camerei Deputaţilor şi Senatului' })], total: 95 },
  }))
  fetchAgendaPoints.mockReset().mockResolvedValue(points)
})

describe('the pages (?pagina=)', () => {
  it('reads the first page for an anonymous visitor whatever the address asks, with the sign-in control', () => {
    auth.value = auth.anonymous
    renderPage({ pagina: 3 })

    expect(useParliamentAgendas.mock.calls.every(([page, filter]) => page === 1 && filter === undefined)).toBe(true)
    // Page one without a filter: the newest agenda stands opened.
    expect(document.querySelector('[data-agenda-newest]')).not.toBeNull()
    expect(screen.getByRole('navigation', { name: 'Paginile listei' })).toHaveTextContent('Pagina 1 din 5')
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Pagina următoare/ })).toBeNull()
  })

  it('reads the page the address asks for once the visitor is signed in, with links that keep the language', () => {
    renderPage({ pagina: 3 })

    expect(useParliamentAgendas).toHaveBeenLastCalledWith(3, undefined)
    expect(screen.getByRole('navigation', { name: 'Paginile listei' })).toHaveTextContent('Pagina 3 din 5')
    expect(screen.getByRole('link', { name: /Pagina următoare/ })).toHaveAttribute('href', '/parlament/agenda?lang=en&pagina=4')
    expect(screen.getByRole('link', { name: /Pagina anterioară/ })).toHaveAttribute('href', '/parlament/agenda?lang=en&pagina=2')
    // A later page is the ledger alone.
    expect(document.querySelector('[data-agenda-newest]')).toBeNull()
    expect(document.querySelectorAll('[data-agenda-row]')).toHaveLength(2)
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('says a page past the last does not exist, with the way to the last page; never "none" (review B8)', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, data: { agendas: [], total: 95 } })
    renderPage({ pagina: 99 })

    expect(useParliamentAgendas).toHaveBeenLastCalledWith(99, undefined)
    expect(document.querySelector('[data-agenda-past-end]')).toHaveTextContent('Pagina 99 nu are ordini de zi. Lista are 5 pagini.')
    expect(screen.getByRole('link', { name: /Mergi la ultima pagină \(5\)/ })).toHaveAttribute('href', '/parlament/agenda?lang=en&pagina=5')
    expect(screen.queryByText(/Nicio ordine de zi/)).toBeNull()
  })

  it('past the end of a one-page list, the way back is page one, written without `pagina`', () => {
    state.address = { lang: 'en', pagina: 4, an: 2001 }
    useParliamentAgendas.mockReturnValue({ ...settled, data: { agendas: [], total: 3 } })
    renderPage({ pagina: 4, an: 2001 })

    expect(document.querySelector('[data-agenda-past-end]')).toHaveTextContent('Lista are 1 pagină.')
    expect(screen.getByRole('link', { name: /Mergi la prima pagină/ })).toHaveAttribute('href', '/parlament/agenda?lang=en&an=2001')
  })

  it('goes back to page one without writing `pagina=1`', () => {
    state.address = { lang: 'en', pagina: 2 }
    renderPage({ pagina: 2 })

    expect(screen.getByRole('link', { name: /Pagina anterioară/ })).toHaveAttribute('href', '/parlament/agenda?lang=en')
  })

  it('holds the first page, and offers no next page, until the visitor is known', () => {
    auth.value = auth.pending
    renderPage({ pagina: 3 })

    expect(useParliamentAgendas).toHaveBeenLastCalledWith(1, undefined)
    expect(screen.queryByRole('link', { name: /Pagina următoare/ })).toBeNull()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('offers to sign in, not the load error, when the API refuses the page', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, isError: true, error: refusal() })
    renderPage({ pagina: 3 })

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
  })

  it('keeps the rows on screen when the API refuses their refresh, with one sign-in control in the pager’s place', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, isError: true, error: refusal(), data: { agendas: [agenda('a-3'), agenda('b-3')], total: 95 } })
    renderPage({ pagina: 3 })

    expect(document.querySelectorAll('[data-agenda-row]')).toHaveLength(2)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getAllByTestId('sign-in-to-see-more')).toHaveLength(1)
    expect(screen.queryByRole('link', { name: /Pagina următoare/ })).toBeNull()
  })
})

describe('the states', () => {
  it('says a failed read failed and offers the retry, never "none"', () => {
    const refetch = vi.fn()
    useParliamentAgendas.mockReturnValue({ ...settled, isError: true, error: new Error('boom'), refetch })
    renderPage({})

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Ordinile de zi nu s-au încărcat.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(refetch).toHaveBeenCalled()
    expect(screen.queryByText(/Nicio ordine de zi/)).toBeNull()
  })

  it('shows rows pending while the list loads', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, isLoading: true })
    renderPage({})

    expect(screen.getByLabelText('Se încarcă ordinile de zi')).toHaveAttribute('aria-busy', 'true')
  })

  it('never says "none" for a read that has served nothing yet (the server render, a paused read)', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, data: undefined })
    renderPage({})

    expect(screen.getByLabelText('Se încarcă ordinile de zi')).toBeInTheDocument()
    expect(screen.queryByText(/Nicio ordine de zi/)).toBeNull()
  })

  it('drops the count’s pulse once the read has failed', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, isError: true, error: new Error('boom') })
    renderPage({})

    expect(document.querySelector('[data-agenda-count] .animate-pulse')).toBeNull()
  })

  it('tells an empty search what the search reads, with the way to clear it that keeps the language', () => {
    state.address = { lang: 'en', q: 'buget', an: 2019 }
    useParliamentAgendas.mockReturnValue({ ...settled, data: { agendas: [], total: 0 } })
    renderPage({ q: 'buget', an: 2019 })

    expect(useParliamentAgendas).toHaveBeenLastCalledWith(1, { sittingYear: 2019, q: 'buget' })
    expect(screen.getByText(/Nicio ordine de zi în 2019 cu „buget” în titlu/)).toBeInTheDocument()
    expect(screen.getByText(/Căutarea citește titlul ordinii de zi/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Șterge filtrele' })).toHaveAttribute('href', '/parlament/agenda?lang=en')
  })

  it('opens no agenda inside a filter', () => {
    renderPage({ an: 2026 })

    expect(document.querySelector('[data-agenda-newest]')).toBeNull()
    expect(document.querySelectorAll('[data-agenda-row]')).toHaveLength(2)
  })
})

describe('the rows', () => {
  it('names the days, marks a joint sitting, and links each agenda keeping the language', () => {
    renderPage({ an: 2026 })

    const rows = [...document.querySelectorAll('[data-agenda-row]')]
    expect(rows[0]).toHaveTextContent('7 și 9 decembrie 2026')
    expect(rows[0]?.querySelector('[data-agenda-joint]')).toBeNull()
    expect(rows[1]?.querySelector('[data-agenda-joint]')).toHaveTextContent('Ședință comună cu Senatul')
    expect(within(rows[0] as HTMLElement).getByRole('link')).toHaveAttribute('href', '/parlament/agenda/a-1?lang=en')
    expect(rows[0]).toHaveTextContent('aprobată la 5 dec. 2026')
  })

  it('prints English dates on an English page', () => {
    state.locale = 'en'
    renderPage({ an: 2026 })

    expect(document.querySelector('[data-agenda-row]')).toHaveTextContent('7 and 9 December 2026')
  })

  it('says an agenda has no published date rather than inventing one', () => {
    useParliamentAgendas.mockReturnValue({
      ...settled,
      data: { agendas: [agenda('u-1', { approvedDate: undefined, sittings: [{ sittingKey: 'x', chamber: 'camera_deputatilor', dateSource: 'none' }] })], total: 1 },
    })
    renderPage({ an: 2026 })

    const row = document.querySelector('[data-agenda-row]')
    expect(row).toHaveTextContent('Ședință fără dată publicată')
    expect(row).toHaveTextContent('1 ședință fără dată')
    expect(row).toHaveTextContent('fără dată de aprobare publicată')
  })
})

describe('the newest agenda, opened', () => {
  it('shows its days, figures, first debate points with bill links, and the whole agenda’s flag counts', async () => {
    renderPage({})

    const newest = document.querySelector('[data-agenda-newest]') as HTMLElement
    expect(within(newest).getByRole('heading', { level: 2 })).toHaveTextContent('7 și 9 decembrie 2026')
    // Today's card says the days' count: so does the opened agenda.
    expect(newest).toHaveTextContent('2 zile de ședință')
    expect(newest).toHaveTextContent('Aprobată la 5 decembrie 2026')
    expect(within(newest).getByRole('link', { name: /Toate cele 86 de puncte/ })).toHaveAttribute('href', '/parlament/agenda/a-1?lang=en')

    await waitFor(() => expect(newest.querySelectorAll('[data-agenda-point]')).toHaveLength(2))
    expect(fetchAgendaPoints).toHaveBeenCalledWith('a-1')
    expect(within(newest).getByRole('link', { name: /Pl-x 507\/2025/ })).toHaveAttribute('href', '/parlament/proiecte/22790?lang=en')
    // A bill we hold no page for is printed, not linked.
    expect(within(newest).queryByRole('link', { name: /Pl-x 9\/2026/ })).toBeNull()
    expect(newest).toHaveTextContent('2 din 83')
    expect(newest).toHaveTextContent('procedură de urgență: 37')
    expect(newest).toHaveTextContent('doar dacă raportul e depus: 23')

    // The ledger goes on from the agenda before.
    const rows = [...document.querySelectorAll('[data-agenda-row]')]
    expect(rows).toHaveLength(1)
    expect(within(rows[0] as HTMLElement).getByRole('link')).toHaveAttribute('href', '/parlament/agenda/b-1?lang=en')
  })

  it('says an agenda with points but no debate point has none in debate, not that it has no points', async () => {
    fetchAgendaPoints.mockResolvedValue({ ...points, points: [], debateCount: 0, urgentCount: 0, reservedCount: 0 })
    renderPage({})

    expect(await screen.findByText(/Niciun punct în dezbatere/)).toBeInTheDocument()
    expect(screen.queryByText(/Sursa nu a publicat puncte/)).toBeNull()
  })

  it('says nothing of the points of an agenda no longer served under its key', async () => {
    fetchAgendaPoints.mockResolvedValue(null)
    renderPage({})

    await waitFor(() => expect(fetchAgendaPoints).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByLabelText('Se încarcă punctele')).toBeNull())
    expect(screen.queryByText(/Sursa nu a publicat puncte/)).toBeNull()
    expect(screen.queryByText(/Niciun punct în dezbatere/)).toBeNull()
  })

  it('offers a retry when the points fail, with the agenda’s head still shown', async () => {
    fetchAgendaPoints.mockRejectedValue(new Error('boom'))
    renderPage({})

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Punctele ordinii de zi nu s-au încărcat.')
    expect(within(document.querySelector('[data-agenda-newest]') as HTMLElement).getByRole('heading', { level: 2 })).toBeInTheDocument()
  })
})

describe('the agenda dossier', () => {
  function show(read: Record<string, unknown>) {
    useParliamentAgenda.mockReturnValue(read)
    return render(<main><ParliamentAgendaDetailPage agendaKey="a" /></main>)
  }

  it('opens on the points its address names, and writes a choice there', () => {
    const urgent = { ...points.points[0], agendaItemKey: 'u', titleText: 'Punct urgent', documents: [], committeeRapporteurs: [], procedureUrgency: true }
    const plain = { ...urgent, agendaItemKey: 'p', titleText: 'Punct obișnuit', procedureUrgency: false }
    useParliamentAgenda.mockReturnValue({ data: { agenda: agenda('a'), items: [urgent, plain] } })
    const onFilter = vi.fn()
    const view = render(<main><ParliamentAgendaDetailPage agendaKey="a" filter="urgenta" onFilter={onFilter} /></main>)
    expect(screen.getByText(/Punct urgent/)).toBeInTheDocument()
    expect(screen.queryByText(/Punct obișnuit/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Toate/ }))
    expect(onFilter).toHaveBeenLastCalledWith('toate')
    // The address decides what is shown, however it changed: a click here, a link, the back button.
    view.rerender(<main><ParliamentAgendaDetailPage agendaKey="a" onFilter={onFilter} /></main>)
    expect(screen.getByText(/Punct obișnuit/)).toBeInTheDocument()
  })

  it('keeps the way back while the agenda is pending', () => {
    const { container } = show({ isPending: true })
    expect(screen.getByRole('link', { name: 'Ordinea de zi' })).toHaveAttribute('href', '/parlament/agenda?lang=en')
    expect(container.querySelector('[aria-busy]')).toBeTruthy()
  })

  it('offers retry on failure', () => {
    const refetch = vi.fn()
    show({ isError: true, refetch })
    fireEvent.click(screen.getByRole('button', { name: 'Reîncearcă' }))
    expect(refetch).toHaveBeenCalledOnce()
    expect(screen.queryByText(/Nu am găsit/)).toBeNull()
  })

  it('reports a missing agenda only on null', () => {
    show({ data: null })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nu am găsit această ordine de zi')
    expect(screen.getByRole('link', { name: 'Înapoi la ordinile de zi' })).toHaveAttribute('href', '/parlament/agenda?lang=en')
  })

  it('has a single focusable title and keeps English on bill and sitting links', () => {
    state.locale = 'en'
    show({ data: { agenda: agenda('a'), items: [{ ...points.points[0], documents: [], committeeRapporteurs: [] }] } })
    expect(screen.getAllByRole('main')).toHaveLength(1)
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveAttribute('tabindex', '-1')
    expect(heading).toHaveTextContent('7 and 9 December 2026')
    expect(screen.getByRole('link', { name: /Pl-x 507/ })).toHaveAttribute('href', '/parlament/proiecte/22790?lang=en')
    expect(screen.getByRole('link', { name: /7 Dec/ })).toHaveAttribute('href', '/parlament/stenograme/sedinte/s1?lang=en')
  })

  it('distinguishes an empty agenda from missing data', () => {
    show({ data: { agenda: agenda('a'), items: [] } })
    expect(screen.getByText(/Sursa nu a publicat puncte/)).toBeInTheDocument()
  })

  it('keeps a loaded agenda when a background read fails', () => {
    show({ data: { agenda: agenda('a'), items: [] }, isError: true })
    expect(screen.getByText(/Sursa nu a publicat puncte/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reîncearcă' })).toBeNull()
  })

  it('holds every state in one frame at least the screen tall', () => {
    for (const read of [{ isPending: true }, { data: { agenda: agenda('a'), items: [] } }, { data: null }, { isError: true }]) {
      const { container, unmount } = show(read)
      const frame = container.querySelector('main > div')
      expect(frame).toHaveClass('min-h-screen')
      expect(frame).toContainElement(screen.getByRole('navigation', { name: 'Ești aici' }))
      unmount()
    }
  })
})
