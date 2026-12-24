import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// The publication a server render was read under (D6): known unless a test says otherwise.
vi.mock('@/features/procurement/api/procurement-da-release-status', () => ({ seededUnder: async (read: () => Promise<object>) => ({ ...(await read()), disclosure: 'v1' }) }))

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundMock = vi.fn(() => new Error('not-found'))
const readForSsrMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
}))

// The global Lingui mock has no `setupI18n`: the request's translator reads a descriptor's source.
vi.mock('@/lib/i18n', () => ({
  translatorFor: () => ({ _: (message: string | { readonly id: string; readonly message?: string }) => (typeof message === 'string' ? message : (message.message ?? message.id)) }),
}))

vi.mock('@/features/procurement/api/procurement-buyer-ssr', () => ({
  readProcurementBuyerForSsr: readForSsrMock,
}))

// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))

// The contract awards' floor the API serves (owner, 1 December 2026): read only for a year before 2019.
const cutoffOutcome = vi.hoisted(() => vi.fn(() => Promise.resolve({ contractFloor: '2018-01-01' as string | null })))
vi.mock('@/features/procurement/api/procurement-cutoff', () => ({ readCutoffOutcome: cutoffOutcome }))

// Stubbed rather than partially mocked: `@/config/env` validates `import.meta.env`
// at import time, and the query-options module pulls it in via the GraphQL client.
vi.mock('@/config/env', () => ({
  env: { VITE_CLERK_PUBLISHABLE_KEY: 'pk_test' },
  getSiteUrl: () => 'https://transparenta.eu',
  getApiBaseUrl: () => 'https://api.example.com',
}))

type QueryOptionsArg = { readonly queryKey: readonly unknown[] }

interface RouteUnderTest {
  readonly params: { readonly parse: (params: { readonly cui: string }) => { readonly cui: string } }
  readonly validateSearch: (search: Record<string, unknown>) => Record<string, unknown>
  readonly loader: (input: {
    readonly context: { readonly queryClient: unknown }
    readonly params: { readonly cui: string }
    readonly deps: { readonly year?: number }
  }) => Promise<Record<string, unknown>>
  readonly headers: (input: { readonly loaderData?: Record<string, unknown> }) => Record<string, string>
  readonly head: (input: {
    readonly params: { readonly cui: string }
    readonly loaderData?: Record<string, unknown>
    readonly match: { readonly context: { readonly locale: string; readonly queryClient: { readonly getQueriesData: (filters: unknown) => unknown[] } } }
  }) => { readonly meta: ReadonlyArray<Record<string, unknown>>; readonly links: ReadonlyArray<Record<string, string>> }
}

async function importRoute(): Promise<RouteUnderTest> {
  const { Route } = await import('./$cui')
  return Route as unknown as RouteUnderTest
}

function createQueryClient() {
  return {
    prefetchQuery: vi.fn(async (_options: QueryOptionsArg): Promise<void> => undefined),
  }
}

/**
 * Runs `body` with `globalThis.window` removed, so the real
 * `shouldBlockLoaderForSsr` takes its server branch — stubbing it would leave
 * its environment sniff untested.
 */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const PROFILE = { identity: { cui: '4291620', name: 'Comuna Surduc' }, partial: false, directYears: [{ year: 2025, value: 2_838_842, count: 145 }], awardYears: [], awards: { count: 0 } }

