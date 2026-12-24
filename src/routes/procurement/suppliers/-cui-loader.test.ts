import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { homeYear } from '@/features/procurement/lib/home-model'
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

vi.mock('@/features/procurement/api/procurement-supplier-ssr', () => ({
  readProcurementSupplierForSsr: readForSsrMock,
}))

// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
const reader = vi.hoisted(() => new AbortController())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus, getRequest: () => ({ signal: reader.signal }) }))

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
  return { prefetchQuery: vi.fn(async (_options: QueryOptionsArg): Promise<void> => undefined) }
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

const PROFILE = { cui: '9813902', name: 'Costalex Construct SRL', partial: false, directYears: [{ year: 2025, value: 4_835_000, count: 11 }], contractYears: [] }

describe('/procurement/suppliers/$cui', () => {
  beforeEach(() => {
    vi.resetModules()
    readForSsrMock.mockReset()
  })

  afterEach(() => {
    vi.resetModules()
  })

  it('takes a CUI of digits only', async () => {
    const route = await importRoute()
    expect(route.params.parse({ cui: ' 9813902 ' })).toEqual({ cui: '9813902' })
    expect(() => route.params.parse({ cui: 'RO9813902' })).toThrow('not-found')
  })

  it('keeps the year and the two band choices, and drops what it cannot use — the old page’s filters too', async () => {
    const route = await importRoute()
    expect(route.validateSearch({ year: '2026', ce: 'contracte', mari: 'directe' })).toEqual({ year: 2026, ce: 'contracte', mari: 'directe' })
    expect(route.validateSearch({ year: 'x', ce: 'all', mari: 3, cpv: '45', month: '2025-01' })).toEqual({})
  })

  it('reads the profile and the direct purchases on the server, for the year asked — the year in progress included', async () => {
    readForSsrMock.mockResolvedValue({ choice: homeYear() + 1, profile: PROFILE, direct: [] })
    const queryClient = createQueryClient()
    const route = await importRoute()
    const data = await asServerRender(() => route.loader({ context: { queryClient }, params: { cui: '9813902' }, deps: { year: homeYear() + 1 } }))
    // With the reader's own signal: one who leaves gives up the place in the awards question's line.
    expect(readForSsrMock).toHaveBeenCalledWith('9813902', homeYear() + 1, reader.signal)
    expect(data.profile).toBe(PROFILE)
    // Read directly, not seeded into the query client (its server clock would dehydrate stale).
    expect(queryClient.prefetchQuery).not.toHaveBeenCalled()
  })

  it('is a 503 when a read that could name the firm failed, and a page of its own when nothing names it', async () => {
    const route = await importRoute()
    const load = () => asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '9813902' }, deps: {} }))
    const unnamed = { ...PROFILE, name: '9813902' }
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...unnamed, partial: true, nameUnread: true } })
    expect(await load()).toMatchObject({ recordUnread: true })
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...unnamed, partial: true } })
    expect(await load()).not.toHaveProperty('recordUnread')
    // A code the API answers as withheld: an answer, not a failed read.
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...unnamed, withheld: true } })
    expect(await load()).not.toHaveProperty('recordUnread')
    // Named by its own records, whatever else failed.
    readForSsrMock.mockResolvedValue({ choice: 'recent', profile: { ...PROFILE, partial: true } })
    expect(await load()).not.toHaveProperty('recordUnread')
  })

  it('stays the firm’s own page, kept by no cache, when its figures could not be read but its name could', async () => {
    const route = await importRoute()
    const load = (read: object) => {
      readForSsrMock.mockResolvedValue({ choice: 'recent', direct: [], ...read })
      return asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '9813902' }, deps: {} }))
    }
    const headFor = (loaderData: Record<string, unknown>) =>
      route.head({ params: { cui: '9813902' }, loaderData, match: { context: { locale: 'ro', queryClient: { getQueriesData: () => [] } } } })
    const sold = await load({ named: { name: 'Costalex Construct SRL', soldDirectly: true } })
    expect(sold).not.toHaveProperty('recordUnread')
    expect(JSON.stringify(headFor(sold))).toContain('Costalex Construct SRL')
    expect(headFor(sold).meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(route.headers({ loaderData: sold })['CDN-Cache-Control']).toBe('no-store')
    // No direct purchase: its awards decide, as for a whole profile, and unread they decide nothing.
    const awarded = await load({ named: { name: 'Verizon Art SRL', soldDirectly: false }, awarded: true })
    expect(headFor(awarded).meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    const none = await load({ named: { name: 'Verizon Art SRL', soldDirectly: false }, awarded: false })
    expect(headFor(none).meta).toContainEqual({ name: 'robots', content: 'noindex' })
    expect(await load({ named: { name: 'Verizon Art SRL', soldDirectly: false } })).toMatchObject({ recordUnread: true })
  })

  it('answers 404 for an identifier the API refuses as an organisation’s', async () => {
    readForSsrMock.mockResolvedValue({ choice: 'recent', notFound: true })
    const route = await importRoute()
    await expect(asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '000000000000' }, deps: {} }))).rejects.toThrow('not-found')
  })

  it('describes the last twelve months when no year is asked, or the one asked is out of range', async () => {
    readForSsrMock.mockResolvedValue({ choice: 'recent' })
    const route = await importRoute()
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '9813902' }, deps: { year: 2015 } }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('9813902', 'recent', reader.signal)
    await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '9813902' }, deps: {} }))
    expect(readForSsrMock).toHaveBeenLastCalledWith('9813902', 'recent', reader.signal)
  })

  it('starts both reads and returns at once on a client-side navigation', async () => {
    const queryClient = createQueryClient()
    const route = await importRoute()
    const data = await route.loader({ context: { queryClient }, params: { cui: '9813902' }, deps: {} })
    expect(data).toEqual({ choice: 'recent' })
    expect(readForSsrMock).not.toHaveBeenCalled()
    expect(queryClient.prefetchQuery.mock.calls.map(([options]) => options.queryKey)).toEqual([
      ['procurement', 'supplier', 'profile', '9813902', 'recent'],
      ['procurement', 'supplier', 'direct', '9813902', 'recent', 8],
    ])
  })

  it('keeps no render in a shared cache: a whole one private, a failed or partial one no-store (CACHE-002)', async () => {
    const route = await importRoute()
    vi.stubEnv('DEV', false)
    try {
      const whole = route.headers({ loaderData: { choice: 2025, profile: PROFILE, direct: [], disclosure: 'v1' } })
      // D6: a render whose publication is unknown is kept nowhere.
      expect(route.headers({ loaderData: { choice: 2025, profile: PROFILE, direct: [], disclosure: null } })['CDN-Cache-Control']).toBe('no-store')
      expect(whole).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
      expect(whole.Vary).toBeUndefined()
      for (const loaderData of [{ choice: 2025, direct: [] }, { choice: 2025, profile: PROFILE }, { choice: 2025, profile: { ...PROFILE, partial: true }, direct: [] }]) {
        const headers = route.headers({ loaderData })
        expect(headers['Cache-Control']).toBe('no-store')
        expect(headers['CDN-Cache-Control']).toBe('no-store')
      }
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('names the firm in the head: from the loader, from any cached year after a year is picked, else by its CUI', async () => {
    const route = await importRoute()
    const context = (cached: unknown[] = []) => ({ locale: 'ro', queryClient: { getQueriesData: vi.fn(() => cached) } })
    const named = route.head({ params: { cui: '9813902' }, loaderData: { choice: 2025, profile: PROFILE }, match: { context: context() } })
    const path = '/procurement/suppliers/9813902'
    const english = route.head({
      params: { cui: '9813902' },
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
    expect(named.meta).toContainEqual({ title: 'Costalex Construct SRL — Achiziții publice — Transparenta.eu' })
    const picked = route.head({
      params: { cui: '9813902' },
      loaderData: { choice: 2023 },
      match: { context: context([[['procurement', 'supplier', 'profile', '9813902', 2023], undefined], [['procurement', 'supplier', 'profile', '9813902', 2025], PROFILE]]) },
    })
    expect(picked.meta).toContainEqual({ title: 'Costalex Construct SRL — Achiziții publice — Transparenta.eu' })
    const unnamed = route.head({ params: { cui: '9813902' }, loaderData: { choice: 2025 }, match: { context: context() } })
    expect(unnamed.meta).toContainEqual({ title: 'Furnizor CUI 9813902 — Achiziții publice — Transparenta.eu' })
  })

  it('keeps a page with neither a direct purchase since 2019 nor a contract award out of search engines, and indexes one with awards alone (D5)', async () => {
    const route = await importRoute()
    const context = { locale: 'ro', queryClient: { getQueriesData: () => [] } }
    const empty = { ...PROFILE, directYears: [], contractYears: [{ year: 2025, value: null, count: 0 }] }
    const noindex = { name: 'robots', content: 'noindex' }
    expect(route.head({ params: { cui: '36744060' }, loaderData: { choice: 2025, profile: empty }, match: { context } }).meta).toContainEqual(noindex)
    expect(route.head({ params: { cui: '36744060' }, loaderData: { choice: 2025, profile: empty, awarded: false }, match: { context } }).meta).toContainEqual(noindex)
    expect(route.head({ params: { cui: '36744060' }, loaderData: { choice: 2025, profile: empty, awarded: true }, match: { context } }).meta).not.toContainEqual(noindex)
    expect(route.head({ params: { cui: '9813902' }, loaderData: { choice: 2025, profile: PROFILE }, match: { context } }).meta).not.toContainEqual(noindex)
  })

  it('keeps a code the API answers as withheld out of search engines, served once, whatever an award answer says (PROC-DG0B, D5)', async () => {
    const route = await importRoute()
    vi.stubEnv('DEV', false)
    try {
      const context = { locale: 'ro', queryClient: { getQueriesData: () => [] } }
      const withheld = { ...PROFILE, directYears: [], withheld: true as const }
      const noindex = { name: 'robots', content: 'noindex' }
      for (const awarded of [undefined, true]) {
        const loaderData = { choice: 2025, profile: withheld, direct: [], disclosure: 'v1', ...(awarded === undefined ? {} : { awarded }) }
        expect(route.head({ params: { cui: '37443961' }, loaderData, match: { context } }).meta).toContainEqual(noindex)
        expect(route.head({ params: { cui: '37443961' }, loaderData, match: { context: { ...context, locale: 'en' } } }).links).toEqual([])
        expect(route.headers({ loaderData })).toMatchObject({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
      }
      // A server render whose profile failed (a withheld code's figures timing out, say) can't tell: a 503 whose head
      // names no code and no address.
      readForSsrMock.mockResolvedValueOnce({ choice: 2025, direct: [] })
      const rendered = await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '37443961' }, deps: {} }))
      expect(rendered).not.toHaveProperty('profile')
      expect(setResponseStatus).toHaveBeenLastCalledWith(503)
      expect(route.head({ params: { cui: '37443961' }, loaderData: rendered, match: { context } })).toEqual({})
      for (const disclosure of ['v1', null]) {
        expect(route.headers({ loaderData: { ...rendered, disclosure } })).toMatchObject({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
      }
      // A client navigation's loader returns only the choice: no robots line of its own.
      expect(route.head({ params: { cui: '37443961' }, loaderData: { choice: 2025 }, match: { context } }).meta).not.toContainEqual(noindex)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('is a 503 while its robots line can’t be settled: no direct purchase, the awards question failed or over the cap', async () => {
    const route = await importRoute()
    vi.stubEnv('DEV', false)
    try {
      const empty = { ...PROFILE, directYears: [] }
      const unsettledData = { choice: 2025, profile: empty, direct: [], disclosure: 'v1' }
      const unsettled = route.headers({ loaderData: unsettledData })
      expect(unsettled).toMatchObject({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
      const context = { locale: 'ro', queryClient: { getQueriesData: () => [] } }
      // Neither indexed nor dropped from the index: the page's robots line is not known.
      readForSsrMock.mockResolvedValueOnce({ choice: 2025, profile: empty, direct: [] })
      const loaded = await asServerRender(() => route.loader({ context: { queryClient: createQueryClient() }, params: { cui: '36744060' }, deps: {} }))
      expect(loaded).toMatchObject({ profile: empty, recordUnread: true })
      expect(route.head({ params: { cui: '36744060' }, loaderData: loaded, match: { context } })).toEqual({})
      for (const awarded of [true, false]) {
        expect(route.headers({ loaderData: { choice: 2025, profile: empty, direct: [], disclosure: 'v1', awarded } })['Cache-Control']).not.toBe('no-store')
      }
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
