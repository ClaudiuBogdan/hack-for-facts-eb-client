import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { ParliamentMember } from '@/schemas/parliament'

/**
 * The address-paged parliament lists (members `?page=`, bills `?page=`, the
 * agenda `?pagina=`): an anonymous visitor reads the first page only (owner,
 * 1 December 2026). The address keeps the page asked for; the list reads page
 * 1 until the visitor is known to be signed in, and the sign-in control
 * stands where the pager was.
 */

const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children, className }: { children: ReactNode; className?: string }) => (
    <a href="/parlament" className={className}>
      {children}
    </a>
  ),
}))

// The paging gate reads the visitor. The sign-in control's own button reads
// the auth context, which no test mounts: it renders its child as it is.
const auth = vi.hoisted(() => {
  const signedIn = {
    isEnabled: true,
    isLoaded: true,
    isSignedIn: true,
    user: { id: 'user_1' },
    signOut: async () => {},
  }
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

const useParliamentAgendas = vi.fn()
const useParliamentBills = vi.fn()
const useParliamentMembers = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentAgendas: (...args: unknown[]) => useParliamentAgendas(...args) as unknown,
  useParliamentBills: (...args: unknown[]) => useParliamentBills(...args) as unknown,
  useParliamentMembers: (...args: unknown[]) => useParliamentMembers(...args) as unknown,
}))

