import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import type {
  ParliamentMember,
  ParliamentMemberSpeech,
} from '@/schemas/parliament'

const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    params,
    search,
    className,
  }: {
    children: ReactNode
    to: string
    params?: Record<string, string>
    search?: Record<string, unknown> | ((previous: Record<string, unknown>) => Record<string, unknown>)
    className?: string
  }) => {
    const path = Object.entries(params ?? {}).reduce(
      (acc, [key, value]) => acc.replace(`$${key}`, value),
      to,
    )
    const query = new URLSearchParams(
      Object.entries(typeof search === 'function' ? search({ lang: 'en' }) : search ?? {}).reduce<Record<string, string>>(
        (acc, [key, value]) => {
          if (value !== undefined) acc[key] = String(value)
          return acc
        },
        {},
      ),
    ).toString()
    return (
      <a href={query ? `${path}?${query}` : path} className={className}>
        {children}
      </a>
    )
  },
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

const useParliamentMemberSpeeches = vi.fn()
const useParliamentMemberSpeechActivity = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentMemberSpeeches: () => useParliamentMemberSpeeches() as unknown,
  useParliamentMemberSpeechActivity: () =>
    useParliamentMemberSpeechActivity() as unknown,
}))

const useTranscriptGaps = vi.fn()
vi.mock('../hooks/use-transcript-gaps', () => ({ useTranscriptGaps: (enabled: boolean) => useTranscriptGaps(enabled) as unknown }))

const { MemberInterventiiTab } = await import('./member-interventii-tab')

const member = {
  memberId: 'm-1',
  firstName: 'Ion',
  lastName: 'Popescu',
  chamber: 'camera',
  groupName: 'Grup',
} as unknown as ParliamentMember

function speech(
  overrides: Partial<ParliamentMemberSpeech> & { speechKey: string },
): ParliamentMemberSpeech {
  return {
    spokenAt: '2026-05-13',
    chamber: 'camera_deputatilor',
    summary: `Rezumatul ${overrides.speechKey}.`,
    isCanonical: false,
    ...overrides,
  }
}

const idle = {
  data: undefined,
  isLoading: false,
  isPending: false,
  isError: false,
  isFetchNextPageError: false,
  isRefetching: false,
  error: null,
  refetch: vi.fn(),
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
}

function mockSpeeches(speeches: ParliamentMemberSpeech[]) {
  useParliamentMemberSpeeches.mockReturnValue({
    ...idle,
    data: { pages: [{ speeches, total: speeches.length }] },
  })
}

beforeEach(() => {
  auth.value = auth.signedIn
  navigate.mockClear()
  useTranscriptGaps.mockReset().mockReturnValue([])
  useParliamentMemberSpeeches.mockReturnValue(idle)
  useParliamentMemberSpeechActivity.mockReturnValue({
    ...idle,
    data: { availableYears: [2026], days: [] },
  })
})

describe("member interventions — where the chamber's transcripts stop", () => {
  const gap = { chamber: 'senat', lastSitting: '2026-11-16', lastVote: '2026-12-21' }
  const senator = { ...member, chamber: 'senat', isCurrent: true } as ParliamentMember
  // As the hook does (`use-transcript-gaps.test.tsx`): it answers nothing unless it is enabled.
  beforeEach(() => useTranscriptGaps.mockImplementation((enabled: boolean) => (enabled ? [gap] : [])))

  it('is said over the interventions of a senator in office', () => {
    render(<MemberInterventiiTab member={senator} search={{}} />)
    expect(screen.getByText(/Cea mai nouă stenogramă a Senatului/u)).toHaveTextContent(/Senatul a votat și după aceea/u)
  })

  it('is left out for a deputy, a seat that has ended, a period that ends before, and the joint sittings', () => {
    render(<MemberInterventiiTab member={{ ...senator, chamber: 'camera' }} search={{}} />)
    render(<MemberInterventiiTab member={{ ...senator, isCurrent: false }} search={{}} />)
    render(<MemberInterventiiTab member={senator} search={{ to: '2026-10-31' }} />)
    render(<MemberInterventiiTab member={senator} search={{ session: 'comun' }} />)
    expect(screen.queryByText(/Cea mai nouă stenogramă/u)).not.toBeInTheDocument()
  })
})

