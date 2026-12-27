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
const ORIGIN = 'https://transparenta.eu'

type LoaderData = { readonly hub?: { readonly failures: readonly unknown[] } }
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
  match: { context: { locale, siteUrl: ORIGIN }, search },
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

describe('a shared `?loc=` link', () => {
  const redirected = async (search: Record<string, unknown>) => {
    const { Route } = await import('./index')
    try {
      ;(Route as unknown as { beforeLoad: (input: { readonly location: { readonly search: Record<string, unknown> } }) => void }).beforeLoad({ location: { search } })
    } catch (redirect) {
      return redirect
    }
    return null
  }

  it('leads to the place\'s own page, in the language and at the period of the address', async () => {
    expect(await redirected({ loc: 54975 })).toEqual({ to: '/ins/teritorii/$siruta', params: { siruta: '54975' }, search: {}, replace: true })
    expect(await redirected({ loc: '54975', lang: 'en', period: '2024' })).toMatchObject({ search: { lang: 'en', period: '2024' } })
    // The router reads a bare year as a number.
    expect(await redirected({ loc: 54975, period: 2024 })).toMatchObject({ search: { period: 2024 } })
  })

  it('carries nothing the place page does not read', async () => {
    expect(await redirected({ loc: '54975', lang: 'fr', period: 'latest', q: 'salarii' })).toMatchObject({ search: {} })
    expect(await redirected({ lang: 'en' })).toBeNull()
  })
})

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
    await expect(route.loader(input())).resolves.toEqual({})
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
    expect(data).toEqual({ hub })
    expect(prefetchQueryMock).not.toHaveBeenCalled()
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'public', Vary: 'Accept-Encoding, Cookie' })
  })

  it('keeps a complete hub for the next render, and reads one with a failed section again', async () => {
    const complete = hubData()
    const partial = hubData({ failures: ['counties'] })
    fetchStatisticsHubMock.mockResolvedValueOnce(partial).mockResolvedValueOnce(complete)
    const route = await importRoute()
    expect(await asServerRender(() => route.loader(input()))).toEqual({ hub: partial })
    expect(await asServerRender(() => route.loader(input()))).toEqual({ hub: complete })
    expect(await asServerRender(() => route.loader(input()))).toEqual({ hub: complete })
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
  })

  it('serves a render with a failed section uncached', async () => {
    const route = await importRoute()
    expect(route.headers({ loaderData: { hub: { failures: ['counties'] } } })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: {} })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: undefined })).toEqual({ 'Cache-Control': 'no-store' })
  })
})
