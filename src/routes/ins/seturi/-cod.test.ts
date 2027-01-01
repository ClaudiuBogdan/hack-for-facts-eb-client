import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  detailDataset,
  detailTier0,
} from '@/features/statistics/test/detail-fixtures'
import { indexedLinks } from '@/test/route-head'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundError = new Error('not-found')
const notFoundMock = vi.fn(() => notFoundError)
const fetchDatasetTier0Mock = vi.fn()
const resolveDatasetSeriesMock = vi.fn()
const prefetchDatasetDetailMock = vi.fn()
const datasetTier0ReadsMock = vi.fn(() => [] as unknown[])

vi.mock('@tanstack/react-router', async (importOriginal) => {
  // The search codec stays real: the head writes the share image's address with the app's own codec.
  const { parseSearchWith, stringifySearchWith } = await importOriginal<typeof import('@tanstack/react-router')>()
  return { createFileRoute: () => routeStub, notFound: notFoundMock, redirect: vi.fn(), parseSearchWith, stringifySearchWith }
})
vi.mock('@/features/statistics/api/dataset-detail-api', () => ({
  fetchDatasetTier0: fetchDatasetTier0Mock,
}))
vi.mock('@/features/statistics/lib/detail-series-resolution', () => ({
  resolveDatasetSeries: resolveDatasetSeriesMock,
}))
vi.mock('@/features/statistics/hooks/use-dataset-detail', () => ({
  prefetchDatasetDetail: prefetchDatasetDetailMock,
  datasetTier0Reads: datasetTier0ReadsMock,
}))
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))

vi.mock('@/lib/http-cache', () => ({
  createNoStoreHeaders: () => ({ 'Cache-Control': 'no-store' }),
  createPublicPageCacheHeaders: () => ({ 'Cache-Control': 'public' }),
}))

type LoaderInput = {
  readonly context: { readonly queryClient: unknown }
  readonly params: { readonly cod: string }
  readonly deps: Record<string, unknown>
  readonly abortController: AbortController
}

type LoaderData = {
  readonly tier0?: unknown
  readonly series?: { readonly series: unknown; readonly issues?: readonly string[] }
  readonly headDataset?: unknown
  readonly scopeKey: string
  readonly failed: boolean
}

/** The match context a Romanian request carries: the locale the root resolved for it. */
const DEV_ORIGIN = 'https://dev-chronos.transparenta.eu'
/** The page for agents, named in the head as in the `Link` header. */
const markdownTwin = (href: string) => ({ rel: 'alternate', type: 'text/markdown', href })
const ROMANIAN = { context: { locale: 'ro', siteUrl: DEV_ORIGIN }, search: {} } as const
type HeadMatch = { readonly context: { readonly locale: string; readonly siteUrl?: string }; readonly search: Record<string, unknown> }

async function importRoute() {
  const { Route } = await import('./$cod')
  return Route as unknown as {
    loader: (input: LoaderInput) => Promise<LoaderData>
    headers: (input: { readonly loaderData?: LoaderData }) => Record<string, string>
    head: (input: { readonly loaderData?: LoaderData; readonly match: HeadMatch }) => {
      readonly scripts?: ReadonlyArray<{ type: string; children: string }>
      readonly links?: ReadonlyArray<Record<string, unknown>>
      readonly meta: ReadonlyArray<Record<string, unknown>>
    }
  }
}

