import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * A page a loader marked as a 503 (`page-response.ts`) goes out with `Retry-After` and in no cache, whatever headers its
 * route names, through the real server entry's render callback. The framework calls it after `router.load()`, with the
 * routes' headers already merged; here it is called with a router that holds only what the entry reads.
 */
type RenderContext = { readonly router: unknown; readonly request: Request; readonly responseHeaders: Headers }
const start = vi.hoisted(() => ({
  render: null as null | ((ctx: RenderContext) => Promise<Response>),
  loaderStatus: 200,
}))

vi.mock('@tanstack/react-start/server', () => ({
  createStartHandler: (render: (ctx: RenderContext) => Promise<Response>) => {
    start.render = render
    return async () => new Response()
  },
  defaultStreamHandler: async ({ router, responseHeaders }: { readonly router: ReturnType<typeof routerWith>; readonly responseHeaders: Headers }) =>
    new Response('<html>…</html>', { status: router.stores.statusCode.get(), headers: responseHeaders }),
  getRequestUrl: () => new URL('https://transparenta.eu/alegeri/ro:european:2007'),
  getResponseStatus: () => start.loaderStatus,
}))
vi.mock('@/lib/i18n-server-catalogs', () => ({ installServerCatalogs: () => undefined }))
vi.mock('@/lib/i18n-request-scope', () => ({ installRequestScopedI18n: () => undefined, runWithRequestI18n: <T>(callback: () => T) => callback() }))

await import('./server')

function routerWith(status: number) {
  let current = status
  return { stores: { statusCode: { get: () => current, set: (next: number) => void (current = next) } }, state: { matches: [] } }
}

const answer = (routerStatus: number, own: Record<string, string> = {}) =>
  start.render!({
    router: routerWith(routerStatus),
    request: new Request('https://transparenta.eu/alegeri/ro:european:2007'),
    // As a route's own headers and the layout's leave them.
    responseHeaders: new Headers({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 's-maxage=600', ...own }),
  })

describe('src/server.ts, a page served as a 503', () => {
  beforeEach(() => {
    start.loaderStatus = 200
  })

  it('names when to come back, and is kept by no cache', async () => {
    start.loaderStatus = 503
    const response = await answer(200)
    expect(response.status).toBe(503)
    expect(Object.fromEntries(response.headers)).toMatchObject({ 'retry-after': '5', 'cache-control': 'no-store', 'cdn-cache-control': 'no-store' })
  })

  it('keeps the wait of a page that knows its own', async () => {
    start.loaderStatus = 503
    const response = await answer(200, { 'Retry-After': '30' })
    expect(Object.fromEntries(response.headers)).toMatchObject({ 'retry-after': '30', 'cache-control': 'no-store', 'cdn-cache-control': 'no-store' })
  })

  it('a page the server read, or one that does not exist, keeps its route’s headers', async () => {
    const whole = await answer(200)
    expect(whole.headers.get('cdn-cache-control')).toBe('s-maxage=600')
    expect(whole.headers.has('retry-after')).toBe(false)
    start.loaderStatus = 503
    expect((await answer(404)).headers.has('retry-after')).toBe(false)
    // An address below a page (`/pnrr/unknown`) runs that page's loader and is a 404: nothing to come back for.
    expect((await answer(404, { 'Retry-After': '30' })).headers.has('retry-after')).toBe(false)
  })
})
