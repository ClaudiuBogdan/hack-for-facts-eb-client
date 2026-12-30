import { beforeEach, describe, expect, it, vi } from 'vitest'
import { territoryHubFixture } from '@/features/statistics/test/territory-hub-fixtures'
import { indexedLinks } from '@/test/route-head'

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
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))

vi.mock('@/lib/http-cache', () => ({
  createNoStoreHeaders: () => ({ 'Cache-Control': 'no-store' }),
  createPublicPageCacheHeaders: () => ({ 'Cache-Control': 'public' }),
}))

type LoaderData = { readonly hub?: unknown; readonly failed: boolean }
type HeadMatch = { readonly context: { readonly locale: string; readonly siteUrl: string }; readonly search: Record<string, unknown> }
const DEV_ORIGIN = 'https://dev-chronos.transparenta.eu'
const ROMANIAN = { context: { locale: 'ro', siteUrl: DEV_ORIGIN }, search: {} } as const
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
    const route = await importRoute()
    const data = await asServerRender(() => route.loader(input(' 54975 ')))
    expect(fetchStatisticsTerritoryHubMock).toHaveBeenCalledWith('54975', expect.any(AbortSignal))
    expect(data).toEqual({ hub, failed: false })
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
    const loaderData = { hub: territoryHubFixture('54975'), failed: false }
    const { links, meta } = route.head({ loaderData, match: ROMANIAN })
    expect(links).toEqual(indexedLinks(`${DEV_ORIGIN}/ins/teritorii/54975`))
    expect(meta[0]).toEqual({ title: 'Cluj-Napoca · Statistici INS — Transparenta.eu' })
    // The card a shared link unfurls into names the place too, not the site.
    expect(meta).toContainEqual({ property: 'og:title', content: 'Cluj-Napoca · Statistici INS — Transparenta.eu' })
    expect(String(meta.find((tag) => tag.property === 'og:description')?.content)).toContain('Cluj-Napoca')
    // 641 of the 3,181 localities share a name with another: the county tells them apart, where the name does not say it.
    const titleIn = (name: string, countyName: string) => route.head({ loaderData: { ...loaderData, hub: { ...loaderData.hub!, identity: { ...loaderData.hub!.identity, name, countyName } } }, match: ROMANIAN }).meta[0]
    expect(titleIn('FÂNTÂNELE', 'Iași')).toEqual({ title: 'Fântânele (Iași) · Statistici INS — Transparenta.eu' })
    expect(titleIn('Fântânele (Iași)', 'Iași')).toEqual({ title: 'Fântânele (Iași) · Statistici INS — Transparenta.eu' })
    // A county's name inside another word does not name the county.
    expect(titleIn('ALBAC', 'Alba')).toEqual({ title: 'Albac (Alba) · Statistici INS — Transparenta.eu' })
    expect(titleIn('SATU MARE', 'Satu Mare')).toEqual({ title: 'Satu Mare · Statistici INS — Transparenta.eu' })
    expect(titleIn('FÂNTÂNELE', 'Suceava')).toEqual({ title: 'Fântânele (Suceava) · Statistici INS — Transparenta.eu' })
    expect(route.head({ loaderData: { failed: false }, match: ROMANIAN }).meta).toEqual([
      { title: 'Statistici teritoriu — Transparenta.eu' },
      { property: 'og:title', content: 'Statistici teritoriu — Transparenta.eu' },
      { name: 'twitter:title', content: 'Statistici teritoriu — Transparenta.eu' },
    ])
  })

  it('gives the default territory view a localized canonical and omits it from historical views', async () => {
    const route = await importRoute()
    const hub = territoryHubFixture('54975')
    const loaderData = { hub, failed: false }
    const match = { context: { locale: 'en', siteUrl: DEV_ORIGIN }, search: { lang: 'en', period: 'latest' } }
    expect(route.head({ match, loaderData }).links).toEqual(indexedLinks(`${DEV_ORIGIN}/ins/teritorii/54975`, 'en'))
    const historical = route.head({ match: { ...match, search: { period: '2024' } }, loaderData })
    expect(historical.links).toEqual([])
    expect(historical.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    // The county's and the country's references unread, the place is still named: it stays in the index, served once.
    expect(route.head({ match, loaderData: { ...loaderData, hub: { ...hub, benchmarksUnavailable: true } } })).toEqual(route.head({ match, loaderData }))
    expect(route.head({ match })).toEqual({})
  })

  it('names the place\'s own share image, in English only when the address says so, and none of its own for a period', async () => {
    const route = await importRoute()
    const image = (search: Record<string, unknown>, locale = 'ro') =>
      route.head({ loaderData: { hub: territoryHubFixture('54975'), failed: false }, match: { context: { locale, siteUrl: DEV_ORIGIN }, search } }).meta.find(({ property }) => property === 'og:image')?.content
    expect(image({})).toBe(`${DEV_ORIGIN}/ins/teritorii/54975/share-image.png?iv=1`)
    expect(image({}, 'en')).toBe(`${DEV_ORIGIN}/ins/teritorii/54975/share-image.png?iv=1`)
    expect(image({ lang: 'en' }, 'en')).toBe(`${DEV_ORIGIN}/ins/teritorii/54975/share-image.png?lang=en&iv=1`)
    expect(image({ period: '2024' })).toBeUndefined()
  })
})