const deps = { teritoriu: undefined, clasificari: undefined, unitate: undefined }
const input = (cod = 'POP107D'): LoaderInput => ({
  context: { queryClient: { tag: 'query-client' } },
  params: { cod },
  deps,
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

const resolved = {
  nativeContract: 'resolved-v1',
  series: { readMode: 'complete', observations: [] },
  representative: null,
  issues: [],
}

describe('/ins/seturi/$cod loader', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    notFoundMock.mockClear()
    fetchDatasetTier0Mock.mockReset()
    resolveDatasetSeriesMock.mockReset()
    prefetchDatasetDetailMock.mockReset()
    prefetchDatasetDetailMock.mockResolvedValue(undefined)
    datasetTier0ReadsMock.mockReset()
    datasetTier0ReadsMock.mockReturnValue([])
  })

  it('never blocks a client-side navigation: it starts the reads under the page’s keys and returns', async () => {
    const route = await importRoute()
    // A prefetch that never settles is exactly the frozen click this avoids.
    prefetchDatasetDetailMock.mockImplementation(() => new Promise(() => {}))
    const data = await route.loader(input())
    expect(data).toEqual({ scopeKey: expect.stringContaining('native-source-selection-v1'), failed: false })
    expect(prefetchDatasetDetailMock).toHaveBeenCalledWith({ tag: 'query-client' }, { code: 'POP107D', search: deps })
    expect(fetchDatasetTier0Mock).not.toHaveBeenCalled()
    expect(notFoundMock).not.toHaveBeenCalled()
  })

  it('keeps the document head named on a client-side scope change, from the dataset already read', async () => {
    const tier0 = detailTier0()
    datasetTier0ReadsMock.mockReturnValue([tier0])
    const route = await importRoute()
    const data = await route.loader(input())
    expect(data).toEqual({ scopeKey: expect.any(String), failed: false, headDataset: tier0.dataset })
    const head = route.head({ match: ROMANIAN, loaderData: data })
    expect(head.links).toEqual([...indexedLinks(`${DEV_ORIGIN}/ins/seturi/POP107D`), markdownTwin(`${DEV_ORIGIN}/ins/seturi/POP107D.md`)])
    expect(head.meta[0]).toEqual({
      title: 'Populația după domiciliu (POP107D) — Transparenta.eu',
    })
    // The head's dataset is never a seed: the lazy route reads `tier0` alone.
    expect(data.tier0).toBeUndefined()
  })

  it('names the dataset in the request’s language, whatever the shared Lingui instance holds', async () => {
    const route = await importRoute()
    const english = detailDataset({ name_en: 'Population by domicile', definition_en: 'Persons with Romanian citizenship.' })
    const head = (locale: string, dataset = english) =>
      route.head({ match: { context: { locale }, search: {} }, loaderData: { tier0: detailTier0({ dataset }), scopeKey: 'k', failed: false } }).meta
    // The test Lingui's locale is „en" throughout: a Romanian request still
    // gets Romanian, as it must when another request switched the instance.
    expect(head('ro')[0]).toEqual({ title: 'Populația după domiciliu (POP107D) — Transparenta.eu' })
    expect(head('en')[0]).toEqual({ title: 'Population by domicile (POP107D) — Transparenta.eu' })
    expect(head('en').find((tag) => tag.property === 'og:description')?.content).toBe('Persons with Romanian citizenship.')
    // No English name published: the Romanian one, not the code.
    expect(head('en', detailDataset())[0]).toEqual({ title: 'Populația după domiciliu (POP107D) — Transparenta.eu' })
  })

  it('describes only translated pilot matrices, escaping source text and skipping filtered views', async () => {
    const route = await importRoute()
    const dataset = detailDataset({ name_en: 'Population </script>', definition_en: 'From INS.' })
    const loaderData = { tier0: detailTier0({ dataset }), scopeKey: 'k', failed: false }
    const match = { context: { locale: 'en', siteUrl: DEV_ORIGIN }, search: { lang: 'en' } }
    const head = route.head({ match, loaderData })
    expect(head.links?.map((link) => link.hrefLang)).toEqual([undefined, 'ro', 'en', 'x-default', undefined])
    const script = head.scripts?.[0]
    expect(script?.type).toBe('application/ld+json')
    expect(script?.children).not.toContain('</script>')
    const schema = JSON.parse(script?.children ?? '{}')
    expect(schema).toMatchObject({
      '@type': 'Dataset', identifier: 'POP107D', inLanguage: 'en', description: 'From INS.',
      creator: { '@type': 'Organization', name: 'Institutul Național de Statistică' },
      isBasedOn: 'http://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=en&page=tempo3',
    })
    expect(schema).not.toHaveProperty('license')
    // The set is described from its own record, whether its series was read or not.
    expect(route.head({ match, loaderData: { ...loaderData, failed: true } }).scripts).toEqual(route.head({ match, loaderData }).scripts)
    expect(route.head({ match: { ...match, search: { din: 2020 } }, loaderData }).scripts).toEqual([])
    const control = detailTier0({ dataset: { ...dataset, code: 'POP201D' } })
    // Any other set says only where it stands.
    const types = (route.head({ match, loaderData: { ...loaderData, tier0: control } }).scripts ?? []).map(({ children }) => (JSON.parse(children) as { '@type': string })['@type'])
    expect(types).toEqual(['BreadcrumbList'])
  })

  it('only gives the default dataset view a canonical in the request language', async () => {
    const route = await importRoute()
    const loaderData = { tier0: detailTier0(), scopeKey: 'k', failed: false }
    const match = { context: { locale: 'en', siteUrl: DEV_ORIGIN }, search: { lang: 'en', utm_source: 'example' } }
    expect(route.head({ match, loaderData }).links).toEqual([
      ...indexedLinks(`${DEV_ORIGIN}/ins/seturi/POP107D`, 'en'),
      markdownTwin(`${DEV_ORIGIN}/ins/seturi/POP107D.md?lang=en`),
    ])
    const selected = route.head({ match: { ...match, search: { ...match.search, din: 2020 } }, loaderData })
    expect(selected.links).toEqual([])
    expect(selected.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    // Its series unread, the set is still named: the page stays in the index, served once.
    const partial = route.head({ match, loaderData: { ...loaderData, failed: true } })
    expect(partial.links).toEqual(route.head({ match, loaderData }).links)
    expect(partial.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(route.head({ match })).toEqual({})
  })

  it('names its own image: the view, the source update and the image version, in a fixed order', async () => {
    const route = await importRoute()
    const dataset = detailDataset({ metadata: { revision_id: '1', source_last_update: '2026-04-02' } } as Parameters<typeof detailDataset>[0])
    const loaderData = { tier0: detailTier0({ dataset }), scopeKey: 'k', failed: false }
    const match = { context: { locale: 'ro', siteUrl: DEV_ORIGIN }, search: { utm_source: 'x', din: 2000, teritoriu: 'siruta:65342' } }
    const meta = route.head({ match, loaderData }).meta
    const image = `${DEV_ORIGIN}/ins/seturi/POP107D/share-image.png?teritoriu=siruta%3A65342&din=2000&v=2026-04-02&iv=2`
    expect(meta).toContainEqual({ property: 'og:image', content: image })
    expect(meta).toContainEqual({ name: 'twitter:image', content: image })
    expect(meta).toContainEqual({ property: 'og:image:width', content: '1200' })
    expect(meta).toContainEqual({ property: 'og:image:height', content: '630' })
    expect(meta).toContainEqual({ property: 'og:image:alt', content: 'Populația după domiciliu (POP107D) — Transparenta.eu' })
  })

  it('puts lang=en on the image only when the page address has it', async () => {
    const route = await importRoute()
    const loaderData = { tier0: detailTier0(), scopeKey: 'k', failed: false }
    const image = (match: HeadMatch) => route.head({ match, loaderData }).meta.find((tag) => tag.property === 'og:image')?.content
    expect(image({ context: { locale: 'en', siteUrl: DEV_ORIGIN }, search: {} })).toBe(`${DEV_ORIGIN}/ins/seturi/POP107D/share-image.png?iv=2`)
    expect(image({ context: { locale: 'en', siteUrl: DEV_ORIGIN }, search: { lang: 'en' } })).toBe(`${DEV_ORIGIN}/ins/seturi/POP107D/share-image.png?lang=en&iv=2`)
  })

  it('keeps the generic image for a failed read or an address the image could not read', async () => {
    const route = await importRoute()
    const loaderData = { tier0: detailTier0(), scopeKey: 'k', failed: false }
    const hasImage = (data: typeof loaderData, search: Record<string, unknown> = {}) =>
      route.head({ match: { context: { locale: 'ro' }, search }, loaderData: data }).meta.some((tag) => tag.property === 'og:image')
    expect(hasImage(loaderData)).toBe(true)
    expect(hasImage({ ...loaderData, failed: true })).toBe(false)
    expect(hasImage(loaderData, { teritoriu: 'siruta:12a' })).toBe(false)
  })

  it('indexes the set without a selection, and keeps a selection out of the index', async () => {
    const route = await importRoute()
    const loaderData = { tier0: detailTier0(), scopeKey: 'k', failed: false }
    const robots = (search: Record<string, unknown>) =>
      route.head({ match: { context: { locale: 'ro' }, search }, loaderData }).meta.filter((tag) => tag.name === 'robots')
    expect(robots({})).toEqual([{ name: 'robots', content: 'index,follow' }])
    expect(robots({ teritoriu: 'siruta:65342' })).toEqual([{ name: 'robots', content: 'noindex,follow' }])
  })

  it('swallows a failed prefetch on the client: the page’s own query reports it', async () => {
    const route = await importRoute()
    prefetchDatasetDetailMock.mockRejectedValue(new Error('down'))
    await expect(route.loader(input())).resolves.toMatchObject({ failed: false })
  })

  it('awaits the dataset and its resolved series while server-rendering', async () => {
    const tier0 = detailTier0()
    fetchDatasetTier0Mock.mockResolvedValue(tier0)
    resolveDatasetSeriesMock.mockResolvedValue(resolved)
    const route = await importRoute()
    const data = await asServerRender(() => route.loader(input('pop107d')))
    expect(fetchDatasetTier0Mock).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'POP107D', entity: { territoryCode: 'RO', territoryLevel: 'NATIONAL' } }),
    )
    expect(resolveDatasetSeriesMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'POP107D', search: deps, dataset: tier0.dataset, latest: tier0.latest }),
    )
    expect(data).toEqual({ tier0, series: resolved, scopeKey: expect.any(String), failed: false })
    expect(prefetchDatasetDetailMock).not.toHaveBeenCalled()
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'public' })
  })

  it('answers not-found for an unknown code while server-rendering', async () => {
    fetchDatasetTier0Mock.mockResolvedValue(detailTier0({ dataset: null, latest: null }))
    const route = await importRoute()
    await expect(asServerRender(() => route.loader(input('NUEXISTA')))).rejects.toBe(notFoundError)
    expect(resolveDatasetSeriesMock).not.toHaveBeenCalled()
  })

  it('reads nothing past the catalog for a catalog-only matrix, and caches that page', async () => {
    const tier0 = detailTier0({
      dataset: detailDataset({ code: 'TUR101C', data_status: 'CATALOG_ONLY', sync_status: 'PENDING' }),
      latest: null,
    })
    fetchDatasetTier0Mock.mockResolvedValue(tier0)
    const route = await importRoute()
    const data = await asServerRender(() => route.loader(input('TUR101C')))
    expect(resolveDatasetSeriesMock).not.toHaveBeenCalled()
    expect(data).toEqual({ tier0, scopeKey: expect.any(String), failed: false })
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'public' })
  })

  it('answers a failed dataset read with a 503 without a head, and keeps the dataset, uncached, when only the series failed', async () => {
    const route = await importRoute()
    fetchDatasetTier0Mock.mockRejectedValue(new Error('upstream down'))
    const tier0Failed = await asServerRender(() => route.loader(input()))
    expect(tier0Failed).toEqual({ scopeKey: expect.any(String), failed: true, recordUnread: true })
    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    expect(route.head({ loaderData: tier0Failed, match: ROMANIAN })).toEqual({})
    expect(route.headers({ loaderData: tier0Failed })).toEqual({ 'Cache-Control': 'no-store' })

    const tier0 = detailTier0()
    fetchDatasetTier0Mock.mockResolvedValue(tier0)
    resolveDatasetSeriesMock.mockRejectedValue(new Error('upstream down'))
    const seriesFailed = await asServerRender(() => route.loader(input()))
    expect(seriesFailed).toEqual({ tier0, scopeKey: expect.any(String), failed: true })
    expect(setResponseStatus).toHaveBeenCalledOnce()
    expect(route.headers({ loaderData: seriesFailed })).toEqual({ 'Cache-Control': 'no-store' })
  })

  it('answers a late read with a 503 too', async () => {
    const route = await importRoute()
    // Imported after the route: the loader tells a late read by this module's own class.
    const { GraphQLRequestError } = await import('@/lib/graphql/graphql-client')
    setResponseStatus.mockClear()
    fetchDatasetTier0Mock.mockRejectedValue(new GraphQLRequestError('late', { timedOut: true }))
    const late = await asServerRender(() => route.loader(input()))
    expect(late).toEqual({ scopeKey: expect.any(String), failed: true, recordUnread: true })
    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
  })

  it('answers a place the API refused as an address it cannot apply: the set is named, served once, and no 503', async () => {
    const route = await importRoute()
    setResponseStatus.mockClear()
    const place = { ...deps, teritoriu: 'siruta:999999' }
    const tier0 = { ...detailTier0(), latest: null, territoryRefused: true }
    const refused = { nativeContract: 'resolved-v1', series: null, representative: null, issues: ['territory'] }
    fetchDatasetTier0Mock.mockResolvedValue(tier0)
    resolveDatasetSeriesMock.mockResolvedValue(refused)
    const data = await asServerRender(() => route.loader({ ...input(), deps: place }))
    expect(fetchDatasetTier0Mock).toHaveBeenCalledWith(expect.objectContaining({ entity: { sirutaCode: '999999' } }))
    expect(resolveDatasetSeriesMock).toHaveBeenCalledWith(expect.objectContaining({ search: place, latest: null, territoryRefused: true }))
    expect(data).toEqual({ tier0, series: refused, scopeKey: expect.any(String), failed: false })
    expect(setResponseStatus).not.toHaveBeenCalled()
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'no-store' })
    const head = route.head({ loaderData: data, match: { ...ROMANIAN, search: { teritoriu: 'siruta:999999' } } })
    expect(head.meta[0]).toEqual({ title: 'Populația după domiciliu (POP107D) — Transparenta.eu' })
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })

  it('does not cache a render that could show no series for the address', async () => {
    const route = await importRoute()
    const data: LoaderData = {
      tier0: detailTier0(),
      series: { series: null },
      scopeKey: 'k',
      failed: false,
    }
    expect(route.headers({ loaderData: data })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: undefined })).toEqual({ 'Cache-Control': 'no-store' })
    expect(route.headers({ loaderData: { scopeKey: 'k', failed: false } })).toEqual({ 'Cache-Control': 'no-store' })
  })

  it('describes the page in words, never in the markup INS ships inside a definition', async () => {
    const route = await importRoute()
    const definition = `Capitolul 7 „Conturile de patrimoniu" <a href="https://eur-lex.europa.eu/x" target="_blank">https://eur-lex.europa.eu/x</a>. ${'Metodologia urmează regulamentul european. '.repeat(6)}`
    const { meta } = route.head({
      match: ROMANIAN,
      loaderData: {
        tier0: detailTier0({ dataset: detailDataset({ definition_ro: definition }) }),
        scopeKey: 'k',
        failed: false,
      },
    })
    const description = meta.find((entry) => entry.name === 'description')?.content as string
    expect(description).not.toContain('<a')
    expect(description).not.toContain('target=')
    expect(description.length).toBeLessThanOrEqual(161)
    expect(description.endsWith('…')).toBe(true)
    expect(meta[0]).toEqual({ title: 'Populația după domiciliu (POP107D) — Transparenta.eu' })
  })

  it('gives the Dataset the whole definition: its end can say what the count leaves out', async () => {
    const route = await importRoute()
    const definition = `Numărul persoanelor cu domiciliul în România. ${'Se numără după adresa din actul de identitate. '.repeat(6)}Nu se ține cont de reședința obișnuită.`
    const dataset = detailDataset({ name_en: 'Population by domicile', definition_ro: definition })
    const { meta, scripts } = route.head({ match: ROMANIAN, loaderData: { tier0: detailTier0({ dataset }), scopeKey: 'k', failed: false } })
    const node = (scripts ?? []).map((script: { readonly children?: string }) => JSON.parse(script.children ?? '{}') as Record<string, unknown>).find((entry) => entry['@type'] === 'Dataset')
    expect(node?.description).toBe(definition)
    expect(String(meta.find((tag) => tag.name === 'description')?.content).length).toBeLessThanOrEqual(161)
  })

  it('describes a markup-only definition with the generic line, never an empty tag', async () => {
    const route = await importRoute()
    const { meta } = route.head({
      match: ROMANIAN,
      loaderData: {
        tier0: detailTier0({ dataset: detailDataset({ definition_ro: '<br>' }) }),
        scopeKey: 'k',
        failed: false,
      },
    })
    expect(meta.find((entry) => entry.name === 'description')?.content).toBe(
      'Serie de date INS Tempo cu valori pe teritorii și perioade.',
    )
  })

  it('names the page a placeholder on a client-side navigation, where the dataset is still in flight', async () => {
    const route = await importRoute()
    expect(route.head({ match: ROMANIAN, loaderData: { scopeKey: 'k', failed: false } }).meta).toEqual([
      { title: 'Set de date INS — Transparenta.eu' },
      { property: 'og:title', content: 'Set de date INS — Transparenta.eu' },
      { name: 'twitter:title', content: 'Set de date INS — Transparenta.eu' },
    ])
  })
})
