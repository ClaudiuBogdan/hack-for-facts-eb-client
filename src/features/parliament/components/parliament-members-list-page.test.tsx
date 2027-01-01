import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MembersListPage, MembersListQuery, MembersListSeat } from '../lib/members-list-state'

/**
 * Parlamentari (`/parlament/grupuri`, design A): the groups and their hemicycles first, then the list. The pages (an
 * anonymous reader reads the first page only, owner 1 December 2026), the name search, the states, and the address
 * (`lang` kept, nothing written on arrival but `find` taken away).
 */

const state = vi.hoisted(() => ({ address: { lang: 'en' } as Record<string, unknown> }))
const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ buildLocation: ({ params }: { params: { memberId: string } }) => ({ href: `/parlament/membri/${params.memberId}` }) }),
  useSearch: () => state.address,
  Link: ({
    to,
    params,
    search,
    children,
    className,
    ...rest
  }: {
    to: string
    params?: Record<string, string>
    search?: Record<string, unknown> | ((previous: Record<string, unknown>) => Record<string, unknown>)
    children: ReactNode
    className?: string
    'aria-label'?: string
    'aria-current'?: string
    replace?: boolean
  }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const next = typeof search === 'function' ? search(state.address) : (search ?? {})
    const query = new URLSearchParams(
      Object.entries(next).flatMap(([key, value]) => (Array.isArray(value) ? value.map((entry) => [key, String(entry)]) : [[key, String(value)]])),
    ).toString()
    return (
      <a
        href={query ? `${path}?${query}` : path}
        className={className}
        aria-label={rest['aria-label']}
        aria-current={rest['aria-current'] as 'page' | 'true' | undefined}
        data-replace={rest.replace === undefined ? undefined : String(rest.replace)}
      >
        {children}
      </a>
    )
  },
}))

vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))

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

const hub = {
  legislature: { id: '2024', label: 'Legislatura 2024', startYear: 2024, endYear: 2028 },
  memberCountByChamber: { camera: 3, senat: 1 },
  groups: [
    { groupId: 'psd-camera_deputatilor', name: 'PSD', chamber: 'camera', memberCount: 2, color: '#e30613' },
    { groupId: 'neafiliati-camera_deputatilor', name: 'Neafiliați', chamber: 'camera', memberCount: 1, color: '#999999' },
    { groupId: 'pnl-senat', name: 'PNL', chamber: 'senat', memberCount: 1, color: '#ffdd00' },
  ],
  sources: [],
}
const hubResult = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentHub: () => hubResult.value,
  useParliamentFreshness: () => ({ data: undefined }),
}))

const SEATS: MembersListSeat[] = [
  { memberId: 'c1', fullName: 'Avram Ana', chamber: 'camera', groupId: 'psd-camera_deputatilor', groupName: 'PSD', constituencyName: 'CLUJ', color: '#e30613' },
  { memberId: 'c2', fullName: 'Bucur Ion', chamber: 'camera', groupId: 'psd-camera_deputatilor', groupName: 'PSD', constituencyName: null, color: '#e30613' },
  { memberId: 'c3', fullName: 'Cazan Maria', chamber: 'camera', groupId: 'neafiliati-camera_deputatilor', groupName: 'Neafiliaţi', constituencyName: 'ILFOV', color: '#999999' },
  { memberId: 's1', fullName: 'Dinu Petru', chamber: 'senat', groupId: 'pnl-senat', groupName: 'PNL', constituencyName: 'CLUJ', color: '#ffdd00' },
]

const fetchParliamentSeats = vi.fn()
const fetchParliamentConstituencies = vi.fn()
const fetchParliamentMembersList = vi.fn()
vi.mock('../api/parliament-members-list-api', () => ({
  fetchParliamentSeats: () => fetchParliamentSeats() as unknown,
  fetchParliamentConstituencies: () => fetchParliamentConstituencies() as unknown,
  fetchParliamentMembersList: (query: MembersListQuery) => fetchParliamentMembersList(query) as unknown,
}))

const { ParliamentMembersListPage } = await import('./parliament-members-list-page')