// The surfaces around the lists, which read data of their own.
vi.mock('./parliament-shell', () => ({
  ParliamentShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('./agenda-list-card', () => ({
  AgendaFeatureCard: ({ agenda }: { agenda: { agendaKey: string } }) => <p>{`Ordinea ${agenda.agendaKey}`}</p>,
  AgendaListCard: ({ agenda }: { agenda: { agendaKey: string } }) => <li>{`Ordinea ${agenda.agendaKey}`}</li>,
}))
vi.mock('./bill-list-card', () => ({
  BillListContainer: ({ children }: { children: ReactNode }) => <ul>{children}</ul>,
  BillListCard: ({ bill }: { bill: { billId: string } }) => <li>{`Proiectul ${bill.billId}`}</li>,
}))
vi.mock('./parliament-bills-filter-sheet', () => ({
  ParliamentBillsActiveFilters: () => null,
  ParliamentBillsFilterSheet: () => null,
}))
vi.mock('./members-filters', () => ({ MembersFilters: () => null }))
vi.mock('./chamber-composition-section', () => ({ ChamberCompositionSection: () => null }))
vi.mock('./parliament-groups-floating-bar', () => ({ ParliamentGroupsFloatingBar: () => null }))

const { ParliamentAgendaPage } = await import('./parliament-agenda-page')
const { ParliamentBillsContent } = await import('./parliament-bills-content')
const { ParliamentGroupsContent } = await import('./parliament-groups-page')

const settled = { isLoading: false, isError: false, error: null, refetch: vi.fn() }

beforeEach(() => {
  auth.value = auth.signedIn
  navigate.mockClear()
  useParliamentAgendas.mockReset().mockImplementation((page: number) => ({
    ...settled,
    data: { agendas: [{ agendaKey: `a-${String(page)}` }, { agendaKey: `b-${String(page)}` }], total: 95 },
  }))
  useParliamentBills.mockReset().mockImplementation((search: { page: number }) => ({
    ...settled,
    data: { bills: [{ billId: `p-${String(search.page)}` }], total: 95, page: search.page, totalPages: 10 },
  }))
  useParliamentMembers.mockReset().mockImplementation((search: { page?: number }) => ({
    ...settled,
    data: {
      members: [
        {
          memberId: `m-${String(search.page ?? 1)}`,
          firstName: 'Ion',
          lastName: `Pagina${String(search.page ?? 1)}`,
          groupId: 'psd',
          groupName: 'PSD',
          judetName: 'Cluj',
          chamber: 'camera',
          isCurrent: true,
        } as unknown as ParliamentMember,
      ],
      total: 464,
      page: search.page ?? 1,
      pageSize: 20,
      totalPages: 24,
    },
  }))
})

const refusal = () => Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' })

describe('the agenda (?pagina=)', () => {
  it('reads the first page for an anonymous visitor whatever the address asks, with the sign-in control', () => {
    auth.value = auth.anonymous
    render(<ParliamentAgendaPage search={{ pagina: 3 }} onSearchChange={vi.fn()} />)

    expect(useParliamentAgendas).toHaveBeenCalled()
    expect(useParliamentAgendas.mock.calls.every(([page]) => page === 1)).toBe(true)
    // Everything on screen is the page read: the newest agenda leads it.
    expect(screen.getByText('Ordinea a-1')).toBeInTheDocument()
    expect(screen.getByText(/pagina 1 din 5/)).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pagina următoare' })).toBeNull()
  })

  it('reads the page the address asks for once the visitor is signed in', () => {
    render(<ParliamentAgendaPage search={{ pagina: 3 }} onSearchChange={vi.fn()} />)

    expect(useParliamentAgendas).toHaveBeenLastCalledWith(3, {})
    expect(screen.getByText(/pagina 3 din 5/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeEnabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('holds the first page, and its pager, until the visitor is known', () => {
    auth.value = auth.pending
    render(<ParliamentAgendaPage search={{ pagina: 3 }} onSearchChange={vi.fn()} />)

    expect(useParliamentAgendas).toHaveBeenLastCalledWith(1, {})
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('offers to sign in, not the load error, when the API refuses the page', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, isError: true, error: refusal() })
    render(<ParliamentAgendaPage search={{ pagina: 3 }} onSearchChange={vi.fn()} />)

    expect(screen.queryByText('Nu am putut încărca ordinile de zi.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
  })

  it('keeps the rows on screen when the API refuses their refresh, with one sign-in control in the pager’s place', () => {
    useParliamentAgendas.mockReturnValue({ ...settled, isError: true, error: refusal(), data: { agendas: [{ agendaKey: 'a-3' }, { agendaKey: 'b-3' }], total: 95 } })
    render(<ParliamentAgendaPage search={{ pagina: 3 }} onSearchChange={vi.fn()} />)

    expect(screen.getByText('Ordinea b-3')).toBeInTheDocument()
    expect(screen.queryByText('Nu am putut încărca ordinile de zi.')).toBeNull()
    expect(screen.getAllByTestId('sign-in-to-see-more')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Pagina următoare' })).toBeNull()
  })
})

describe('the bills (?page=)', () => {
  it('reads the first page for an anonymous visitor whatever the address asks, with the sign-in control', () => {
    auth.value = auth.anonymous
    render(<ParliamentBillsContent search={{ tab: 'proiecte', page: 4 }} />)

    expect(useParliamentBills).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
    expect(screen.getByText('Proiectul p-1')).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginare proiecte de lege' })).toBeNull()
  })

  it('reads the page the address asks for once the visitor is signed in', () => {
    render(<ParliamentBillsContent search={{ tab: 'proiecte', page: 4 }} />)

    expect(useParliamentBills).toHaveBeenLastCalledWith(expect.objectContaining({ page: 4 }))
    expect(screen.getByRole('navigation', { name: 'Paginare proiecte de lege' })).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('keeps the rows on screen when the API refuses their refresh, with one sign-in control in the pager’s place', () => {
    useParliamentBills.mockReturnValue({ ...settled, isError: true, error: refusal(), data: { bills: [{ billId: 'p-4' }], total: 95, page: 4, totalPages: 10 } })
    render(<ParliamentBillsContent search={{ tab: 'proiecte', page: 4 }} />)

    expect(screen.getByText('Proiectul p-4')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
    expect(screen.getAllByTestId('sign-in-to-see-more')).toHaveLength(1)
  })

  it('offers to sign in, not a retry, when the API refuses the page', () => {
    useParliamentBills.mockReturnValue({ ...settled, isError: true, error: refusal() })
    render(<ParliamentBillsContent search={{ tab: 'proiecte', page: 4 }} />)

    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
  })
})

describe('the members directory (?page=)', () => {
  it('reads the first page for an anonymous visitor whatever the address asks, with the sign-in control', () => {
    auth.value = auth.anonymous
    render(<ParliamentGroupsContent search={{ tab: 'grupuri', page: 2 }} />)

    expect(useParliamentMembers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }))
    expect(screen.getAllByText('Ion Pagina1').length).toBeGreaterThan(0)
    expect(screen.getByText(/pagina 1 din 24/)).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pagina următoare' })).toBeNull()
  })

  it('reads the page the address asks for once the visitor is signed in', () => {
    render(<ParliamentGroupsContent search={{ tab: 'grupuri', page: 2 }} />)

    expect(useParliamentMembers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    expect(screen.getByText(/pagina 2 din 24/)).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('holds the pager on the first page until the visitor is known', () => {
    auth.value = auth.pending
    render(<ParliamentGroupsContent search={{ tab: 'grupuri' }} />)

    for (const next of screen.getAllByRole('button', { name: 'Pagina următoare' })) {
      expect(next).toBeDisabled()
    }
    expect(screen.getByRole('button', { name: '2' })).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })
})