describe('member interventions — grouped by sitting', () => {
  it('collapses several turns from one sitting into one section', () => {
    mockSpeeches([
      speech({ speechKey: 'a', isCanonical: true, sessionKey: 'canon:s1' }),
      speech({ speechKey: 'b', isCanonical: true, sessionKey: 'canon:s1' }),
      speech({
        speechKey: 'c',
        isCanonical: true,
        sessionKey: 'canon:s2',
        spokenAt: '2026-05-11',
      }),
    ])

    render(<MemberInterventiiTab member={member} search={{}} />)

    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings).toHaveLength(2)
    // Dates are locale-aware (the test locale is `en`), never hardcoded ro-RO.
    expect(headings[0]).toHaveTextContent('May 13, 2026')
    expect(headings[1]).toHaveTextContent('May 11, 2026')
    expect(headings[0]).toHaveTextContent('Camera Deputaților')
  })

  it('links a PROVEN sitting to its full transcript', () => {
    mockSpeeches([
      speech({ speechKey: 'a', isCanonical: true, sessionKey: 'canon:s1' }),
    ])
    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(
      screen.getByRole('link', { name: /Stenograma completă a ședinței/ }),
    ).toHaveAttribute('href', '/parlament/stenograme/sedinte/canon:s1?lang=en')
  })

  it('offers NO sitting link for a date-grouped (unproven) bucket', () => {
    // Same day + same chamber is almost always the same sitting — but "almost
    // always" is not a link.
    mockSpeeches([speech({ speechKey: 'a' }), speech({ speechKey: 'b' })])
    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
    expect(
      screen.queryByRole('link', { name: /Stenograma completă a ședinței/ }),
    ).toBeNull()
  })

  it('links every canonical contribution to its HIGHLIGHTED position', () => {
    mockSpeeches([
      speech({ speechKey: 'canon:sp:7', isCanonical: true, sessionKey: 'canon:s1' }),
    ])
    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(
      screen.getByRole('link', {
        name: /Vezi în stenograma completă a ședinței/,
      }),
    ).toHaveAttribute(
      'href',
      '/parlament/stenograme/sedinte/canon:s1?interventie=canon%3Asp%3A7&lang=en',
    )
  })

  it('drops the repeated per-card date under a sitting heading', () => {
    mockSpeeches([
      speech({ speechKey: 'a', isCanonical: true, sessionKey: 'canon:s1' }),
    ])
    render(<MemberInterventiiTab member={member} search={{}} />)

    const heading = screen.getAllByRole('heading', { level: 3 })[0]!
    expect(heading).toHaveTextContent('May 13, 2026')
    // The card itself no longer repeats it.
    const card = screen.getByText(/Rezumatul a\./).closest('article')!
    expect(within(card).queryByText(/13 mai 2026|May 13, 2026/)).toBeNull()
  })
})

describe('member interventions — toolbar and states', () => {
  it('puts free-text search in the TOOLBAR, not only in the sheet', () => {
    mockSpeeches([speech({ speechKey: 'a' })])
    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(
      screen.getByRole('searchbox', {
        name: /Caută în intervențiile parlamentarului/,
      }),
    ).toBeInTheDocument()
  })

  it('keeps the heatmap as an OPTIONAL, collapsed activity section', () => {
    mockSpeeches([speech({ speechKey: 'a' })])
    const { container } = render(
      <MemberInterventiiTab member={member} search={{}} />,
    )
    const details = container.querySelector('details')!
    expect(details.open).toBe(false)
    expect(details).toHaveTextContent(/Activitatea în plen pe zile/)
  })

  it('a calendar that failed to load is not a year without speeches', () => {
    mockSpeeches([speech({ speechKey: 'a' })])
    for (const state of [{ isError: true, error: new Error('boom') }, { data: null }]) {
      useParliamentMemberSpeechActivity.mockReturnValue({ ...idle, ...state })
      const { unmount } = render(<MemberInterventiiTab member={member} search={{}} />)
      expect(screen.getByText('Activitatea pe zile nu a putut fi încărcată.')).toBeInTheDocument()
      expect(screen.queryByText(/Nicio intervenție în plen în/u)).not.toBeInTheDocument()
      unmount()
    }
    // Paused, with no connection: a wait.
    useParliamentMemberSpeechActivity.mockReturnValue({ ...idle, isPending: true })
    render(<MemberInterventiiTab member={member} search={{}} />)
    expect(screen.queryByText(/Nicio intervenție în plen în|nu a putut fi încărcată/u)).not.toBeInTheDocument()
  })

  it('reuses the shared availability/provenance failure language', () => {
    useParliamentMemberSpeeches.mockReturnValue({
      ...idle,
      isError: true,
      error: new GraphQLRequestError('GraphQL request failed: fetch failed'),
    })
    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(screen.getByText(/Nu am putut contacta serverul/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reîncearcă/ })).toBeInTheDocument()
  })

  it('gives each of its two search fields a label of its own', () => {
    mockSpeeches([speech({ speechKey: 'a' })])
    render(<MemberInterventiiTab member={member} search={{}} />)
    fireEvent.click(screen.getByRole('button', { name: /Filtre/u }))

    const inPanel = within(screen.getByRole('dialog')).getByLabelText('Căutare în intervenții')
    expect(document.querySelectorAll(`[id="${inPanel.id}"]`)).toHaveLength(1)
  })

  it('shows a layout-matching skeleton while the first read is running or paused', () => {
    // Paused (no connection): pending, though nothing is loading. It is not a member without speeches.
    useParliamentMemberSpeeches.mockReturnValue({ ...idle, isPending: true })
    render(<MemberInterventiiTab member={member} search={{}} />)
    expect(screen.getByLabelText('Se încarcă intervențiile')).toBeInTheDocument()
  })

  it('does not invent bill or vote links it has no stored relationship for', () => {
    mockSpeeches([
      speech({ speechKey: 'a', isCanonical: true, sessionKey: 'canon:s1' }),
    ])
    render(<MemberInterventiiTab member={member} search={{}} />)

    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toMatch(
        /\/parlament\/(proiecte|voturi)\//,
      )
    }
  })
})