const listPage = (query: MembersListQuery, overrides: Partial<MembersListPage> = {}): MembersListPage => ({
  rows: [
    {
      memberId: `m-${String(query.page)}`,
      fullName: `Pagina${String(query.page)} Ion`,
      chamber: 'camera',
      groupId: 'psd-camera_deputatilor',
      groupName: 'PSD',
      constituencyName: 'CLUJ',
      isCurrent: true,
      color: '#e30613',
    },
    { memberId: 'ended', fullName: 'Fost Deputat', chamber: 'senat', groupId: 'pnl-senat', groupName: 'PNL', constituencyName: null, isCurrent: false, color: '#ffdd00' },
  ],
  total: 473,
  totalEstimated: false,
  page: query.page,
  totalPages: 24,
  ...overrides,
})

function renderPage(search: Record<string, unknown>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ParliamentMembersListPage search={search} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  auth.value = auth.signedIn
  state.address = { lang: 'en' }
  navigate.mockClear()
  hubResult.value = { data: hub, isLoading: false, isError: false, refetch: vi.fn() }
  fetchParliamentSeats.mockReset().mockResolvedValue(SEATS)
  fetchParliamentConstituencies.mockReset().mockResolvedValue([
    { name: 'CLUJ', slug: 'cluj', chamber: 'camera', seats: 1, mandates: 1 },
    { name: 'CLUJ', slug: 'cluj', chamber: 'senat', seats: 1, mandates: 1 },
    { name: 'ILFOV', slug: 'ilfov', chamber: 'camera', seats: 1, mandates: 1 },
  ])
  fetchParliamentMembersList.mockReset().mockImplementation((query: MembersListQuery) => Promise.resolve(listPage(query)))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the pages (?page=)', () => {
  it('reads the first page for an anonymous visitor whatever the address asks, with the sign-in control', async () => {
    auth.value = auth.anonymous
    renderPage({ page: 2 })

    expect(await screen.findByText('Pagina1 Ion')).toBeInTheDocument()
    expect(fetchParliamentMembersList.mock.calls.every(([query]) => (query as MembersListQuery).page === 1)).toBe(true)
    expect(screen.getByText('Pagina 1 din 24')).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pagina următoare' })).toBeNull()
  })

  it('reads the page the address asks for once the visitor is signed in, keeping the language in its links', async () => {
    renderPage({ page: 2 })

    expect(await screen.findByText('Pagina2 Ion')).toBeInTheDocument()
    expect(fetchParliamentMembersList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    expect(screen.getByText('Pagina 2 din 24')).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
    expect(screen.getByRole('link', { name: 'Pagina următoare' })).toHaveAttribute('href', '/parlament/grupuri?lang=en&page=3')
  })

  it('a page is a step back can return from (push); a filter replaces the address', async () => {
    renderPage({ page: 2 })
    expect(await screen.findByText('Pagina2 Ion')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pagina următoare' })).toHaveAttribute('data-replace', 'false')
    expect(screen.getByRole('link', { name: 'Pagina 3' })).toHaveAttribute('data-replace', 'false')
    expect(screen.getByRole('link', { name: 'Senat' })).toHaveAttribute('data-replace', 'true')
  })

  it('a page past the end says so, with the way to the last page', async () => {
    fetchParliamentMembersList.mockImplementation((query: MembersListQuery) => Promise.resolve(listPage(query, { rows: [], page: 24 })))
    renderPage({ page: 99 })
    expect(await screen.findByText(/Pagina 99 nu are mandate\. Lista are 24 de pagini\./u)).toBeInTheDocument()
    expect(screen.queryByText('Niciun mandat nu corespunde filtrelor alese.')).toBeNull()
    expect(screen.getByRole('link', { name: 'Mergi la ultima pagină (24)' })).toHaveAttribute('href', '/parlament/grupuri?lang=en&page=24')
  })

  it('holds the pager on the first page until the visitor is known', async () => {
    auth.value = auth.pending
    renderPage({ page: 3 })

    expect(await screen.findByText('Pagina1 Ion')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pagina următoare' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Pagina 2' })).toBeNull()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })
})