describe('/procurement/institutions/$cui', () => {
  beforeEach(() => {
    vi.resetModules()
    readForSsrMock.mockReset()
  })

  afterEach(() => {
    vi.resetModules()
  })

  it('takes a CUI of digits only', async () => {
    const route = await importRoute()
    expect(route.params.parse({ cui: ' 4291620 ' })).toEqual({ cui: '4291620' })
    expect(() => route.params.parse({ cui: 'RO4291620' })).toThrow('not-found')
  })

  it('keeps the year and the two band choices, and drops what it cannot use — an old link’s „Cele mai mari" choice too', async () => {
    const route = await importRoute()
    expect(route.validateSearch({ year: '2023', timp: 'luni', ce: 'contracte', mari: 'directe' })).toEqual({ year: 2023, timp: 'luni', ce: 'contracte' })
    expect(route.validateSearch({ year: 'x', timp: 'zile', ce: 'all', mari: 3, cpv: '45', month: '2025-01' })).toEqual({})
  })

  it('reads the profile and the records on the server, for the year asked — the year in progress included', async () => {
    readForSsrMock.mockResolvedValue({ choice: 2023, profile: PROFILE, records: { direct: [] } })
    const queryClient = createQueryClient()
    const route = await importRoute()
    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cui: '4291620' }, deps: { year: 2023 } }))
    expect(readForSsrMock).toHaveBeenCalledWith('4291620', 2023)
    expect(data.profile).toBe(PROFILE)
    // Read directly, not seeded into the query client (its server clock would dehydrate stale).
    expect(queryClient.prefetchQuery).not.toHaveBeenCalled()
  })

  it('is a 503 when the reads that name the buyer failed, and a page of its own when they answered that nothing does', async () => {
    const route = await importRoute()
    const load = () => asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: {} }))
    const unnamed = { ...PROFILE, identity: { cui: '4291620', name: '4291620' } }
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...unnamed, partial: true, nameUnread: true } })
    expect(await load()).toMatchObject({ recordUnread: true })
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...unnamed, partial: true } })
    expect(await load()).not.toHaveProperty('recordUnread')
    // Named by its own records, whatever else failed.
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...PROFILE, partial: true } })
    expect(await load()).not.toHaveProperty('recordUnread')
  })

  it('answers 404 for an identifier the API refuses as an organisation’s', async () => {
    readForSsrMock.mockResolvedValue({ choice: 'recent', notFound: true })
    const route = await importRoute()
    await expect(asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '12345678901' }, deps: {} }))).rejects.toThrow('not-found')
  })

  it('stays the buyer’s own page, kept by no cache, when its figures could not be read but its name could', async () => {
    readForSsrMock.mockResolvedValue({ choice: 'recent', name: 'Comuna Surduc', records: { direct: [] } })
    const route = await importRoute()
    const loaderData = await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: {} }))
    expect(loaderData).not.toHaveProperty('recordUnread')
    const head = route.head({ params: { cui: '4291620' }, loaderData, match: { context: { locale: 'ro', queryClient: { getQueriesData: () => [] } } } })
    expect(JSON.stringify(head)).toContain('Comuna Surduc')
    expect(head.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(route.headers({ loaderData })['CDN-Cache-Control']).toBe('no-store')
  })

  it('describes the last twelve months when no year is asked, or the one asked is out of range', async () => {
    readForSsrMock.mockResolvedValue({ choice: 'recent' })
    const route = await importRoute()
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: {} }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('4291620', 'recent')
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: { year: 2015 } }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('4291620', 'recent')
  })

  it('describes a year before 2019 only while the API serves contract awards from it, the floor read for it alone', async () => {
    readForSsrMock.mockResolvedValue({ choice: 2018 })
    const route = await importRoute()
    cutoffOutcome.mockClear()
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: { year: 2023 } }))
    expect(cutoffOutcome).not.toHaveBeenCalled()
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: { year: 2018 } }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('4291620', 2018)
    // A floor after the year asked, or none read (a failed read), is the last twelve months.
    cutoffOutcome.mockResolvedValueOnce({ contractFloor: '2021-01-01' })
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: { year: 2018 } }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('4291620', 'recent')
    cutoffOutcome.mockResolvedValueOnce({ contractFloor: null })
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '4291620' }, deps: { year: 2018 } }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('4291620', 'recent')
  })

  it('starts both reads and returns at once on a client-side navigation', async () => {
    const queryClient = createQueryClient()
    const route = await importRoute()
    const data = await route.loader({ context: { queryClient }, params: { cui: '4291620' }, deps: { year: 2023 } })
    expect(data).toEqual({ choice: 2023 })
    expect(readForSsrMock).not.toHaveBeenCalled()
    expect(queryClient.prefetchQuery.mock.calls.map(([options]) => options.queryKey)).toEqual([
      ['procurement', 'buyer', 'profile', '4291620', 2023],
      ['procurement', 'buyer', 'records', '4291620', 2023, 8],
    ])
  })

  it('starts the last twelve months’ reads at once on a client-side navigation without a year', async () => {
    const queryClient = createQueryClient()
    const route = await importRoute()
    expect(await route.loader({ context: { queryClient }, params: { cui: '4291620' }, deps: {} })).toEqual({ choice: 'recent' })
    expect(queryClient.prefetchQuery.mock.calls.map(([options]) => options.queryKey)).toEqual([
      ['procurement', 'buyer', 'profile', '4291620', 'recent'],
      ['procurement', 'buyer', 'records', '4291620', 'recent', 8],
    ])
  })

  it('keeps no render in a shared cache: a whole one private, a failed or partial one no-store (CACHE-002)', async () => {
    const route = await importRoute()
    vi.stubEnv('DEV', false)
    try {
      const whole = route.headers({ loaderData: { choice: 2025, profile: PROFILE, records: { direct: [] }, disclosure: 'v1' } })
      // D6: a render whose publication is unknown is kept nowhere.
      expect(route.headers({ loaderData: { choice: 2025, profile: PROFILE, records: { direct: [] }, disclosure: null } })['CDN-Cache-Control']).toBe('no-store')
      expect(whole).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      expect(whole.Vary).toBeUndefined()
      for (const loaderData of [
        { choice: 2025, records: { direct: [] } },
        { choice: 2025, profile: PROFILE },
        { choice: 2025, profile: { ...PROFILE, partial: true }, records: { direct: [] } },
      ]) {
        const headers = route.headers({ loaderData })
        expect(headers['Cache-Control']).toBe('no-store')
        expect(headers['CDN-Cache-Control']).toBe('no-store')
      }
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('names the buyer in the head: from the loader, from any cached year after a year is picked, else by its CUI', async () => {
    const route = await importRoute()
    const context = (cached: unknown[] = []) => ({ locale: 'ro', queryClient: { getQueriesData: vi.fn(() => cached) } })
    const named = route.head({ params: { cui: '4291620' }, loaderData: { choice: 2025, profile: PROFILE }, match: { context: context() } })
    const path = '/procurement/institutions/4291620'
    const english = route.head({
      params: { cui: '4291620' },
      loaderData: { choice: 2025, profile: PROFILE, siteUrl: 'https://transparenta.eu', awarded: true },
      match: { context: { ...context(), locale: 'en' } },
    })
    expect(english.links).toEqual([
      { rel: 'canonical', href: `https://transparenta.eu${path}?lang=en` },
      { rel: 'alternate', hrefLang: 'ro', href: `https://transparenta.eu${path}` },
      { rel: 'alternate', hrefLang: 'en', href: `https://transparenta.eu${path}?lang=en` },
      { rel: 'alternate', hrefLang: 'x-default', href: `https://transparenta.eu${path}` },
    ])
    expect(named.links).toContainEqual({ rel: 'canonical', href: `https://transparenta.eu${path}` })
    expect(named.meta).toContainEqual({ title: 'Comuna Surduc — Achiziții publice — Transparenta.eu' })
    const picked = route.head({
      params: { cui: '4291620' },
      loaderData: { choice: 2023 },
      match: { context: context([[['procurement', 'buyer', 'profile', '4291620', 2023], undefined], [['procurement', 'buyer', 'profile', '4291620', 2025], PROFILE]]) },
    })
    expect(picked.meta).toContainEqual({ title: 'Comuna Surduc — Achiziții publice — Transparenta.eu' })
    const unnamed = route.head({ params: { cui: '4291620' }, loaderData: { choice: 2025 }, match: { context: context() } })
    expect(unnamed.meta).toContainEqual({ title: 'Instituție CUI 4291620 — Achiziții publice — Transparenta.eu' })
  })

  it('keeps a page with no record since 2019 out of search engines', async () => {
    const route = await importRoute()
    const context = { locale: 'ro', queryClient: { getQueriesData: () => [] } }
    const empty = { ...PROFILE, directYears: [], awardYears: [] }
    expect(route.head({ params: { cui: '14399840' }, loaderData: { choice: 2025, profile: empty }, match: { context } }).meta).toContainEqual({ name: 'robots', content: 'noindex' })
    const buying = { ...PROFILE, directYears: [{ year: 2025, value: 1, count: 1 }], awardYears: [] }
    expect(route.head({ params: { cui: '4291620' }, loaderData: { choice: 2025, profile: buying }, match: { context } }).meta).not.toContainEqual({ name: 'robots', content: 'noindex' })
    // Contracts unread (the API abstaining while legacy procurement is off): unknown, never a reason to leave the index.
    const unread = { ...empty, awards: { count: null } }
    expect(route.head({ params: { cui: '14399840' }, loaderData: { choice: 2025, profile: unread }, match: { context } }).meta).not.toContainEqual({ name: 'robots', content: 'noindex' })
  })
})
