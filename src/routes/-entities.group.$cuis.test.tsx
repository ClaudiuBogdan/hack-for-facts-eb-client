import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
const notFoundMock = vi.fn(() => notFoundError)
const redirectMock = vi.fn((options: Record<string, unknown>) => ({ redirect: options }))
const getChartAnalyticsMock = vi.fn()
const graphqlQueryMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
  redirect: redirectMock,
}))

// The request's origin lives in a request; here it is a stand-in.
vi.mock('@/lib/ssr/page-response', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ssr/page-response')>()),
  readRequestOrigin: async () => 'https://transparenta.eu',
}))

vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: getChartAnalyticsMock }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: graphqlQueryMock }))

type LoaderData = {
  readonly cuis: readonly string[]
  readonly tooMany: boolean
  readonly requestSiteUrl: string | undefined
  readonly serverRead: 'complete' | 'partial'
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
      readonly context: { readonly locale: 'ro' | 'en' }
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

    expect(data).toMatchObject({ tooMany: true, serverRead: 'complete', requestSiteUrl: 'https://transparenta.eu' })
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

    expect(data).toEqual({ cuis: ['4267117', '4505359'], tooMany: false, requestSiteUrl: 'https://transparenta.eu', serverRead: 'partial' })
    expect(Date.now() - startedAt).toBeLessThan(1_000)
    // The late read leaves the server's cache, so the response carries nothing half-read and the browser reads again.
    expect(queryClient.getQueryCache().findAll({ queryKey: ['entity-group', 'series'] })).toEqual([])
  })

  it('serves what it has when a read fails, and never throws', async () => {
    graphqlQueryMock.mockRejectedValue(new Error('API down'))
    getChartAnalyticsMock.mockResolvedValue([series('income'), series('expense')])
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search: {} } }))

    expect(data.serverRead).toBe('partial')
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

  it('never blocks a client-side navigation', async () => {
    graphqlQueryMock.mockReturnValue(new Promise(() => undefined))
    getChartAnalyticsMock.mockReturnValue(new Promise(() => undefined))
    const route = await importRoute()
    const queryClient = new QueryClient()

    const data = await route.loader({ context: { queryClient }, params: { cuis: '4267117-4505359' }, location: { search: {} } })

    expect(data).toMatchObject({ tooMany: false, serverRead: 'complete' })
    // Both reads were started; the page reads the same options and joins them.
    await vi.waitFor(() => {
      expect(graphqlQueryMock).toHaveBeenCalledTimes(1)
      expect(getChartAnalyticsMock).toHaveBeenCalledTimes(1)
    })
  })
})

describe('/entities/group/$cuis head', () => {
  const loaderData: LoaderData = { cuis: ['4267117', '4505359'], tooMany: false, requestSiteUrl: 'https://transparenta.eu', serverRead: 'complete' }
  const contentOf = (head: ReturnType<GroupRoute['head']>, name: string) => head.meta?.find((entry) => entry.name === name)?.content

  it('keeps the page out of the index, with the normalised address as its canonical', async () => {
    const route = await importRoute()

    const head = route.head({ match: { loaderData, search: {}, context: { locale: 'ro' } } })

    expect(contentOf(head, 'robots')).toBe('noindex,follow')
    expect(head.links?.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/entities/group/4267117-4505359' }])
    expect(head.meta?.find((entry) => 'title' in entry)?.title).toBe('Grup de 2 instituții publice — Transparenta.eu')
    expect(contentOf(head, 'description')).toBe('Bugetul însumat al unui grup de 2 instituții publice: venituri, cheltuieli și instituțiile din grup.')
    expect(head.scripts ?? []).toEqual([])
  })

  it('counts the members with „de" from twenty up', async () => {
    const route = await importRoute()
    const cuis = Array.from({ length: 25 }, (_, index) => String(4_000_001 + index))

    const head = route.head({ match: { loaderData: { ...loaderData, cuis }, search: {}, context: { locale: 'ro' } } })

    expect(contentOf(head, 'description')).toBe('Bugetul însumat al unui grup de 25 de instituții publice: venituri, cheltuieli și instituțiile din grup.')
  })

  it('names the page from ?name= as plain text', async () => {
    const route = await importRoute()

    const head = route.head({ match: { loaderData, search: { name: '<b>Zona</b>' }, context: { locale: 'ro' } } })

    expect(head.meta?.find((entry) => 'title' in entry)?.title).toBe('<b>Zona</b> — Transparenta.eu')
  })

  it('adds no head to a not-found match', async () => {
    const route = await importRoute()

    expect(route.head({ match: { search: {}, context: { locale: 'ro' } } })).toEqual({})
  })
})
