import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
const notFoundMock = vi.fn(() => notFoundError)
const redirectMock = vi.fn((options: Record<string, unknown>) => ({ redirect: options }))
const getChartAnalyticsMock = vi.fn()
const graphqlQueryMock = vi.fn()

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  // The search codec's own functions stay real.
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
  redirect: redirectMock,
}))

vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: getChartAnalyticsMock }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: graphqlQueryMock }))

type LoaderData = {
  readonly cuis: readonly string[]
  readonly tooMany: boolean
  readonly serverRead: 'complete' | 'partial'
  readonly memberCount: number | undefined
}

type GroupRoute = {
  readonly beforeLoad: (input: {
    readonly params: { readonly cuis: string }
    readonly location: { readonly search: Record<string, unknown>; readonly hash: string }
  }) => void
  readonly loader: (input: {
    readonly context: { readonly queryClient: QueryClient }
    readonly params: { readonly cuis: string }
    readonly location: { readonly search: Record<string, unknown> }
  }) => Promise<LoaderData>
  readonly head: (input: {
    readonly match: {
      readonly loaderData?: LoaderData
      readonly search: Record<string, unknown>
      readonly context: { readonly locale: 'ro' | 'en'; readonly siteUrl?: string }
    }
  }) => { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[]; readonly scripts?: readonly unknown[] }
}

async function importRoute(): Promise<GroupRoute> {
  const { Route } = await import('./entities.group.$cuis')
  return Route as unknown as GroupRoute
}

/** Runs `body` with `globalThis.window` removed, as `-companies.$cui` does for the server's branch. */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const IDENTITIES = {
  referencePublicEntities: {
    edges: [
      { node: { cui: '4267117', name: 'MUNICIPIUL BUCURESTI', isUat: true, category: 'uat_municipality', territorialSirutaCode: '179132' } },
      { node: { cui: '4505359', name: 'SECTORUL 1', isUat: true, category: 'uat_sector', territorialSirutaCode: '179141' } },
    ],
  },
}

/** The reads of who the members are; the other GraphQL read is the newest whole year. */
const identityReads = () => graphqlQueryMock.mock.calls.filter(([query]) => String(query).includes('EntityGroupIdentity'))

const series = (seriesId: string) => ({
  seriesId,
  xAxis: { name: 'Period', type: 'STRING', unit: 'YEAR' },
  yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
  data: [{ x: '2025', y: 1 }],
})

