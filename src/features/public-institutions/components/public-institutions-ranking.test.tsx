import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@/test/test-utils'
import { defaultEntityAnalyticsFilter } from '@/lib/entity-analytics-query'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'
import type { PublicInstitutionsState } from '../hooks/use-public-institutions-page'

/**
 * The ranking's foot under the paging rule (owner, 1 December 2026): a later
 * page and the whole list as a file are a signed-in visitor's, and the foot
 * shows one sign-in control in their place.
 */

const SIGNED_IN = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user-1' }, signOut: async () => {} }
const ANONYMOUS = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const PENDING = { isEnabled: true, isLoaded: false, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
const exportRead = vi.hoisted(() => ({ fn: vi.fn() }))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  // The module's own button reads the provider these tests do not mount.
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="/entities">{children}</a>,
}))

vi.mock('@/lib/api/entity-analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/entity-analytics')>()),
  fetchEntityAnalytics: (...args: unknown[]) => exportRead.fn(...args),
}))

const { PublicInstitutionsRanking } = await import('./public-institutions-ranking')

function row(cui: string): EntityAnalyticsDataPoint {
  return {
    entity_cui: cui,
    entity_name: `Instituția ${cui}`,
    entity_type: null,
    county_code: null,
    county_name: null,
    population: null,
    amount: 1,
    total_amount: 1,
    per_capita_amount: null,
  } as unknown as EntityAnalyticsDataPoint
}

const ROWS = [row('1'), row('2'), row('3')]

function state({
  total,
  page = 1,
  shownPage = page,
  rankingRefusal = null,
}: {
  readonly total: number
  readonly page?: number
  readonly shownPage?: number
  readonly rankingRefusal?: unknown
}) {
  return {
    page,
    pageSize: 25,
    locale: 'ro',
    currency: 'RON',
    unit: 'RON',
    perCapita: false,
    coverage: null,
    setPagination: vi.fn(),
    setSorting: vi.fn(),
    selection: {
      filter: defaultEntityAnalyticsFilter,
      rankingFilter: defaultEntityAnalyticsFilter,
      measure: 'total',
      sortBy: 'total_amount',
      sortOrder: 'desc',
      page: shownPage,
      pageSize: 25,
      year: null,
    },
    ranking: {
      data: { nodes: ROWS, pageInfo: { totalCount: total, hasNextPage: total > 25, hasPreviousPage: false } },
      error: null,
      isError: false,
      isFetching: false,
      refetch: vi.fn(),
    },
    rankingRefusal,
  } as unknown as PublicInstitutionsState
}

const signInButtons = () => screen.queryAllByRole('button', { name: /Autentifică-te/u })

beforeEach(() => {
  auth.value = SIGNED_IN
  exportRead.fn = vi.fn()
})

describe('PublicInstitutionsRanking, past the first page', () => {
  it('gives an anonymous visitor one sign-in control in place of the file and the next page', () => {
    auth.value = ANONYMOUS
    render(<PublicInstitutionsRanking page={state({ total: 300 })} />)
    expect(signInButtons().map((button) => button.textContent)).toEqual(['Autentifică-te pentru a vedea mai mult'])
    expect(screen.queryByRole('button', { name: 'CSV' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pagina următoare' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagina anterioară' })).toBeDisabled()
    expect(screen.getByText('Pagina 1 din 12')).toBeInTheDocument()
  })

  it('shows the page read, not the one the address asks for, while a later page is held', () => {
    auth.value = ANONYMOUS
    render(<PublicInstitutionsRanking page={state({ total: 300, page: 3, shownPage: 1 })} />)
    expect(screen.getByText('Pagina 1 din 12')).toBeInTheDocument()
    expect(screen.getByText('1–3 din 300')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagina anterioară' })).toBeDisabled()
  })

  it('gates the file for an anonymous visitor even when every row is on screen, with no next page to offer', () => {
    auth.value = ANONYMOUS
    render(<PublicInstitutionsRanking page={state({ total: 3 })} />)
    expect(screen.queryByRole('button', { name: 'CSV' })).not.toBeInTheDocument()
    expect(signInButtons().map((button) => button.textContent)).toEqual(['Autentifică-te pentru a vedea mai mult'])
    expect(screen.getByText('Pagina 1 din 1')).toBeInTheDocument()
  })

  it('pages and exports as before where no sign-in is configured (no provider)', () => {
    auth.value = null
    render(<PublicInstitutionsRanking page={state({ total: 300 })} />)
    expect(screen.getByRole('button', { name: 'CSV' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeEnabled()
    expect(signInButtons()).toEqual([])
  })

  it('holds the file and the next page while the visitor is not known yet', () => {
    auth.value = PENDING
    render(<PublicInstitutionsRanking page={state({ total: 300 })} />)
    expect(screen.getByRole('button', { name: 'CSV' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(signInButtons()).toEqual([])
  })

  it('pages and exports for a signed-in visitor as before', () => {
    const page = state({ total: 300 })
    render(<PublicInstitutionsRanking page={page} />)
    expect(screen.getByRole('button', { name: 'CSV' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    expect(page.setPagination).toHaveBeenCalledWith(2)
    expect(signInButtons()).toEqual([])
  })

  it('offers to sign in again when the API refused the page asked to a session it no longer accepts', () => {
    render(<PublicInstitutionsRanking page={state({ total: 300, page: 3, shownPage: 1, rankingRefusal: new ApiAuthRequiredError() })} />)
    expect(signInButtons().map((button) => button.textContent)).toEqual(['Autentifică-te din nou pentru a vedea mai mult'])
    expect(screen.getByText('Instituția 1')).toBeInTheDocument()
  })

  it('turns a refused file into the renewal, never into "the file could not be made"', async () => {
    exportRead.fn = vi.fn(async () => {
      throw new ApiAuthRequiredError()
    })
    render(<PublicInstitutionsRanking page={state({ total: 300 })} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'CSV' }))
    })
    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByText(/Fișierul nu a putut fi făcut/u)).not.toBeInTheDocument()
    expect(exportRead.fn).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ limit: 500, offset: 0, forExport: true }))
  })
})
