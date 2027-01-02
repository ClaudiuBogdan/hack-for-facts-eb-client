import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState, type ReactNode } from 'react'
import type { ParliamentMember } from '@/schemas/parliament'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: ReactNode
    to: string
    params?: Record<string, string>
    className?: string
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

// The paging gate reads the visitor (owner, 1 December 2026: an anonymous
// visitor reads the first page only). The sign-in control's own button reads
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
    value: signedIn as Record<string, unknown>,
  }
})
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => (
    <>{children}</>
  ),
}))

const useParliamentMemberInitiatives = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentMemberInitiatives: (...args: unknown[]) =>
    useParliamentMemberInitiatives(...args) as unknown,
}))

const { MemberInitiativeTab } = await import('./member-initiative-tab')

const member = {
  memberId: 'm-1',
  firstName: 'Ion',
  lastName: 'Popescu',
  chamber: 'camera',
} as unknown as ParliamentMember

const idle = {
  data: undefined,
  isPending: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
}

const NO_RECORDS =
  /Nu există inițiative legislative publicate pentru acest parlamentar/

beforeEach(() => {
  auth.value = auth.signedIn
  useParliamentMemberInitiatives.mockReset().mockReturnValue(idle)
})

describe('member initiative tab — a failed read is not an empty legislative record', () => {
  it('renders the failure state, NOT "no initiatives", when the query errors', () => {
    useParliamentMemberInitiatives.mockReturnValue({
      ...idle,
      isError: true,
      error: new Error('GraphQL request failed'),
    })

    render(<MemberInitiativeTab member={member} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Inițiativele legislative nu au putut fi încărcate/,
    )
    expect(screen.queryByText(NO_RECORDS)).toBeNull()
  })

  it('says it waits, and nothing about the record, while the first read is paused', () => {
    // No connection: pending, though nothing is loading.
    useParliamentMemberInitiatives.mockReturnValue({ ...idle, isPending: true })
    render(<MemberInitiativeTab member={member} />)
    expect(screen.queryByText(NO_RECORDS)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Inițiative legislative' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Se încarcă')
  })

  it('offers a retry that refetches', () => {
    const refetch = vi.fn()
    useParliamentMemberInitiatives.mockReturnValue({
      ...idle,
      isError: true,
      error: new Error('boom'),
      refetch,
    })

    render(<MemberInitiativeTab member={member} />)
    screen.getByRole('button', { name: /Reîncearcă/ }).click()

    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('still says "no initiatives" for a genuinely EMPTY success', () => {
    useParliamentMemberInitiatives.mockReturnValue({
      ...idle,
      data: { initiatives: [], total: 0, page: 1, totalPages: 0 },
    })

    render(<MemberInitiativeTab member={member} />)

    expect(screen.getByText(NO_RECORDS)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the page already on screen when a background refetch fails', () => {
    useParliamentMemberInitiatives.mockReturnValue({
      ...idle,
      isError: true,
      error: new Error('refetch failed'),
      data: {
        initiatives: [
          {
            initiativeId: 'i-1',
            title: 'Propunere legislativă privind bugetul',
            registeredAt: '2026-03-04',
            status: 'În dezbatere',
          },
        ],
        total: 1,
        page: 1,
        totalPages: 1,
      },
    })

    render(<MemberInitiativeTab member={member} />)

    expect(
      screen.getByText('Propunere legislativă privind bugetul'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('member initiative tab — an anonymous visitor reads the first page only', () => {
  const pageOf = (page: number) => ({
    ...idle,
    data: {
      initiatives: [
        {
          initiativeId: `i-${page}`,
          title: `Inițiativa de pe pagina ${page}`,
          registeredAt: '2026-03-04',
          status: 'În dezbatere',
        },
      ],
      total: 25,
      page,
      totalPages: 3,
    },
  })

  it('puts the sign-in control where the pager was, keeping the first page', () => {
    auth.value = auth.anonymous
    useParliamentMemberInitiatives.mockReturnValue(pageOf(1))

    render(<MemberInitiativeTab member={member} />)

    expect(screen.getByText('Inițiativa de pe pagina 1')).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Paginare voturi' }),
    ).toBeNull()
  })

  it('pages on for a signed-in visitor, and falls back to the first page on sign-out', () => {
    useParliamentMemberInitiatives.mockImplementation(
      (_memberId: string, page: number) => pageOf(page),
    )
    // As the route does: the page is the address's.
    function Tab() {
      const [page, setPage] = useState(1)
      return <MemberInitiativeTab member={member} page={page} onPage={setPage} />
    }
    const view = render(<Tab />)

    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    expect(useParliamentMemberInitiatives).toHaveBeenLastCalledWith(
      'm-1',
      2,
      10,
    )
    expect(screen.getByText('Inițiativa de pe pagina 2')).toBeInTheDocument()

    auth.value = auth.anonymous
    view.rerender(<Tab />)
    expect(useParliamentMemberInitiatives).toHaveBeenLastCalledWith(
      'm-1',
      1,
      10,
    )
    expect(screen.getByText('Inițiativa de pe pagina 1')).toBeInTheDocument()
  })

  it('opens on the page its address names, and writes the page there', () => {
    useParliamentMemberInitiatives.mockImplementation((_memberId: string, page: number) => pageOf(page))
    const onPage = vi.fn()
    const view = render(<MemberInitiativeTab member={member} page={2} onPage={onPage} />)
    expect(screen.getByText('Inițiativa de pe pagina 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    expect(onPage).toHaveBeenLastCalledWith(3)
    // The tab's own link in the menu clears the page: the address decides.
    view.rerender(<MemberInitiativeTab member={member} onPage={onPage} />)
    expect(screen.getByText('Inițiativa de pe pagina 1')).toBeInTheDocument()
  })

  it('goes to the last page from an address past it, and never calls the record empty', () => {
    // The API answers an offset past the end with no rows and the real total.
    useParliamentMemberInitiatives.mockReturnValue({ ...idle, data: { initiatives: [], total: 25, page: 3, totalPages: 3 } })
    const onPage = vi.fn()
    render(<MemberInitiativeTab member={member} page={99} onPage={onPage} />)
    expect(screen.queryByText(NO_RECORDS)).toBeNull()
    expect(onPage).toHaveBeenCalledWith(3)
  })

  it('offers to sign in, not a retry, when the API refuses a page', () => {
    useParliamentMemberInitiatives.mockReturnValue({
      ...idle,
      isError: true,
      error: Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }),
    })

    render(<MemberInitiativeTab member={member} />)

    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
    expect(
      screen.getByRole('button', {
        name: 'Autentifică-te din nou pentru a vedea mai mult',
      }),
    ).toBeInTheDocument()
  })
})
