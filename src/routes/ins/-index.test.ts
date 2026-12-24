import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hubData } from '@/features/statistics/test/hub-fixtures'
import { indexedLinks } from '@/test/route-head'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const fetchStatisticsHubMock = vi.fn()
const prefetchQueryMock = vi.fn()
const publicHeadersMock = vi.fn((policy: { readonly vary?: readonly string[] }) => ({
  'Cache-Control': 'public',
  Vary: (policy.vary ?? ['Accept-Encoding']).join(', '),
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  redirect: (options: unknown) => options,
}))
vi.mock('@/features/statistics/api/statistics-api', () => ({
  fetchStatisticsHub: fetchStatisticsHubMock,
}))
vi.mock('@/lib/http-cache', () => ({
  createNoStoreHeaders: () => ({ 'Cache-Control': 'no-store' }),
  createPublicPageCacheHeaders: publicHeadersMock,
}))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: async () => ORIGIN }))

const ORIGIN = 'https://transparenta.eu'

type LoaderData = { readonly hub?: { readonly failures: readonly unknown[] }; readonly siteUrl?: string }
type HeadInput = { readonly loaderData?: LoaderData; readonly match: { readonly context: { readonly locale: 'ro' | 'en'; readonly siteUrl?: string }; readonly search: Record<string, unknown> } }
type Head = { readonly meta: ReadonlyArray<Record<string, unknown>>; readonly links?: ReadonlyArray<Record<string, unknown>> }
type LoaderInput = {
  readonly context: { readonly queryClient: { readonly prefetchQuery: typeof prefetchQueryMock } }
  readonly abortController: AbortController
}

async function importRoute() {
  const { Route } = await import('./index')
  return Route as unknown as {
    loader: (input: LoaderInput) => Promise<LoaderData>
    headers: (input: { readonly loaderData?: LoaderData }) => Record<string, string>
    head: (input: HeadInput) => Head
  }
}

const headInput = (locale: 'ro' | 'en' = 'ro', search: Record<string, unknown> = {}): HeadInput => ({
  loaderData: { siteUrl: ORIGIN },
  match: { context: { locale }, search },
})

const input = (): LoaderInput => ({
  context: { queryClient: { prefetchQuery: prefetchQueryMock } },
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

describe('/ins loader', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    fetchStatisticsHubMock.mockReset()
    prefetchQueryMock.mockReset()
    prefetchQueryMock.mockResolvedValue(undefined)
    publicHeadersMock.mockClear()
  })

  it('reads under the page’s own key in the browser and returns at once, so a hover preload is not thrown away', async () => {
    const route = await importRoute()
    prefetchQueryMock.mockImplementation(() => new Promise(() => {}))
    await expect(route.loader(input())).resolves.toEqual({ siteUrl: ORIGIN })
    expect(prefetchQueryMock).toHaveBeenCalledTimes(1)
    expect(prefetchQueryMock.mock.calls[0][0]).toMatchObject({ queryKey: ['statistics', 'hub-v1'] })
    expect(fetchStatisticsHubMock).not.toHaveBeenCalled()
  })

  it('awaits the hub while server-rendering and caches a complete page per language', async () => {
    const hub = hubData()
    fetchStatisticsHubMock.mockResolvedValue(hub)
    const route = await importRoute()
    const data = await asServerRender(() => route.loader(input()))
    expect(fetchStatisticsHubMock).toHaveBeenCalledWith(expect.any(AbortSignal))
    expect(data).toEqual({ hub, siteUrl: ORIGIN })
    expect(prefetchQueryMock).not.toHaveBeenCalled()
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'public', Vary: 'Accept-Encoding, Cookie' })
  })

  it('keeps a complete hub for the next render, and reads one with a failed section again', async () => {
    const complete = hubData()
    const partial = hubData({ failures: ['counties'] })
    fetchStatisticsHubMock.mockResolvedValueOnce(partial).mockResolvedValueOnce(complete)
    const route = await importRoute()
    expect(await asServerRender(() => route.loader(input()))).toEqual({ hub: partial, siteUrl: ORIGIN })
    expect(await asServerRender(() => route.loader(input()))).toEqual({ hub: complete, siteUrl: ORIGIN })
    expect(await asServerRender(() => route.loader(input()))).toEqual({ hub: complete, siteUrl: ORIGIN })
    expect(fetchStatisticsHubMock).toHaveBeenCalledTimes(2)
  })

  it('reads the hub under its own deadline, not the request’s signal: the read is shared', async () => {
    fetchStatisticsHubMock.mockResolvedValue(hubData())
    const route = await importRoute()
    const request = input()
    await asServerRender(() => route.loader(request))
    const signal = fetchStatisticsHubMock.mock.calls[0][0] as AbortSignal
    request.abortController.abort()
    expect(signal.aborted).toBe(false)
  })

  it('names the hub for the tab and for a shared link’s card', async () => {
    const route = await importRoute()
    const { meta } = route.head(headInput())
    expect(meta).toContainEqual({ title: 'Statistici INS — Transparenta.eu' })
    expect(meta).toContainEqual({ property: 'og:title', content: 'Statistici INS — Transparenta.eu' })
    expect(meta.find((tag) => tag.property === 'og:description')?.content).toEqual(
      meta.find((tag) => tag.name === 'description')?.content,
    )
  })

  it('names its own address as the canonical, in the request’s language, whatever its maps show (GSC-001 T2)', async () => {
    const route = await importRoute()
    expect(route.head(headInput()).links).toEqual(indexedLinks('https://transparenta.eu/ins'))
    expect(route.head(headInput('en')).links).toEqual(indexedLinks('https://transparenta.eu/ins', 'en'))
    expect(route.head(headInput('ro', { indicator: 'somaj', judet: 'CJ' })).links).toEqual(indexedLinks('https://transparenta.eu/ins'))
    expect(route.head(headInput('ro', { indicator: 'somaj' })).meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    // No origin read by its loader: the root's, the same on the server and in the browser.
    expect(route.head({ loaderData: {}, match: { context: { locale: 'ro', siteUrl: 'https://transparenta.eu' }, search: {} } }).links).toEqual(indexedLinks('https://transparenta.eu/ins'))
  })

  it('serves a render with a failed section uncached', async () => {
    const route = await importRoute()
    expect(route.headers({ loaderData: { hub: { failures: ['counties'] } } })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: {} })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: undefined })).toEqual({ 'Cache-Control': 'no-store' })
  })
})
