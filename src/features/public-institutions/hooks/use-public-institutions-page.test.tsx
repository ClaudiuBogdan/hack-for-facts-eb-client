import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, renderHook, waitFor } from '@/test/test-utils'
import { QueryClientProvider } from '@tanstack/react-query'
import { EntityAnalyticsAddressContext } from '@/hooks/useEntityAnalyticsFilter'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'
import { createDefaultExecutionYearReportPeriod, DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'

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
const api = vi.hoisted(() => ({
  refuse: (() => false) as (offset: number) => boolean,
  offsets: [] as number[],
  /** The API's newest whole year; „fails” refuses the read. */
  wholeYear: 2025 as number | null | 'fails',
  wholeYearReads: 0,
  /** The months with an amount, as the analytics answer them. */
  months: [] as string[],
}))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => undefined,
}))

vi.mock('@/lib/api/charts', () => ({
  getChartAnalytics: vi.fn(async () => [{ data: api.months.map((x) => ({ x, y: 1 })) }]),
}))

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(async (query: string) => {
    if (!query.includes('budgetAsOf')) throw new Error('not mocked')
    api.wholeYearReads += 1
    if (api.wholeYear === 'fails') throw new Error('down')
    return { budgetAsOf: { latestCompleteYear: api.wholeYear } }
  }),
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
const { yearPeriod } = await import('../lib/public-institutions-selection')
const { fetchEntityAnalytics } = await import('@/lib/api/entity-analytics')

function renderPage(search: Record<string, unknown>) {
  const client = createTestQueryClient()
  const address = { search, change: vi.fn() }
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <EntityAnalyticsAddressContext value={address}>{children}</EntityAnalyticsAddressContext>
    </QueryClientProvider>
  )
  return { ...renderHook(() => usePublicInstitutionsPage({ currency: 'RON', inflationAdjusted: false }), { wrapper }), client }
}

beforeEach(() => {
  auth.value = SIGNED_IN
  api.refuse = () => false
  api.offsets = []
  api.wholeYear = 2025
  api.wholeYearReads = 0
  api.months = []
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

describe('usePublicInstitutionsPage and a period taken out (ENT-004)', () => {
  it('reads the year the page opens on, and the headline names it: never a sum of all the years', async () => {
    const { result } = renderPage({ filter: { account_category: 'ch' } })
    await waitFor(() => expect(result.current.ranking.data).toBeDefined())
    expect(vi.mocked(fetchEntityAnalytics).mock.lastCall?.[0].filter.report_period).toEqual(createDefaultExecutionYearReportPeriod())
    expect(result.current.selection.year).toBe(DEFAULT_SELECTED_YEAR)
    expect(result.current.sentence).toContain(String(DEFAULT_SELECTED_YEAR))
  })
})

describe('usePublicInstitutionsPage and whether the year is whole', () => {
  afterEach(() => vi.useRealTimers())

  const monthsTo = (last: number) => Array.from({ length: last }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`)
  function renderYear(year: number, today: string) {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(today) })
    const { result, client } = renderPage({ filter: { report_period: yearPeriod(year, year) } })
    expect(result.current.selection.year).toBe(year)
    /** Until the months are read and drawn: before that, `lastMonth` is null for every year. */
    const monthsRead = async () => {
      await waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['public-institutions', 'coverage-months'] }).some((query) => query.state.status === 'success')).toBe(true))
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    }
    return { result, monthsRead }
  }

  // December arrives institution by institution, over hours: its first amounts prove nothing.
  it.each(['2027-01-15T12:00:00Z', '2027-04-15T12:00:00Z'])('does not call 2026 whole while December is only partly loaded, nor names December (%s)', async (today) => {
    api.months = monthsTo(12)
    const { result, monthsRead } = renderYear(2026, today)
    await monthsRead()
    expect(result.current.coverage).toEqual({ year: 2026, status: 'partial', ended: true, lastMonth: null })
  })

  it('names the last month when December has not started', async () => {
    api.months = monthsTo(11)
    const { result } = renderYear(2026, '2027-01-15T12:00:00Z')
    await waitFor(() => expect(result.current.coverage).toEqual({ year: 2026, status: 'partial', ended: true, lastMonth: '2026-11' }))
  })

  it('calls 2026 whole once the API does', async () => {
    api.wholeYear = 2026
    const { result } = renderYear(2026, '2027-01-15T12:00:00Z')
    expect(result.current.coverage).toEqual({ year: 2026, status: 'pending' })
    await waitFor(() => expect(result.current.coverage).toEqual({ year: 2026, status: 'complete' }))
  })

  it.each(['fails', null] as const)('says nothing of 2026 when the API does not answer (%s), and keeps the years before whole without asking', async (answer) => {
    api.wholeYear = answer
    api.months = monthsTo(12)
    const { result } = renderYear(2026, '2027-01-15T12:00:00Z')
    await waitFor(() => expect(result.current.coverage).toEqual({ year: 2026, status: 'unknown' }))
    const reads = api.wholeYearReads
    const { result: older } = renderYear(2025, '2027-01-15T12:00:00Z')
    await waitFor(() => expect(older.current.ranking.data).toBeDefined())
    expect(older.current.coverage).toEqual({ year: 2025, status: 'complete' })
    expect(api.wholeYearReads).toBe(reads)
  })

  it('answers though the ranking fails, so no figure waits for ever', async () => {
    api.refuse = () => true
    const { result } = renderYear(2026, '2027-01-15T12:00:00Z')
    await waitFor(() => expect(result.current.ranking.isError).toBe(true))
    await waitFor(() => expect(result.current.coverage).toEqual({ year: 2026, status: 'partial', ended: true, lastMonth: null }))
  })

  it('reads only the months of a year in progress', async () => {
    api.months = monthsTo(10)
    const { result } = renderYear(2026, '2026-12-26T12:00:00Z')
    await waitFor(() => expect(result.current.coverage).toEqual({ year: 2026, status: 'partial', ended: false, lastMonth: '2026-10' }))
    expect(api.wholeYearReads).toBe(0)
  })
})