describe('the list', () => {
  it('counts mandates, prints the names as published, marks an ended seat, and sends the address’s ids as they are', async () => {
    renderPage({ grup: ['psd-camera_deputatilor', 'pnl-senat'], judet: 'cluj' })

    expect(await screen.findByText('473 de mandate găsite')).toBeInTheDocument()
    expect(fetchParliamentMembersList).toHaveBeenLastCalledWith({ q: '', chamber: undefined, grup: ['psd-camera_deputatilor', 'pnl-senat'], judet: ['cluj'], page: 1 })
    const ended = screen.getByText('Fost Deputat').closest('li')
    expect(ended).not.toBeNull()
    expect(within(ended as HTMLElement).getByText('Mandat încheiat')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Șterge filtrele' })).toHaveAttribute('href', '/parlament/grupuri?lang=en')
  })

  it('says when no mandate meets the filter, and a failed read is not an empty one', async () => {
    fetchParliamentMembersList.mockImplementation((query: MembersListQuery) => Promise.resolve(listPage(query, { rows: [], total: 0, totalPages: 1 })))
    const empty = renderPage({ q: 'zzz' })
    expect(await screen.findByText('Niciun mandat nu corespunde filtrelor alese.')).toBeInTheDocument()
    empty.unmount()

    fetchParliamentMembersList.mockRejectedValue(new Error('down'))
    renderPage({ q: 'zzz' })
    expect(await screen.findByText('Lista parlamentarilor nu a putut fi încărcată.')).toBeInTheDocument()
    expect(screen.queryByText('Niciun mandat nu corespunde filtrelor alese.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Reîncearcă' })).toBeInTheDocument()
  })

  it('never links an unaffiliated member to a group page: the unaffiliated are no group', async () => {
    fetchParliamentMembersList.mockImplementation((query: MembersListQuery) => {
      const page = listPage(query)
      return Promise.resolve({
        ...page,
        rows: [...page.rows, { memberId: 'u1', fullName: 'Fara Grup', chamber: 'camera', groupId: 'neafiliati-camera_deputatilor', groupName: 'Neafiliaţi', constituencyName: 'ILFOV', isCurrent: true, color: '#999999' }],
      })
    })
    renderPage({})

    const row = (await screen.findByText('Fara Grup')).closest('[data-members-row]') as HTMLElement
    expect(within(row).getByText('Neafiliaţi')).toHaveAttribute('data-unaffiliated-cell')
    expect(row.querySelector('a[href*="/parlament/grupuri/"]')).toBeNull()
    const psd = screen.getByText('Pagina1 Ion').closest('[data-members-row]') as HTMLElement
    expect(psd.querySelector('a[href*="/parlament/grupuri/psd-camera_deputatilor"]')).not.toBeNull()
  })
})

describe('the name search', () => {
  it('does not write to the address on arrival', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderPage({ q: 'Ana', page: 3 })
    act(() => {
      vi.advanceTimersByTime(400)
    })
    await waitFor(() => expect(fetchParliamentMembersList).toHaveBeenCalled())
    expect(navigate).not.toHaveBeenCalled()
  })

  it('writes the name after a short rest, back on page one, the language kept', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderPage({ page: 3 })
    fireEvent.change(screen.getByLabelText('Caută după nume'), { target: { value: '  Ana  ' } })
    expect(navigate).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(navigate).toHaveBeenCalledTimes(1)
    const [{ search, replace, resetScroll }] = navigate.mock.calls[0] as [
      { search: (previous: Record<string, unknown>) => Record<string, unknown>; replace: boolean; resetScroll: boolean },
    ]
    expect(search({ lang: 'en', page: 3, pageSize: 50 })).toEqual({ lang: 'en', q: 'Ana' })
    expect(replace).toBe(true)
    expect(resetScroll).toBe(false)
  })
})