describe('/entities/group/$cuis address', () => {
  beforeEach(() => {
    vi.resetModules()
    notFoundMock.mockClear()
    redirectMock.mockClear()
  })

  it('moves a single CUI to its entity page with a 301, keeping search and hash', async () => {
    const { beforeLoad } = await importRoute()
    const search = { year: 2024 }

    expect(() => beforeLoad({ params: { cuis: '4267117' }, location: { search, hash: 'grafic' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith(expect.objectContaining({ to: '/entities/$cui', params: { cui: '4267117' }, search, hash: 'grafic', statusCode: 301 }))
  })

  it('moves one CUI with a malformed part to its entity page in one hop', async () => {
    const { beforeLoad } = await importRoute()

    expect(() => beforeLoad({ params: { cuis: '4267117-abc' }, location: { search: {}, hash: '' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledTimes(1)
    expect(redirectMock).toHaveBeenCalledWith(expect.objectContaining({ to: '/entities/$cui', params: { cui: '4267117' }, statusCode: 301 }))
  })

  it('moves another spelling to the sorted address with a 301, keeping search', async () => {
    const { beforeLoad } = await importRoute()
    const search = { name: 'Zona', year: 2024 }

    expect(() => beforeLoad({ params: { cuis: '4505359-4267117' }, location: { search, hash: '' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/entities/group/$cuis', params: { cuis: '4267117-4505359' }, search, hash: '', statusCode: 301 }),
    )
  })

  it('answers 404 when the address holds no CUI', async () => {
    const { beforeLoad } = await importRoute()

    expect(() => beforeLoad({ params: { cuis: 'abc' }, location: { search: {}, hash: '' } })).toThrow(notFoundError)
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('lets the canonical address through', async () => {
    const { beforeLoad } = await importRoute()

    expect(() => beforeLoad({ params: { cuis: '4267117-4505359' }, location: { search: {}, hash: '' } })).not.toThrow()
    expect(redirectMock).not.toHaveBeenCalled()
    expect(notFoundMock).not.toHaveBeenCalled()
  })
})

describe('/entities/group/$cuis loader', () => {
  beforeEach(() => {
    vi.resetModules()
    getChartAnalyticsMock.mockReset()
    graphqlQueryMock.mockReset()
  })

  afterEach(() => {
    // A failed assertion must not leave the short deadline to later cases.
    vi.doUnmock('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline')
  })

  it('reads nothing for more than 100 CUIs', async () => {
    const route = await importRoute()
    const queryClient = new QueryClient()
    const cuis = Array.from({ length: 101 }, (_, index) => String(1_000_001 + index)).join('-')

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis }, location: { search: {} } }))

    expect(data).toMatchObject({ tooMany: true, serverRead: 'complete' })
    expect(data.cuis).toHaveLength(101)
    expect(queryClient.getQueryCache().getAll()).toEqual([])
    expect(graphqlQueryMock).not.toHaveBeenCalled()
    expect(getChartAnalyticsMock).not.toHaveBeenCalled()
  })

  it('serves what it has when the key figures pass the deadline, and never throws', async () => {
    vi.doMock('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline')>()
      return { ...actual, createEntityPageSsrDeadline: () => ({ deadlineMs: 50, startedAt: Date.now(), now: Date.now }) }
    })
    graphqlQueryMock.mockResolvedValue(IDENTITIES)
    getChartAnalyticsMock.mockReturnValue(new Promise(() => undefined))
    const route = await importRoute()
    const queryClient = new QueryClient()
    // The loader's modules, loaded before the clock starts: their first import is not the deadline's to measure.
    await Promise.all([
      import('@/features/entity-groups/api/group-queries'),
      import('@/features/challenges/components/analysis/challenge-entity-analysis-queries'),
      import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'),
    ])

    const startedAt = Date.now()
    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search: {} } }))

    // The identity arrived: its count stands, though the key figures are the browser's to read.
    expect(data).toEqual({ cuis: ['4267117', '4505359'], tooMany: false, serverRead: 'partial', memberCount: 2 })
    expect(Date.now() - startedAt).toBeLessThan(1_000)
    // The late read leaves the server's cache, so the response carries nothing half-read and the browser reads again.
    expect(queryClient.getQueryCache().findAll({ queryKey: ['entity-group', 'series'] })).toEqual([])
  })

  it('reads no key figures when the identity read fails, and never throws', async () => {
    graphqlQueryMock.mockRejectedValue(new Error('API down'))
    getChartAnalyticsMock.mockResolvedValue([series('income'), series('expense')])
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search: {} } }))

    expect(data).toMatchObject({ serverRead: 'partial', memberCount: undefined })
    // The members are not known, so no list is: the browser reads both.
    expect(getChartAnalyticsMock).not.toHaveBeenCalled()
    expect(queryClient.getQueryCache().getAll()).toEqual([])
  })

  it('reads the key figures for the confirmed members only, under the key the page builds for them', async () => {
    // The identity knows two of the three codes: the third is left out of every read.
    graphqlQueryMock.mockResolvedValue(IDENTITIES)
    getChartAnalyticsMock.mockResolvedValue([series('income'), series('expense')])
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359-999999991' }, location: { search: {} } }))

    expect(data).toMatchObject({ serverRead: 'complete', memberCount: 2 })
    expect(getChartAnalyticsMock).toHaveBeenCalledTimes(1)
    const [inputs] = getChartAnalyticsMock.mock.calls[0] as [readonly { readonly filter: { readonly entity_cuis: readonly string[] } }[]]
    for (const { filter } of inputs) expect(filter.entity_cuis).toEqual(['4267117', '4505359'])
    const { groupMemberCuis, groupSeriesQueryOptions, parseGroupIdentities } = await import('@/features/entity-groups/api/group-queries')
    const { buildChallengeEntityAnalysisTrendPeriod } = await import('@/features/challenges/components/analysis/challenge-entity-analysis-queries')
    const members = groupMemberCuis(parseGroupIdentities(IDENTITIES), ['4267117', '4505359', '999999991'])
    expect(members).toEqual(['4267117', '4505359'])
    const trend = buildChallengeEntityAnalysisTrendPeriod({ periodType: 'YEAR', selectedYear: 2025 })
    expect(queryClient.getQueryData(groupSeriesQueryOptions({ cuis: members, reportType: 'PRINCIPAL_AGGREGATED', measure: 'total' }, trend).queryKey)).toBeDefined()
  })

  it('sends the newest whole year with the page, so the server marks a partial year as the browser does', async () => {
    graphqlQueryMock.mockImplementation(async (query: string) => (query.includes('budgetAsOf') ? { budgetAsOf: { latestCompleteYear: 2025 } } : IDENTITIES))
    getChartAnalyticsMock.mockResolvedValue([series('income'), series('expense')])
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search: {} } }))

    expect(data.serverRead).toBe('complete')
    const { latestCompleteYearQueryOptions } = await import('@/lib/api/budget-as-of')
    expect(queryClient.getQueryData(latestCompleteYearQueryOptions().queryKey)).toBe(2025)
  })

  it('keeps the key figures when only the newest whole year fails, and leaves that year to the browser', async () => {
    graphqlQueryMock.mockImplementation(async (query: string) => {
      if (query.includes('budgetAsOf')) throw new Error('API down')
      return IDENTITIES
    })
    getChartAnalyticsMock.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      return [series('income'), series('expense')]
    })
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search: {} } }))

    expect(data).toMatchObject({ serverRead: 'partial', memberCount: 2 })
    const { latestCompleteYearQueryOptions } = await import('@/lib/api/budget-as-of')
    expect(queryClient.getQueryState(latestCompleteYearQueryOptions().queryKey)).toBeUndefined()
    expect(queryClient.getQueryCache().findAll({ queryKey: ['entity-group', 'series'] })[0]?.state.status).toBe('success')
  })

  it('reads no key figures when fewer than two members are confirmed, and counts the one', async () => {
    graphqlQueryMock.mockResolvedValue({ referencePublicEntities: { edges: IDENTITIES.referencePublicEntities.edges.slice(0, 1) } })
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-999999991' }, location: { search: {} } }))

    expect(data).toMatchObject({ serverRead: 'complete', memberCount: 1 })
    expect(getChartAnalyticsMock).not.toHaveBeenCalled()
  })

  it('prefetches the identity and the requested period under the keys the page reads', async () => {
    graphqlQueryMock.mockResolvedValue(IDENTITIES)
    getChartAnalyticsMock.mockResolvedValue([series('income'), series('expense')])
    const route = await importRoute()
    const queryClient = new QueryClient()
    const search = { period: 'QUARTER', quarter: 'Q2', year: 2025, report_type: 'DETAILED' }

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search } }))

    expect(data.serverRead).toBe('complete')
    const { groupIdentityQueryOptions, groupSeriesQueryOptions } = await import('@/features/entity-groups/api/group-queries')
    const { buildChallengeEntityAnalysisTrendPeriod } = await import('@/features/challenges/components/analysis/challenge-entity-analysis-queries')
    const cuis = ['4267117', '4505359']
    const trend = buildChallengeEntityAnalysisTrendPeriod({ periodType: 'QUARTER', selectedYear: 2025 })
    expect(queryClient.getQueryData(groupIdentityQueryOptions(cuis).queryKey)).toHaveLength(2)
    expect(queryClient.getQueryData(groupSeriesQueryOptions({ cuis, reportType: 'DETAILED', measure: 'total' }, trend).queryKey)).toBeDefined()
  })

  it('never blocks a client-side navigation: the identity, then the members’ key figures, in the background', async () => {
    let answerIdentity: (value: unknown) => void = () => undefined
    graphqlQueryMock.mockReturnValue(new Promise((resolve) => (answerIdentity = resolve)))
    getChartAnalyticsMock.mockReturnValue(new Promise(() => undefined))
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359-999999991' }, location: { search: {} } })

    // Returned before the identity arrived: no count yet.
    expect(data).toMatchObject({ tooMany: false, serverRead: 'complete', memberCount: undefined })
    await vi.waitFor(() => expect(identityReads()).toHaveLength(1))
    expect(getChartAnalyticsMock).not.toHaveBeenCalled()
    answerIdentity(IDENTITIES)
    // The page reads the same options and joins them.
    await vi.waitFor(() => expect(getChartAnalyticsMock).toHaveBeenCalledTimes(1))
    const [inputs] = getChartAnalyticsMock.mock.calls[0] as [readonly { readonly filter: { readonly entity_cuis: readonly string[] } }[]]
    for (const { filter } of inputs) expect(filter.entity_cuis).toEqual(['4267117', '4505359'])
  })

  it('counts the members from the cache on a client-side navigation that has the identity', async () => {
    getChartAnalyticsMock.mockReturnValue(new Promise(() => undefined))
    const route = await importRoute()
    const queryClient = new QueryClient()
    const { groupIdentityQueryOptions, parseGroupIdentities } = await import('@/features/entity-groups/api/group-queries')
    queryClient.setQueryData(groupIdentityQueryOptions(['4267117', '4505359', '999999991']).queryKey, parseGroupIdentities(IDENTITIES))

    const data = await route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359-999999991' }, location: { search: {} } })

    expect(data).toMatchObject({ serverRead: 'complete', memberCount: 2 })
    expect(identityReads()).toEqual([])
    await vi.waitFor(() => expect(getChartAnalyticsMock).toHaveBeenCalledTimes(1))
  })
})

