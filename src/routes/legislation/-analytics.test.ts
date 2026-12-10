import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LegalAnalyticsArgs, LegalAnalyticsView } from '@/schemas/legal-analytics'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const fetchAnalyticsMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
}))
vi.mock('@/features/legal/api/legal-analytics-api', async () => {
  const live = await vi.importActual<typeof import('@/features/legal/api/legal-analytics-api.live')>('@/features/legal/api/legal-analytics-api.live')
  return {
    LegalAnalyticsError: live.LegalAnalyticsError,
    LEGAL_ANALYTICS_UNAVAILABLE: live.LEGAL_ANALYTICS_UNAVAILABLE,
    fetchLegalAnalytics: fetchAnalyticsMock,
  }
})

type LoaderData = { readonly seeded?: boolean; readonly analyticsUnavailable?: boolean }
type Loader = (input: { readonly context: { readonly queryClient: QueryClient }; readonly deps: { readonly search: Record<string, unknown> } }) => Promise<LoaderData>

async function importRoute() {
  const { Route } = await import('./analytics')
  return Route as unknown as { readonly loader: Loader }
}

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

const { legislationAnalyticsFixture } = await import('@/features/legal/mocks/fixtures/legislation-analytics')

/** A committed server answer of the view (the mock lane's), as the live adapter returns it. */
function answerOf(view: LegalAnalyticsView, args: LegalAnalyticsArgs) {
  const name = view === 'breakdown' && args.lens === 'issuer' ? 'breakdown-issuer' : view
  const fixture = legislationAnalyticsFixture[name as keyof typeof legislationAnalyticsFixture]
  return Promise.resolve({ data: fixture.data, layer: fixture.layer, args: fixture.args })
}

const readsMade = () => fetchAnalyticsMock.mock.calls.map((call) => [call[0] as LegalAnalyticsView, call[1] as LegalAnalyticsArgs] as const)
const viewsRead = () => readsMade().map(([view]) => view)

/** The loader of the question an address asks, on the server. */
async function loadOnServer(search: Record<string, unknown>, queryClient = new QueryClient()) {
  const route = await importRoute()
  return asServerRender(() => route.loader({ context: { queryClient }, deps: { search } }))
}

describe('/legislation/analytics loader', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    fetchAnalyticsMock.mockReset()
    fetchAnalyticsMock.mockImplementation(answerOf)
  })

  it('renders the years band\'s read on the server with the head, the summary and the chart', async () => {
    const queryClient = new QueryClient()
    await expect(loadOnServer({}, queryClient)).resolves.toEqual({ seeded: true, analyticsUnavailable: false })
    expect(readsMade()).toEqual(
      expect.arrayContaining([
        ['head', {}],
        ['summary', {}],
        ['breakdown', { lens: 'felul' }],
        ['series', { lens: 'felul' }],
      ]),
    )
    expect(viewsRead()).toHaveLength(4)
    expect(queryClient.getQueryData(['legal', 'analytics', 'series', { lens: 'felul' }])).toBeDefined()
  })

  it('reads the years band without the period, with every other filter', async () => {
    await loadOnServer({ an: '2015-2020', tip: 'lege', populatie: 'stoc', vedere: 'emitent' })
    expect(readsMade()).toEqual(
      expect.arrayContaining([
        ['summary', { population: 'stock', from: 2015, to: 2020, type: ['lege'] }],
        ['breakdown', { population: 'stock', from: 2015, to: 2020, type: ['lege'], lens: 'issuer', limit: 50 }],
        ['series', { population: 'stock', type: ['lege'], lens: 'felul' }],
      ]),
    )
    expect(viewsRead()).toHaveLength(4)
  })

  it('reads the issuers\' families and a cross by family, as the page asks them', async () => {
    await loadOnServer({ vedere: 'familie' })
    expect(readsMade()).toContainEqual(['breakdown', { lens: 'family' }])
    fetchAnalyticsMock.mockClear()
    vi.resetModules()
    await loadOnServer({ forma: 'grila', cu: 'emitent' })
    expect(readsMade()).toContainEqual(['grid', { lens: 'felul', by: 'family' }])
  })

  it('reads no chart and nothing that names acts on the acts tab', async () => {
    await expect(loadOnServer({ vedere: 'acte', ordine: 'citari' })).resolves.toEqual({ seeded: true, analyticsUnavailable: false })
    expect(viewsRead().sort()).toEqual(['head', 'series', 'summary'])
  })

  it('reads a series once when the chart is the years band\'s own read', async () => {
    await loadOnServer({ forma: 'timp' })
    expect(readsMade().filter(([view]) => view === 'series')).toEqual([['series', { lens: 'felul' }]])
    expect(viewsRead()).toHaveLength(3)
  })

  it('leaves a failed years read to the browser, and keeps the reads that answered', async () => {
    fetchAnalyticsMock.mockImplementation((view: LegalAnalyticsView, args: LegalAnalyticsArgs) =>
      view === 'series' ? Promise.reject(new Error('down')) : answerOf(view, args),
    )
    const queryClient = new QueryClient()
    await expect(loadOnServer({}, queryClient)).resolves.toEqual({ seeded: false, analyticsUnavailable: false })
    expect(queryClient.getQueryState(['legal', 'analytics', 'series', { lens: 'felul' }])).toBeUndefined()
    expect(queryClient.getQueryData(['legal', 'analytics', 'breakdown', { lens: 'felul' }])).toBeDefined()
  })

  it('starts the years read in the browser too, and returns at once', async () => {
    fetchAnalyticsMock.mockImplementation(() => new Promise(() => {}))
    const route = await importRoute()
    await expect(route.loader({ context: { queryClient: new QueryClient() }, deps: { search: { an: '2020' } } })).resolves.toEqual({})
    await vi.waitFor(() => expect(readsMade()).toContainEqual(['series', { lens: 'felul' }]))
    expect(viewsRead().sort()).toEqual(['breakdown', 'head', 'series', 'summary'])
  })
})