describe('find=1', () => {
  it('opens the county control and takes `find` away, nothing else', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    scrollTo.mockClear()
    renderPage({ find: '1', judet: 'cluj' })

    expect(await screen.findByRole('dialog', { name: 'Județe' })).toBeInTheDocument()
    expect(navigate).toHaveBeenCalledTimes(1)
    const [{ search }] = navigate.mock.calls[0] as [{ search: (previous: Record<string, unknown>) => Record<string, unknown> }]
    expect(search({ lang: 'en', find: '1', judet: 'cluj' })).toEqual({ lang: 'en', judet: 'cluj' })
    // The seat the source gives no constituency is said, not hidden.
    expect(await screen.findByText(/1 loc ocupat azi nu are o circumscripție/u)).toBeInTheDocument()
    // Brought into view first: on a phone the control is two screens down.
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('waits for the groups above it, so the page under the opened list no longer grows', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    scrollTo.mockClear()
    hubResult.value = { data: undefined, isLoading: true, isError: false, refetch: vi.fn() }
    renderPage({ find: '1' })

    await waitFor(() => expect(fetchParliamentMembersList).toHaveBeenCalled())
    expect(screen.queryByRole('dialog', { name: 'Județe' })).toBeNull()
    expect(navigate).not.toHaveBeenCalled()
    expect(scrollTo).not.toHaveBeenCalled()
  })
})

