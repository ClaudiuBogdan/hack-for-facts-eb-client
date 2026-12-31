import { dehydrate, hydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRouteWithContext, createRouter, HeadContent, Outlet, RouterProvider } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_RELEASE_ID, makeFixtureRelease, makeFixtureSnapshot, makeFixtureSnapshotEnvelope } from '@/features/pnrr/lib/pnrr-api-snapshot.fixture'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'

/**
 * `/pnrr` as its reader is sent it, while the web server's memory holds the dashboard's overview and while it does not:
 * the route's own loader, headers and head, the page rendered to HTML, and the real server entry's render callback, which
 * the framework calls once the loaders are done. Then the same page in the browser, which reads its figures itself.
 */
type RenderContext = { readonly router: ReturnType<typeof routerFor>; readonly request: Request; readonly responseHeaders: Headers }
const server = vi.hoisted(() => ({ render: null as null | ((ctx: RenderContext) => Promise<Response>), status: 200 }))
vi.mock('@tanstack/react-start/server', () => ({
  createStartHandler: (entry: (ctx: RenderContext) => Promise<Response>) => {
    server.render = entry
    return async () => new Response()
  },
  defaultStreamHandler: async ({ router, responseHeaders }: RenderContext) =>
    new Response(renderToString(<RouterProvider router={router} />), { status: router.stores.statusCode.get(), headers: responseHeaders }),
  getRequestUrl: () => new URL('https://transparenta.eu/pnrr'),
  getResponseStatus: () => server.status,
  setResponseStatus: (status: number) => void (server.status = status),
}))
vi.mock('@/lib/i18n-server-catalogs', () => ({ installServerCatalogs: () => undefined }))
vi.mock('@/lib/i18n-request-scope', () => ({ installRequestScopedI18n: () => undefined, runWithRequestI18n: <T,>(callback: () => T) => callback() }))

const api = vi.hoisted(() => ({ release: vi.fn(), totals: vi.fn() }))
vi.mock('@/features/pnrr/api/pnrr-api', () => ({
  pnrrApi: { status: async () => ({ pnrrCurrentRelease: await api.release(), pnrrCapabilities: [] }), overview: async () => api.totals() },
}))

await import('../server')
const { resetPnrrDashboardReleaseState } = await import('@/server/handlers/pnrr-dashboard-release')
const { handlePnrrOverviewRequest, readPnrrOverviewForSsr } = await import('@/server/handlers/pnrr-overview')
const { Route: PnrrRoute } = await import('./pnrr')
const { Route: PnrrLazyRoute } = await import('./pnrr.lazy')

const realWindow = globalThis.window
const apiAsked = vi.fn<(address: string) => void>()

function routerFor(href: string, queryClient: QueryClient, isServer: boolean) {
  const root = createRootRouteWithContext<{ readonly queryClient: QueryClient; readonly locale: string; readonly siteUrl: string }>()({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <HeadContent />
        <Outlet />
      </QueryClientProvider>
    ),
  })
  const page = PnrrRoute.update({ id: '/pnrr', path: '/pnrr', getParentRoute: () => root } as never).lazy(async () => PnrrLazyRoute)
  return createRouter({
    routeTree: root.addChildren([page as never]),
    history: createMemoryHistory({ initialEntries: [href] }),
    context: { queryClient, locale: 'ro', siteUrl: 'https://transparenta.eu' },
    isServer,
  })
}