describe('/entities/group/$cuis head', () => {
  const loaderData: LoaderData = { cuis: ['4267117', '4505359'], tooMany: false, serverRead: 'complete', memberCount: 2 }
  const titleOf = (head: ReturnType<GroupRoute['head']>) => head.meta?.find((entry) => 'title' in entry)?.title
  const contentOf = (head: ReturnType<GroupRoute['head']>, name: string) => head.meta?.find((entry) => entry.name === name)?.content

  it('keeps the page out of the index, with the normalised address as its canonical', async () => {
    const route = await importRoute()

    const head = route.head({ match: { loaderData, search: {}, context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } } })

    expect(contentOf(head, 'robots')).toBe('noindex,follow')
    expect(head.links?.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/entities/group/4267117-4505359' }])
    expect(head.meta?.find((entry) => 'title' in entry)?.title).toBe('Grup de 2 instituții publice — Transparenta.eu')
    expect(contentOf(head, 'description')).toBe('Bugetul însumat al unui grup de 2 instituții publice: venituri, cheltuieli și instituțiile din grup.')
    expect(head.scripts ?? []).toEqual([])
  })

  it('counts the members with „de" from twenty up', async () => {
    const route = await importRoute()
    const cuis = Array.from({ length: 25 }, (_, index) => String(4_000_001 + index))

    const head = route.head({ match: { loaderData: { ...loaderData, cuis, memberCount: 25 }, search: {}, context: { locale: 'ro' } } })

    expect(contentOf(head, 'description')).toBe('Bugetul însumat al unui grup de 25 de instituții publice: venituri, cheltuieli și instituțiile din grup.')
  })

  const WITHOUT_COUNT = 'Bugetul însumat al unui grup de instituții publice: venituri, cheltuieli și instituțiile din grup.'

  it('counts the confirmed members when the identity was read, and no code before that', async () => {
    const route = await importRoute()
    const cuis = ['4267117', '4505359', '999999991']

    const known = route.head({ match: { loaderData: { ...loaderData, cuis, memberCount: 2 }, search: {}, context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } } })
    expect(titleOf(known)).toBe('Grup de 2 instituții publice — Transparenta.eu')
    expect(contentOf(known, 'description')).toBe('Bugetul însumat al unui grup de 2 instituții publice: venituri, cheltuieli și instituțiile din grup.')
    // The canonical stays the address's own.
    expect(known.links?.find((link) => link.rel === 'canonical')?.href).toBe('https://transparenta.eu/entities/group/4267117-4505359-999999991')

    // A late identity: one of the three codes may be no institution, so nothing is counted.
    const unknown = route.head({ match: { loaderData: { ...loaderData, cuis, memberCount: undefined }, search: {}, context: { locale: 'ro' } } })
    expect(titleOf(unknown)).toBe('Grup de instituții publice — Transparenta.eu')
    expect(contentOf(unknown, 'description')).toBe(WITHOUT_COUNT)
  })

  it('gives no count when no code is a known institution', async () => {
    const route = await importRoute()

    const none = route.head({ match: { loaderData: { ...loaderData, memberCount: 0 }, search: {}, context: { locale: 'ro' } } })

    expect(titleOf(none)).toBe('Grup de instituții publice — Transparenta.eu')
    expect(contentOf(none, 'description')).toBe(WITHOUT_COUNT)
  })

  it('counts the address’s codes over the cap, as the page’s own title does', async () => {
    const route = await importRoute()
    const cuis = Array.from({ length: 101 }, (_, index) => String(1_000_001 + index))

    const head = route.head({ match: { loaderData: { ...loaderData, cuis, tooMany: true, memberCount: undefined }, search: {}, context: { locale: 'ro' } } })

    expect(titleOf(head)).toBe('Grup de 101 instituții publice — Transparenta.eu')
    expect(contentOf(head, 'description')).toBe('Bugetul însumat al unui grup de 101 instituții publice: venituri, cheltuieli și instituțiile din grup.')
  })

  it('names the page from ?name= as plain text', async () => {
    const route = await importRoute()

    const head = route.head({ match: { loaderData, search: { name: '<b>Zona</b>' }, context: { locale: 'ro' } } })

    expect(head.meta?.find((entry) => 'title' in entry)?.title).toBe('<b>Zona</b> — Transparenta.eu')
  })

  it.each([
    ['?name=2e3', '2e3 — Transparenta.eu'],
    // A list is no name: the automatic title.
    ['?name=[1]', 'Grup de 2 instituții publice — Transparenta.eu'],
  ])('titles a page opened at %s „%s"', async (address, title) => {
    const route = await importRoute()
    const { parseAppSearch } = await import('@/lib/router-search-codec')
    const { groupSearchSchema } = await import('@/features/entity-groups/lib/group-search')

    const head = route.head({ match: { loaderData, search: groupSearchSchema.parse(parseAppSearch(address)), context: { locale: 'ro' } } })

    expect(titleOf(head)).toBe(title)
  })

  it('adds no head to a not-found match', async () => {
    const route = await importRoute()

    expect(route.head({ match: { search: {}, context: { locale: 'ro' } } })).toEqual({})
  })
})