describe('the groups and their hemicycles', () => {
  it('draws every seat with its member’s address and lights the ones the filter holds', async () => {
    const { container } = renderPage({ judet: 'cluj' })

    await waitFor(() => expect(container.querySelectorAll('[data-seat]')).toHaveLength(4))
    expect(container.querySelector('[data-seat="c1"]')).toHaveAttribute('href', '/parlament/membri/c1')
    expect(container.querySelector('[data-members-hemicycle="camera"] [data-members-lit]')).toHaveAttribute('data-members-lit', '1')
    expect(container.querySelector('[data-members-hemicycle="senat"] [data-members-lit]')).toHaveAttribute('data-members-lit', '1')
    // The rows open the groups' pages; the unaffiliated members are said not to be a group.
    expect(container.querySelector('[data-members-group="psd-camera_deputatilor"] a')).toHaveAttribute('href', '/parlament/grupuri/psd-camera_deputatilor?lang=en')
    expect(screen.getByText('Parlamentarii neafiliați nu formează un grup; sunt numărați separat.')).toBeInTheDocument()
  })

  it('draws the unaffiliated members last, as plain text with no share of the seats, marked to the note', async () => {
    const { container } = renderPage({})
    const camera = container.querySelector('[data-members-chamber="camera"]') as HTMLElement
    const rows = [...camera.querySelectorAll('[data-members-group]')]
    expect(rows.map((row) => row.getAttribute('data-members-group'))).toEqual(['psd-camera_deputatilor', 'neafiliati-camera_deputatilor'])
    const unaffiliated = rows[1] as HTMLElement
    expect(unaffiliated.querySelector('a')).toBeNull()
    expect(unaffiliated).not.toHaveTextContent('%')
    expect(unaffiliated).toHaveTextContent('Neafiliați*1')
    expect(rows[0]).toHaveTextContent('%')
    expect(screen.getByText('Parlamentarii neafiliați nu formează un grup; sunt numărați separat.').closest('p')).toHaveTextContent(/^\* /u)
  })

  it('outlines the seats and the colour squares in dark mode, so a near-black group stays visible', async () => {
    const { container } = renderPage({})
    await waitFor(() => expect(container.querySelector('[data-seat="c1"] circle')).not.toBeNull())
    expect(container.querySelector('[data-seat="c1"] circle')?.getAttribute('class')).toContain('dark:stroke-foreground/40')
    expect(container.querySelector('[data-members-group="psd-camera_deputatilor"] span[aria-hidden="true"]')?.getAttribute('class')).toContain('dark:ring-foreground/40')
  })

  it('announces a seat named by a tap, never one passed over by the mouse', async () => {
    const { container } = renderPage({})
    await waitFor(() => expect(container.querySelector('[data-seat="c3"]')).not.toBeNull())
    const live = container.querySelector('[data-members-hemicycle="camera"] [aria-live]') as HTMLElement
    const seat = container.querySelector('[data-seat="c3"]') as Element
    fireEvent.pointerEnter(seat, { pointerType: 'mouse' })
    expect(screen.getByRole('link', { name: /Cazan Maria/u })).toBeInTheDocument()
    expect(live).toHaveTextContent('')
    fireEvent.pointerDown(seat.closest('svg') as Element, { pointerType: 'touch' })
    fireEvent.click(seat)
    expect(live).toHaveTextContent('Cazan Maria · Neafiliaţi')
  })

  it('touch-sized controls follow the pointer, not the width', () => {
    renderPage({})
    expect(screen.getByLabelText('Caută după nume').className).toContain('pointer-fine:h-10')
    expect(screen.getByLabelText('Caută după nume').className).not.toMatch(/\bsm:h-/u)
  })

  it.each([
    ['Alege grupul', 'Grupuri', 'Grupurile nu au putut fi încărcate.'],
    ['Alege județul', 'Județe', 'Lista județelor nu a putut fi încărcată.'],
  ])('says in a picker that its list failed to load, with a retry the keyboard is on (%s)', async (trigger, name, message) => {
    const groups = vi.fn()
    hubResult.value = { data: undefined, isLoading: false, isError: true, refetch: groups }
    fetchParliamentConstituencies.mockRejectedValue(new Error('down'))
    renderPage({})
    await waitFor(() => expect(fetchParliamentConstituencies).toHaveBeenCalledTimes(1))
    screen.getByRole('button', { name: trigger }).focus()
    await userEvent.keyboard('{Enter}')
    const picker = await screen.findByRole('dialog', { name })
    expect(await within(picker).findByRole('alert')).toHaveTextContent(message)
    expect(within(picker).queryByText(/Se încarcă/u)).not.toBeInTheDocument()
    // A plain button, not a thing inside a list of options; the words before it have no field to search in.
    const retry = within(picker).getByRole('button', { name: 'Reîncearcă' })
    expect(within(picker).queryByRole('listbox')).not.toBeInTheDocument()
    await waitFor(() => expect(retry).toHaveFocus())
    await userEvent.keyboard(name === 'Grupuri' ? '{Enter}' : ' ')
    if (name === 'Grupuri') expect(groups).toHaveBeenCalledTimes(1)
    else await waitFor(() => expect(fetchParliamentConstituencies).toHaveBeenCalledTimes(2))
    // The focus stays in the panel, whatever takes the button's place.
    await waitFor(() => expect(picker.contains(document.activeElement)).toBe(true))
  })

  it('labels the number beside each group in the picker as seats held today', async () => {
    renderPage({})
    fireEvent.click(screen.getByRole('button', { name: 'Alege grupul' }))
    expect(await screen.findByText(/Cifra de lângă fiecare grup este numărul de locuri ocupate azi/u)).toBeInTheDocument()
  })

  it('names a seat on a tap, with its link under the picture', async () => {
    const { container } = renderPage({})
    await waitFor(() => expect(container.querySelector('[data-seat="c3"]')).not.toBeNull())
    const seat = container.querySelector('[data-seat="c3"]') as Element
    const svg = seat.closest('svg') as Element
    fireEvent.pointerDown(svg, { pointerType: 'touch' })
    fireEvent.click(seat)

    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: /Cazan Maria/u })).toHaveAttribute('href', '/parlament/membri/c3?lang=en')
  })

  it('lets a tapped seat go when the filter changes, so the count of lit seats comes back', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = (search: Record<string, unknown>) => (
      <QueryClientProvider client={client}>
        <ParliamentMembersListPage search={search} />
      </QueryClientProvider>
    )
    const { container, rerender } = render(view({ judet: 'cluj' }))
    await waitFor(() => expect(container.querySelector('[data-seat="c3"]')).not.toBeNull())
    const seat = container.querySelector('[data-seat="c3"]') as Element
    fireEvent.pointerDown(seat.closest('svg') as Element, { pointerType: 'touch' })
    fireEvent.click(seat)
    expect(container.querySelector('[data-members-hemicycle="camera"] [data-members-lit]')).toBeNull()

    rerender(view({ judet: 'ilfov' }))
    expect(container.querySelector('[data-members-hemicycle="camera"] [data-members-lit]')).toHaveAttribute('data-members-lit', '1')
    expect(screen.queryByRole('link', { name: /Cazan Maria/u })).toBeNull()
  })

  it('keeps the groups when the seats fail, with a retry for the hemicycle alone', async () => {
    fetchParliamentSeats.mockRejectedValue(new Error('down'))
    renderPage({})

    expect(await screen.findAllByText('Locurile cu numele parlamentarilor nu s-au încărcat.')).toHaveLength(2)
    expect(document.querySelector('[data-members-group="pnl-senat"] a')).not.toBeNull()
  })
})