describe('member interventions — an anonymous visitor reads the first page only', () => {
  const firstPage = {
    ...idle,
    data: {
      pages: [{ speeches: [speech({ speechKey: 'a' })], total: 80 }],
    },
    hasNextPage: true,
  }

  it('puts the sign-in control where "load more" was, keeping the interventions', () => {
    auth.value = auth.anonymous
    useParliamentMemberSpeeches.mockReturnValue(firstPage)

    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(screen.getByText('Rezumatul a.')).toBeInTheDocument()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Încarcă mai multe intervenții' }),
    ).toBeNull()
  })

  it('keeps the interventions when the API refuses the next page, never the failure notice', () => {
    auth.value = auth.anonymous
    useParliamentMemberSpeeches.mockReturnValue({
      ...firstPage,
      isError: true,
      error: new GraphQLRequestError('refused', {
        graphQLErrors: [
          { message: 'sign in', extensions: { code: 'AUTH_REQUIRED' } },
        ],
      }),
    })

    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(screen.getByText('Rezumatul a.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
    expect(
      screen.getByRole('button', {
        name: 'Autentifică-te pentru a vedea mai mult',
      }),
    ).toBeInTheDocument()
  })

  it('keeps the interventions when a later page fails, and its retry asks for that page', () => {
    const fetchNextPage = vi.fn()
    const refetch = vi.fn()
    useParliamentMemberSpeeches.mockReturnValue({
      ...firstPage,
      isError: true,
      isFetchNextPageError: true,
      error: new GraphQLRequestError('GraphQL request failed: fetch failed'),
      fetchNextPage,
      refetch,
    })

    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(screen.getByText('Rezumatul a.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Următoarele rânduri nu s-au încărcat; cele de mai sus rămân.')
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)
    expect(refetch).not.toHaveBeenCalled()
  })

  it('lets a signed-in visitor load more', () => {
    useParliamentMemberSpeeches.mockReturnValue(firstPage)

    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(
      screen.getByRole('button', { name: 'Încarcă mai multe intervenții' }),
    ).toBeEnabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })
})

describe('member interventions — count line', () => {
  it.each([
    [1, 'Afișate 1 din 1 intervenție'],
    [12, 'Afișate 1 din 12 intervenții'],
    [61, 'Afișate 1 din 61 de intervenții'],
    [110, 'Afișate 1 din 110 intervenții'],
  ])('agrees with a total of %i', (total, line) => {
    useParliamentMemberSpeeches.mockReturnValue({
      ...idle,
      data: { pages: [{ speeches: [speech({ speechKey: 'a' })], total }] },
    })

    render(<MemberInterventiiTab member={member} search={{}} />)

    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === line)).toBeInTheDocument()
  })
})