/** The answer to a reader who opens `href`, and the cache its HTML hands to the browser. */
async function serverAnswer(href: string) {
  server.status = 200
  const queryClient = new QueryClient()
  // A server render has no window.
  Reflect.deleteProperty(globalThis, 'window')
  try {
    const router = routerFor(href, queryClient, true)
    await router.load()
    const headers = new Headers(router.state.matches.reduce<Record<string, string>>((all, match) => ({ ...all, ...match.headers }), {}))
    const response = await server.render!({ router, request: new Request(`https://transparenta.eu${href}`), responseHeaders: headers })
    return { response, html: new DOMParser().parseFromString(await response.text(), 'text/html'), handedOver: dehydrate(queryClient) }
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

/** Another reader's page, or its picture, has the model built. */
const buildTheOverview = () => vi.waitFor(() => expect(readPnrrOverviewForSsr({}, FIXTURE_RELEASE_ID)).not.toBeNull())

const text = (html: Document) => html.body.textContent ?? ''
/** The page's own frame and words, whatever became of its figures. */
function expectTheFrame(html: Document) {
  expect(html.querySelector('title')?.textContent).toBe('PNRR - National Recovery and Resilience Plan | Transparenta.eu')
  expect(html.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://transparenta.eu/pnrr')
  expect(html.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index,follow')
  expect(html.querySelector('h1')?.textContent).toMatch(/Plan.*National.*Recovery.*Resilience/)
  expect(text(html)).toContain('Explore the projects published in this MIPE snapshot')
  expect(html.querySelectorAll('[role="tab"]').length).toBeGreaterThanOrEqual(5)
  expect(text(html)).toContain('Ministry of Investments and European Projects')
  expect(text(html)).not.toContain('Could not load PNRR data')
}
const cardsLoading = (html: Document) => html.querySelector('[data-testid="pnrr-content-skeleton"]') !== null

let release: PnrrLiveRelease
beforeEach(() => {
  server.status = 200
  apiAsked.mockReset()
  release = makeFixtureRelease()
  api.release.mockReset().mockImplementation(async () => release)
  api.totals.mockReset().mockImplementation(async () => ({ meta: { release }, program: makeFixtureSnapshot().program }))
  resetPnrrDashboardReleaseState({
    readRelease: async () => release,
    fetchSnapshot: async () => new Response(JSON.stringify(makeFixtureSnapshotEnvelope()), { headers: { 'content-type': 'application/json' } }),
    apiBaseUrl: () => 'https://api.test',
  })
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'https://transparenta.eu')
    apiAsked(url.pathname + url.search)
    return handlePnrrOverviewRequest(new Request(url, { headers: init?.headers }))
  })
})

describe('/pnrr while the overview is missing from the server’s memory', () => {
  it('is a 503 no cache keeps, with the page’s own frame, words and head; the browser then reads the figures', async () => {
    const { response, html, handedOver } = await serverAnswer('/pnrr')

    expect(response.status).toBe(503)
    expect(Object.fromEntries(response.headers)).toMatchObject({ 'retry-after': '30', 'cache-control': 'no-store', 'cdn-cache-control': 'no-store' })
    expectTheFrame(html)
    expect(cardsLoading(html)).toBe(true)
    expect(text(html)).not.toMatch(/\d+ ?projects/)

    // The server asked its own API for the snapshot only: no read of the page's answers yet.
    expect(apiAsked).not.toHaveBeenCalled()
    const queryClient = new QueryClient()
    hydrate(queryClient, handedOver)
    render(<RouterProvider router={routerFor('/pnrr', queryClient, false)} />)

    await vi.waitFor(() => expect(document.querySelector('header')?.textContent).toMatch(/3 ?projects/))
    expect(screen.queryByTestId('pnrr-content-skeleton')).toBeNull()
    expect(apiAsked.mock.calls.map(([address]) => address)).toContainEqual(expect.stringMatching(/^\/api\/pnrr\/overview\?.*release=/))
  })

  it('is whole, and a 200, as soon as the overview is there', async () => {
    expect((await serverAnswer('/pnrr')).response.status).toBe(503)
    await buildTheOverview()

    const { response, html } = await serverAnswer('/pnrr')

    expect(response.status).toBe(200)
    expect(response.headers.has('retry-after')).toBe(false)
    expectTheFrame(html)
    expect(cardsLoading(html)).toBe(false)
    expect(html.querySelector('header')?.textContent).toMatch(/3 ?projects/)
  })

  it('stays a 200 that names no wait when only the publisher’s totals cannot be read: the figures are there', async () => {
    expect((await serverAnswer('/pnrr')).response.status).toBe(503)
    await buildTheOverview()
    api.totals.mockRejectedValue(new Error('API down'))

    const { response, html } = await serverAnswer('/pnrr')

    expect(response.status).toBe(200)
    expect(Object.fromEntries(response.headers)).toMatchObject({ 'cache-control': 'no-store' })
    expect(response.headers.has('retry-after')).toBe(false)
    expect(cardsLoading(html)).toBe(false)
  })

  it('is a 503 under its own frame when the release itself cannot be read', async () => {
    api.release.mockRejectedValue(new Error('API down'))

    const { response, html } = await serverAnswer('/pnrr')

    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe('30')
    expectTheFrame(html)
    expect(cardsLoading(html)).toBe(true)
  })
})

describe('/pnrr, unchanged', () => {
  it('is a 200 that says what a withheld release withholds', async () => {
    release = makeFixtureRelease(FIXTURE_RELEASE_ID, { state: 'abstained', limitation: 'This release is withheld.' })

    const { response, html } = await serverAnswer('/pnrr')

    expect(response.status).toBe(200)
    expect(response.headers.has('retry-after')).toBe(false)
    expect(text(html)).toContain('This release is withheld.')
  })

  it.each(['projects', 'map', 'beneficiaries', 'anomalies'])('is a 200 on its %s tab, whose rows the browser reads', async (view) => {
    const { response, html } = await serverAnswer(`/pnrr?view=${view}`)

    expect(response.status).toBe(200)
    expect(response.headers.has('retry-after')).toBe(false)
    expect(cardsLoading(html)).toBe(true)
  })

  it('has no status of its own on a visit inside the site', async () => {
    const queryClient = new QueryClient()
    render(<RouterProvider router={routerFor('/pnrr', queryClient, false)} />)

    await vi.waitFor(() => expect(document.querySelector('header')?.textContent).toMatch(/3 ?projects/))
    expect(server.status).toBe(200)
  })
})
