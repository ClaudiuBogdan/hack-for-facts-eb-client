import { beforeEach, describe, expect, it, vi } from 'vitest'
import { territoryHubFixture } from '@/features/statistics/test/territory-hub-fixtures'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
const notFoundMock = vi.fn(() => notFoundError)
const fetchStatisticsTerritoryHubMock = vi.fn()
const prefetchMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
}))
vi.mock('@/features/statistics/api/statistics-api', () => ({
  fetchStatisticsTerritoryHub: fetchStatisticsTerritoryHubMock,
}))
vi.mock('@/features/statistics/hooks/use-statistics', () => ({
  prefetchStatisticsTerritoryHub: prefetchMock,
}))
const readRequestOriginMock = vi.fn<() => string | undefined>()
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))
vi.mock('@/lib/ssr/page-response', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/ssr/page-response')>()), readRequestOrigin: readRequestOriginMock }))

vi.mock('@/lib/http-cache', () => ({
  createNoStoreHeaders: () => ({ 'Cache-Control': 'no-store' }),
  createPublicPageCacheHeaders: () => ({ 'Cache-Control': 'public' }),
}))

type LoaderData = { readonly hub?: unknown; readonly siteUrl?: string; readonly failed: boolean }
type HeadMatch = { readonly context: { readonly locale: string }; readonly search: Record<string, unknown> }
const DEV_ORIGIN = 'https://dev-chronos.transparenta.eu'
const ROMANIAN = { context: { locale: 'ro' }, search: {} } as const
type LoaderInput = {
  readonly context: { readonly queryClient: unknown }
  readonly params: { readonly siruta: string }
  readonly abortController: AbortController
}

async function importRoute() {
  const { Route } = await import('./$siruta')
  return Route as unknown as {
    loader: (input: LoaderInput) => Promise<LoaderData>
    headers: (input: { readonly loaderData?: LoaderData }) => Record<string, string>
    head: (input: { readonly loaderData?: LoaderData; readonly match: HeadMatch }) => {
      readonly links?: ReadonlyArray<Record<string, unknown>>
      readonly meta: ReadonlyArray<Record<string, unknown>>
    }
  }
}

const input = (siruta = '54975'): LoaderInput => ({
  context: { queryClient: { tag: 'query-client' } },
  params: { siruta },
  abortController: new AbortController(),
})

/** Runs `body` with `globalThis.window` removed: the SSR branch, with its real guard. */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

describe('/ins/teritorii/$siruta loader', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    readRequestOriginMock.mockReset()
    notFoundMock.mockClear()
    fetchStatisticsTerritoryHubMock.mockReset()
    prefetchMock.mockReset()
    prefetchMock.mockResolvedValue(undefined)
  })

  it('never blocks a client-side navigation: it starts the read under the page’s key and returns', async () => {
    const route = await importRoute()
    prefetchMock.mockImplementation(() => new Promise(() => {}))
    await expect(route.loader(input())).resolves.toEqual({ failed: false })
    expect(prefetchMock).toHaveBeenCalledWith({ tag: 'query-client' }, '54975')
    expect(fetchStatisticsTerritoryHubMock).not.toHaveBeenCalled()
  })

  it('starts no read for a malformed code on the client either', async () => {
    const route = await importRoute()
    await expect(route.loader(input('nu-e-siruta'))).resolves.toEqual({ failed: false })
    expect(prefetchMock).not.toHaveBeenCalled()
  })

  it('awaits the hub while server-rendering and caches that page', async () => {
    const hub = territoryHubFixture('54975')
    fetchStatisticsTerritoryHubMock.mockResolvedValue(hub)
    readRequestOriginMock.mockReturnValue(DEV_ORIGIN)
    const route = await importRoute()
    const data = await asServerRender(() => route.loader(input(' 54975 ')))
    expect(fetchStatisticsTerritoryHubMock).toHaveBeenCalledWith('54975', expect.any(AbortSignal))
    expect(data).toEqual({ hub, siteUrl: DEV_ORIGIN, failed: false })
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'public' })
    expect(prefetchMock).not.toHaveBeenCalled()
  })

  it('answers not-found for an unknown or malformed code while server-rendering, never a cached 200', async () => {
    fetchStatisticsTerritoryHubMock.mockResolvedValue(null)
    const route = await importRoute()
    await expect(asServerRender(() => route.loader(input('999999')))).rejects.toBe(notFoundError)
    await expect(asServerRender(() => route.loader(input('abc')))).rejects.toBe(notFoundError)
    expect(fetchStatisticsTerritoryHubMock).toHaveBeenCalledTimes(1)
  })

  it('answers a failed read with a 503 without a head, and serves a partial one uncached', async () => {
    fetchStatisticsTerritoryHubMock.mockRejectedValue(new Error('upstream down'))
    const route = await importRoute()
    const data = await asServerRender(() => route.loader(input()))
    expect(data).toEqual({ failed: true, recordUnread: true })
    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    expect(route.head({ loaderData: data, match: ROMANIAN })).toEqual({})
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: { failed: false } })).toEqual({ 'Cache-Control': 'no-store' })
    // The county and national references failing is a failed read too.
    const hub = territoryHubFixture('54975')
    expect(route.headers({ loaderData: { hub: { ...hub!, benchmarksUnavailable: true }, failed: false } })).toEqual({
      'Cache-Control': 'no-store',
    })
    expect(route.headers({ loaderData: undefined })).toEqual({ 'Cache-Control': 'no-store' })
  })

  it('names the place in the document head, and a placeholder before the place is known', async () => {
    const route = await importRoute()
    const loaderData = { hub: territoryHubFixture('54975'), siteUrl: DEV_ORIGIN, failed: false }
    const { links, meta } = route.head({ loaderData, match: ROMANIAN })
    expect(links).toEqual([{ rel: 'canonical', href: `${DEV_ORIGIN}/ins/teritorii/54975` }])
    expect(meta[0]).toEqual({ title: 'Cluj-Napoca · Statistici INS — Transparenta.eu' })
    // The card a shared link unfurls into names the place too, not the site.
    expect(meta).toContainEqual({ property: 'og:title', content: 'Cluj-Napoca · Statistici INS — Transparenta.eu' })
    expect(String(meta.find((tag) => tag.property === 'og:description')?.content)).toContain('Cluj-Napoca')
    expect(route.head({ loaderData: { failed: false }, match: ROMANIAN }).meta).toEqual([
      { title: 'Statistici teritoriu — Transparenta.eu' },
      { property: 'og:title', content: 'Statistici teritoriu — Transparenta.eu' },
      { name: 'twitter:title', content: 'Statistici teritoriu — Transparenta.eu' },
    ])
  })

  it('gives the default territory view a localized canonical and omits it from historical views', async () => {
    const route = await importRoute()
    const hub = territoryHubFixture('54975')
    const loaderData = { hub, siteUrl: DEV_ORIGIN, failed: false }
    const match = { context: { locale: 'en' }, search: { lang: 'en', period: 'latest' } }
    expect(route.head({ match, loaderData }).links).toEqual([
      { rel: 'canonical', href: `${DEV_ORIGIN}/ins/teritorii/54975?lang=en` },
    ])
    const historical = route.head({ match: { ...match, search: { period: '2024' } }, loaderData })
    expect(historical.links).toBeUndefined()
    expect(historical.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    // The county's and the country's references unread, the place is still named: it stays in the index, served once.
    expect(route.head({ match, loaderData: { ...loaderData, hub: { ...hub, benchmarksUnavailable: true } } })).toEqual(route.head({ match, loaderData }))
    expect(route.head({ match })).toEqual({})
  })
})
