import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import type { CourtSheet } from '../../lib/court-model'
import { JusticeCourtCases } from './justice-court-cases'

// The visitor, for the paging rule (owner, 1 December 2026): no provider (null) reads on as before.
const auth = vi.hoisted(() => ({ value: null as AuthContextValue | null }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
}))
const visitor = (isLoaded: boolean, isSignedIn: boolean): AuthContextValue => ({
  isEnabled: true,
  isLoaded,
  isSignedIn,
  user: isSignedIn ? { id: 'u1' } : null,
  signOut: async () => {},
})

const more = vi.hoisted(() => ({
  enabled: [] as boolean[],
  current: {} as Record<string, unknown>,
}))
vi.mock('../../hooks/use-justice-court', () => ({
  useJusticeCourtMoreCases: (_code: string, _cursor: string | null, enabled: boolean) => {
    more.enabled.push(enabled)
    return more.current
  },
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, className }: { readonly children: ReactNode; readonly className?: string }) => <a className={className}>{children}</a>,
}))

const idle = {
  data: undefined,
  error: null,
  isError: false,
  isFetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  fetchNextPage: vi.fn(),
  refetch: vi.fn(),
}

const sheet = {
  code: 'TribunalulCLUJ',
  level: 'tribunal',
  cases: {
    rows: [
      {
        caseId: 'c1',
        institutionCode: 'TribunalulCLUJ',
        caseNumber: '1/117/2026',
        category: null,
        stageName: null,
        sourceOpenedAt: '2026-01-02',
        latestSourceModifiedAt: '2026-01-03',
      },
    ],
    endCursor: 'cursor-1',
    hasNextPage: true,
  },
} as unknown as CourtSheet

afterEach(() => {
  auth.value = null
  more.current = idle
  more.enabled = []
})

describe('JusticeCourtCases past the sheet’s first page', () => {
  it('reads the next cases for a visitor who may, as before', () => {
    more.current = idle
    render(<JusticeCourtCases sheet={sheet} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mai multe dosare' }))
    expect(more.enabled[more.enabled.length - 1]).toBe(true)
  })

  it('offers an anonymous visitor the sign-in control, and never reads past the sheet', () => {
    more.current = idle
    auth.value = visitor(true, false)
    render(<JusticeCourtCases sheet={sheet} />)
    expect(screen.getByText('1/117/2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mai multe dosare' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument()
    expect(more.enabled.every((enabled) => !enabled)).toBe(true)
  })

  it('offers nothing further until the visitor is known (the server render, hydration)', () => {
    more.current = idle
    auth.value = visitor(false, false)
    render(<JusticeCourtCases sheet={sheet} />)
    expect(screen.queryByRole('button', { name: 'Mai multe dosare' })).toBeNull()
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('turns a refused page into the renewal, never the retry, the cases shown kept', () => {
    more.current = { ...idle, isError: true, error: new ApiAuthRequiredError(), hasNextPage: true }
    auth.value = visitor(true, true)
    render(<JusticeCourtCases sheet={sheet} />)
    expect(screen.getByText('1/117/2026')).toBeInTheDocument()
    expect(screen.queryByText('Următoarele dosare nu au putut fi citite.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
  })
})
