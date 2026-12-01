import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import { CompanyLitigationCases, CompanyLitigationSummary } from './company-litigation'

// The visitor, for the paging rule: no provider (null) reads on as before.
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

const cases = vi.hoisted(() => ({
  current: {
    isPending: false,
    isError: false,
    hasNextPage: true,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
    data: {
      pages: [
        {
          cases: [
            { caseId: '1', institutionCode: 'TribunalulBUCURESTI', caseNumber: '33517/3/2021/a85', category: 'Faliment', sourceOpenedAt: '2025-02-18' },
            { caseId: '2', institutionCode: 'JudecatoriaSECTORUL4BUCURESTI', caseNumber: '100/4/2024', category: null, sourceOpenedAt: null },
          ],
          endCursor: 'next',
          hasNextPage: true,
        },
      ],
    },
  },
}))
vi.mock('../hooks/use-company-litigation', () => ({ useCompanyLitigationCases: () => cases.current }))
// A row opens its case page; the address is the router's to build.
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params, className }: { readonly children: ReactNode; readonly params: { readonly code: string; readonly _splat: string }; readonly className?: string }) => (
    <a href={`/justice/cases/${params.code}/${params._splat}`} className={className}>
      {children}
    </a>
  ),
}))

describe('CompanyLitigationSummary', () => {
  it('says the count is a floor, by level, and names no party', () => {
    render(
      <CompanyLitigationSummary
        litigation={{
          cui: '1',
          caseCount: 13,
          courtLevels: [
            { courtLevel: 'judecatorie', count: 9 },
            { courtLevel: 'tribunal', count: 3 },
          ],
          years: [
            { year: 2026, count: 2 },
            { year: 2023, count: 10 },
          ],
          coverage: 1,
          caveats: [],
        }}
      />,
    )
    expect(screen.getByText('Cel puțin 13 dosare')).toBeInTheDocument()
    // One case the years leave out is said, not dropped; nor is the one no level places.
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Din 2023 până în 2026 · 1 fără dată')).toBeInTheDocument()
    expect(screen.getByText('Judecătorie')).toBeInTheDocument()
    expect(screen.getByText('La o instanță necunoscută')).toBeInTheDocument()
    expect(screen.getByText(/Persoanele din dosare nu sunt numite/)).toBeInTheDocument()
  })
})

describe('CompanyLitigationCases', () => {
  it('lists each case by court name, number and matter, and offers the next page', () => {
    render(<CompanyLitigationCases cui="1" />)
    expect(screen.getByText('Tribunalul București')).toBeInTheDocument()
    expect(screen.getByText('33517/3/2021/a85')).toBeInTheDocument()
    expect(screen.getByText('Faliment')).toBeInTheDocument()
    expect(screen.getByText('Judecătoria Sectorului 4 București')).toBeInTheDocument()
    // Each case opens its page, at its court and number.
    expect(screen.getByText('33517/3/2021/a85').closest('a')?.getAttribute('href')).toBe('/justice/cases/TribunalulBUCURESTI/33517/3/2021/a85')
    // A placeholder or missing date reads as missing.
    expect(screen.getByText('fără dată')).toBeInTheDocument()
    screen.getByRole('button', { name: 'Mai multe dosare' }).click()
    expect(cases.current.fetchNextPage).toHaveBeenCalled()
  })

  it('says when the next page could not be read, and keeps the cases it has', () => {
    cases.current = { ...cases.current, isFetchNextPageError: true }
    render(<CompanyLitigationCases cui="1" />)
    expect(screen.getByText('Tribunalul București')).toBeInTheDocument()
    expect(screen.getByText('Următoarele dosare nu au putut fi citite.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mai multe dosare' })).toBeNull()
  })

  describe('past the first page (owner, 1 December 2026)', () => {
    const base = cases.current
    afterEach(() => {
      cases.current = base
      auth.value = null
    })

    it('offers an anonymous visitor the sign-in control in place of „Mai multe dosare", the cases shown kept', () => {
      cases.current = { ...base, isFetchNextPageError: false }
      auth.value = visitor(true, false)
      render(<CompanyLitigationCases cui="1" />)
      expect(screen.getByText('Tribunalul București')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Mai multe dosare' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument()
    })

    it('offers nothing further until the visitor is known', () => {
      cases.current = { ...base, isFetchNextPageError: false }
      auth.value = visitor(false, false)
      render(<CompanyLitigationCases cui="1" />)
      expect(screen.getByText('Tribunalul București')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Mai multe dosare' })).toBeNull()
      expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
    })

    it('turns a refused next page into the renewal, never a retry, the cases shown kept', () => {
      cases.current = { ...base, isError: true, isFetchNextPageError: true, error: new ApiAuthRequiredError() } as typeof base
      auth.value = visitor(true, true)
      render(<CompanyLitigationCases cui="1" />)
      expect(screen.getByText('Tribunalul București')).toBeInTheDocument()
      expect(screen.queryByText('Următoarele dosare nu au putut fi citite.')).toBeNull()
      expect(screen.getByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    })
  })
})
