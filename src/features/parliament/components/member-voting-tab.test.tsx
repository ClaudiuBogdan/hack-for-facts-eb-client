import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type {
  ParliamentMember,
  ParliamentMemberVoteRecord,
} from '@/schemas/parliament'

const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    className,
  }: {
    children: ReactNode
    to: string
    params?: Record<string, string>
    search?: Record<string, unknown>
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
    pending: { ...signedIn, isLoaded: false, isSignedIn: false, user: null },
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

const useParliamentMemberVotingHistory = vi.fn()
const useParliamentMemberVoteActivity = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentMemberVotingHistory: () =>
    useParliamentMemberVotingHistory() as unknown,
  useParliamentMemberVoteActivity: () =>
    useParliamentMemberVoteActivity() as unknown,
}))

const { MemberVotingTab } = await import('./member-voting-tab')

const member = {
  memberId: 'm-1',
  firstName: 'Ion',
  lastName: 'Popescu',
  chamber: 'camera',
  groupName: 'Grup',
} as unknown as ParliamentMember

const idle = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
}

function voteRecord(voteId: string): ParliamentMemberVoteRecord {
  return {
    voteId,
    chamber: 'camera_deputatilor',
    title: `Vot ${voteId}`,
    heldAt: '2026-05-13',
    choice: 'for',
  } as unknown as ParliamentMemberVoteRecord
}

const NO_RECORDS =
  /Nu există înregistrări de vot publicate pentru acest parlamentar/

beforeEach(() => {
  auth.value = auth.signedIn
  navigate.mockClear()
  useParliamentMemberVotingHistory.mockReturnValue(idle)
  useParliamentMemberVoteActivity.mockReturnValue({
    ...idle,
    data: { availableYears: [2026], days: [] },
  })
})

describe('member voting tab — a failed read is not an empty voting record', () => {
  it('renders the failure state, NOT "no published votes", when the query errors', () => {
    useParliamentMemberVotingHistory.mockReturnValue({
      ...idle,
      isError: true,
      error: new Error('GraphQL request failed'),
    })

    render(<MemberVotingTab member={member} search={{}} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Istoricul de vot nu a putut fi încărcat/,
    )
    // The whole point: never tell a reader a real MP has no voting record
    // because a request failed.
    expect(screen.queryByText(NO_RECORDS)).toBeNull()
  })

  it('offers a retry that refetches', async () => {
    const refetch = vi.fn()
    useParliamentMemberVotingHistory.mockReturnValue({
      ...idle,
      isError: true,
      error: new Error('boom'),
      refetch,
    })

    render(<MemberVotingTab member={member} search={{}} />)
    screen.getByRole('button', { name: /Reîncearcă/ }).click()

    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('still says "no published votes" for a genuinely EMPTY success', () => {
    useParliamentMemberVotingHistory.mockReturnValue({
      ...idle,
      data: { pages: [{ votes: [], total: 0 }] },
    })

    render(<MemberVotingTab member={member} search={{}} />)

    expect(screen.getByText(NO_RECORDS)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the votes already on screen when a background refetch fails', () => {
    // `isError` with data present is a failed refetch / failed `fetchNextPage`;
    // blowing the list away would be a regression, not a fix.
    useParliamentMemberVotingHistory.mockReturnValue({
      ...idle,
      isError: true,
      error: new Error('refetch failed'),
      data: { pages: [{ votes: [voteRecord('v-1')], total: 1 }] },
    })

    render(<MemberVotingTab member={member} search={{}} />)

    expect(screen.getByText('Vot v-1')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not fall through to the error branch while the first page loads', () => {
    useParliamentMemberVotingHistory.mockReturnValue({ ...idle, isLoading: true })

    render(<MemberVotingTab member={member} search={{}} />)

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(NO_RECORDS)).toBeNull()
  })
})

describe('member voting tab — the line over the votes', () => {
  it('promises no result of the vote, which the list does not show', () => {
    useParliamentMemberVotingHistory.mockReturnValue({ ...idle, data: { pages: [{ votes: [], total: 0 }] } })
    render(<MemberVotingTab member={member} search={{}} />)
    expect(screen.getByText('Faceți clic pe un vot pentru detalii complete.')).toBeInTheDocument()
    expect(screen.queryByText(/rezultatul general/u)).not.toBeInTheDocument()
  })
})

describe('member voting tab — an anonymous visitor reads the first page only', () => {
  const firstPage = {
    ...idle,
    data: { pages: [{ votes: [voteRecord('v-1')], total: 120 }] },
    hasNextPage: true,
  }

  it('puts the sign-in control where "load more" was, keeping the votes', () => {
    auth.value = auth.anonymous
    const fetchNextPage = vi.fn()
    useParliamentMemberVotingHistory.mockReturnValue({
      ...firstPage,
      fetchNextPage,
    })

    render(<MemberVotingTab member={member} search={{}} />)

    expect(screen.getByText('Vot v-1')).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Încarcă mai multe voturi' }),
    ).toBeNull()
    expect(fetchNextPage).not.toHaveBeenCalled()
  })

  it('keeps the votes and offers to sign in again when the API refuses the next page', () => {
    useParliamentMemberVotingHistory.mockReturnValue({
      ...firstPage,
      isError: true,
      error: Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' }),
    })

    render(<MemberVotingTab member={member} search={{}} />)

    expect(screen.getByText('Vot v-1')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      screen.getByRole('button', {
        name: 'Autentifică-te din nou pentru a vedea mai mult',
      }),
    ).toBeInTheDocument()
  })

  it('holds "load more" until the visitor is known', () => {
    auth.value = auth.pending
    useParliamentMemberVotingHistory.mockReturnValue(firstPage)

    render(<MemberVotingTab member={member} search={{}} />)

    expect(
      screen.getByRole('button', { name: 'Încarcă mai multe voturi' }),
    ).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('lets a signed-in visitor load more', () => {
    const fetchNextPage = vi.fn()
    useParliamentMemberVotingHistory.mockReturnValue({
      ...firstPage,
      fetchNextPage,
    })

    render(<MemberVotingTab member={member} search={{}} />)
    screen.getByRole('button', { name: 'Încarcă mai multe voturi' }).click()

    expect(fetchNextPage).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })
})
