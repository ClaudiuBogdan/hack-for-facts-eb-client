import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, renderHook, waitFor } from '@/test/test-utils'
import { QueryClientProvider } from '@tanstack/react-query'
import { EntityAnalyticsAddressContext } from '@/hooks/useEntityAnalyticsFilter'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'

/**
 * The page's ranking under the paging rule (owner, 1 December 2026): the
 * first page is everyone's; a later page the address asks for is read once
 * the visitor is known signed in, and the first page stands in until then
 * (the server render and hydration read it too) or when the API refuses it.
 */

const SIGNED_IN = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user-1' }, signOut: async () => {} }
const ANONYMOUS = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const PENDING = { isEnabled: true, isLoaded: false, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
const api = vi.hoisted(() => ({ refuse: (() => false) as (offset: number) => boolean, offsets: [] as number[] }))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => undefined,
}))

vi.mock('@/lib/api/charts', () => ({
  getChartAnalytics: vi.fn(async () => []),
}))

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

vi.mock('@/lib/api/entity-analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/entity-analytics')>()),
  fetchEntityAnalytics: vi.fn(async ({ offset = 0 }: { readonly offset?: number }) => {
    api.offsets.push(offset)
    if (api.refuse(offset)) throw new ApiAuthRequiredError()
    return { nodes: [row(`r${offset}`)], pageInfo: { totalCount: 300, hasNextPage: true, hasPreviousPage: offset > 0 } }
  }),
}))

const { usePublicInstitutionsPage } = await import('./use-public-institutions-page')

function renderPage(search: Record<string, unknown>) {
  const client = createTestQueryClient()
  const address = { search, change: vi.fn() }
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <EntityAnalyticsAddressContext value={address}>{children}</EntityAnalyticsAddressContext>
    </QueryClientProvider>
  )
  return renderHook(() => usePublicInstitutionsPage({ currency: 'RON', inflationAdjusted: false }), { wrapper })
}

beforeEach(() => {
  auth.value = SIGNED_IN
  api.refuse = () => false
  api.offsets = []
})

describe('usePublicInstitutionsPage and the paging rule', () => {
  it('reads the first page for an anonymous visitor, though the address asks for the third', async () => {
    auth.value = ANONYMOUS
    const { result } = renderPage({ page: 3 })
    await waitFor(() => expect(result.current.ranking.data).toBeDefined())
    expect(result.current.page).toBe(3)
    expect(result.current.selection.page).toBe(1)
    expect(result.current.ranking.data?.nodes[0]?.entity_cui).toBe('r0')
    expect(api.offsets).not.toContain(50)
  })

  it('reads the first page while the visitor is not known yet, as the server did', async () => {
    auth.value = PENDING
    const { result } = renderPage({ page: 3 })
    await waitFor(() => expect(result.current.ranking.data).toBeDefined())
    expect(result.current.selection.page).toBe(1)
    expect(api.offsets).toEqual([0])
  })

  it('reads the page asked for a signed-in visitor', async () => {
    const { result } = renderPage({ page: 3 })
    await waitFor(() => expect(result.current.ranking.data).toBeDefined())
    expect(result.current.selection.page).toBe(3)
    expect(result.current.ranking.data?.nodes[0]?.entity_cui).toBe('r50')
    expect(result.current.rankingRefusal).toBeNull()
  })

  it('shows the first page, with the refusal, when the API refuses the page asked to a session it no longer accepts', async () => {
    api.refuse = (offset) => offset > 0
    const { result } = renderPage({ page: 3 })
    await waitFor(() => expect(result.current.ranking.data?.nodes[0]?.entity_cui).toBe('r0'))
    expect(result.current.selection.page).toBe(1)
    expect(result.current.rankingRefusal).toBeInstanceOf(ApiAuthRequiredError)
    expect(result.current.ranking.isError).toBe(false)
    // Refused once, never retried.
    expect(api.offsets.filter((offset) => offset === 50)).toHaveLength(1)
  })
})
