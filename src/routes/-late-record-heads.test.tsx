import { createMemoryHistory, createRouter, HeadContent, RouterContextProvider, type AnyRoute } from '@tanstack/react-router'
import { getSsrStatus } from '@tanstack/react-router/ssr/server'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * What a crawler is sent when the API fails or is late (GSC-001): the site's real route tree, each route's own loader
 * and `head`, and a `fetch` that fails or never answers. A record page that could not read its record is a 503 with the
 * site's generic head: never a 200 named by its address, never `noindex` — but for a single direct purchase, which is
 * open to search only once read and cleared. The 503's headers are the server entry's
 * (`src/server.degraded-headers.test.ts`).
 */

// The switch on, the harder case: an unread purchase stays out of search with it too. Off, every such page does (PROC-007).
vi.mock('@/features/procurement/lib/purchase-records-search', () => ({ PURCHASE_RECORDS_IN_SEARCH: true }))

const request = vi.hoisted(() => ({ setResponseStatus: vi.fn(), getRequestUrl: () => new URL('https://transparenta.eu/') }))
vi.mock('@tanstack/react-start/server', () => request)
vi.mock('@/lib/user-preferences', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-preferences')>()),
  readRequestCookie: async () => null,
  readUserCurrencyPreference: async () => 'RON',
  readUserInflationAdjustedPreference: async () => false,
}))
vi.mock('@/components/data-trust/page-notice-cookie', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/data-trust/page-notice-cookie')>()),
  readDismissedNotices: async () => [],
}))
vi.mock('@/config/env', () => ({
  env: { VITE_APP_ENVIRONMENT: 'test', VITE_API_URL: 'http://api.test', NODE_ENV: 'test' },
  getSiteUrl: () => 'https://transparenta.eu',
  getApiBaseUrl: () => 'http://api.test',
  getRuntimeConfigBootstrapScript: () => '',
  isNgoRegistryEnabled: () => false,
  isAnafSecondaryLinksEnabled: () => false,
}))
const quiet = vi.hoisted(() => ({ verbose: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => quiet, logger: quiet }))

// The request's stand-in, loaded before the loaders ask for it: two concurrent first imports do not both get the mock.
await import('@tanstack/react-start/server')
Object.assign((await import('@lingui/core')).i18n, { messages: {} })
const { createQueryClient } = await import('@/lib/queryClient')
const { routeTree } = await import('@/routeTree.gen')

function everyRoute(route: AnyRoute): AnyRoute[] {
  return [route, ...Object.values((route.children ?? {}) as Record<string, AnyRoute>).flatMap(everyRoute)]
}
const routerFor = (href: string) =>
  createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [href] }),
    context: { queryClient: createQueryClient() },
    isServer: true,
  })
routerFor('/')
for (const route of everyRoute(routeTree as unknown as AnyRoute)) {
  if (route.id === '__root__') continue
  // The page's own code: only its loader, headers and head run here.
  route.lazyFn = undefined
  route.options.component = undefined
}

const realWindow = globalThis.window
const realSetTimeout = globalThis.setTimeout
/** The API refuses every read. */
const failing: typeof fetch = async () =>
  new Response('{"errors":[{"message":"down","extensions":{"code":"INTERNAL_SERVER_ERROR"}}]}', { status: 500, headers: { 'content-type': 'application/json' } })
/** The API never answers: a read ends at its own deadline. */
const waiting: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
  })

beforeEach(() => {
  request.setResponseStatus.mockReset()
  // A server render has no window.
  Reflect.deleteProperty(globalThis, 'window')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
})

/** The answer the server sends for `href` while the API does what `api` does. */
async function serverAnswer(href: string, api: typeof fetch) {
  vi.stubGlobal('fetch', api)
  vi.useFakeTimers()
  const router = routerFor(href)
  let settled = false
  const loading = router.load().finally(() => {
    settled = true
  })
  // The deadlines run on the fake clock; the loaders' own imports need the real one.
  while (!settled) {
    await vi.advanceTimersByTimeAsync(250)
    await new Promise<void>((resolve) => realSetTimeout(resolve, 0))
  }
  await loading
  vi.useRealTimers()
  const html = renderToString(
    <RouterContextProvider router={router}>
      <HeadContent />
    </RouterContextProvider>,
  )
  const tag = (pattern: RegExp) => pattern.exec(html)?.[1]
  return {
    status: getSsrStatus(router) === 200 ? (request.setResponseStatus.mock.lastCall?.[0] ?? 200) : getSsrStatus(router),
    title: tag(/<title>([^<]*)<\/title>/u),
    canonical: tag(/<link rel="canonical" href="([^"]*)"/u),
    robots: tag(/<meta name="robots" content="([^"]*)"/u),
    ogUrl: tag(/<meta property="og:url" content="([^"]*)"/u),
  }
}

const RECORDS = [
  '/alegeri/ro:european:2007',
  '/alegeri/contest/ro:local:2024:2024-06-09:mayor:uat:54975',
  '/alegeri/loc/54975',
  '/ins/seturi/POP107D',
  '/ins/teritorii/54975',
  '/public-enterprises/13267213',
  '/procurement/institutions/4305857',
  '/procurement/suppliers/1590082',
  '/procurement/contract-awards/elicitatie_api_pub:ca:100548706:106357678',
  '/procurement/direct-acquisitions/0826e7b2fec92137738531e984cc76e1aa9b55568defce3b6eb2215e2452e8b7',
  '/procurement/direct-acquisitions/137738531',
  // A category under a division: only the API names it.
  '/procurement/analytics?cpv=336',
  // A court the site's own list does not name.
  '/justice/courts/TribunalulNOU',
  // Codes only the API's list holds, and one that no list does: the server cannot tell them apart.
  '/classifications/functional/65.06.01',
  '/classifications/economic/20.04.01',
  '/classifications/economic/1',
  '/maps/public/73dyMJXG1FLg',
] as const

/** A failed read is these pages' own error; a late one had no limit (NGOs 15 s, city halls over a minute). */
const LATE_ONLY = ['/primarie/4305857', '/primarie/4305857?view=ins', '/ngos/30339344', '/ngos/registry/3460-A-2026'] as const

const UNREAD = { status: 503, title: 'Transparenta.eu', canonical: undefined, robots: undefined, ogUrl: undefined }
/** A single direct purchase is out of search until it is read and cleared, and says so on its 503. */
const unreadOf = (href: string) => (href.startsWith('/procurement/direct-acquisitions/') ? { ...UNREAD, robots: 'noindex,follow' } : UNREAD)

describe('a record page whose read had no limit, when the API is late', () => {
  it.each(LATE_ONLY)('%s is a 503 under the site’s own head', async (href) => {
    expect(await serverAnswer(href, waiting)).toEqual(UNREAD)
  })
})

it('a public map the API does not have is a 404 after one read: a second would run into the limit', async () => {
  const api = vi.fn<typeof fetch>(
    async () => new Response('{"ok":false,"error":"NotFoundError","message":"Public map not found"}', { status: 404, headers: { 'content-type': 'application/json' } }),
  )
  expect(await serverAnswer('/maps/public/73dyMJXG1FLg', api)).toMatchObject({ status: 404, title: 'Transparenta.eu' })
  expect(api).toHaveBeenCalledOnce()
})

describe.each([
  ['fails', failing],
  ['is late', waiting],
] as const)('a record page when the API %s', (_when, api) => {
  it.each(RECORDS)('%s is a 503 under the site’s own head', async (href) => {
    expect(await serverAnswer(href, api)).toEqual(unreadOf(href))
  })

  it('/justice/courts/TribunalulCLUJ, a court the site names itself, keeps its name and its address', async () => {
    expect(await serverAnswer('/justice/courts/TribunalulCLUJ', api)).toMatchObject({
      status: 200,
      title: 'Tribunalul Cluj — Justiție — Transparenta.eu',
      canonical: 'https://transparenta.eu/justice/courts/TribunalulCLUJ',
    })
  })

  it.each([
    ['/classifications/functional/65', '65 Învățământ — Clasificația funcțională — Transparenta.eu'],
    ['/classifications/economic/20', '20 Bunuri si servicii — Clasificația economică — Transparenta.eu'],
  ])('%s, a code of the site’s own list, keeps its name and its address', async (href, title) => {
    expect(await serverAnswer(href, api)).toMatchObject({ status: 200, title, canonical: `https://transparenta.eu${href}`, robots: 'index,follow' })
  })

  it('/parlament, a page the site names itself, stays in the index', async () => {
    expect(await serverAnswer('/parlament', api)).toMatchObject({ status: 200, canonical: 'https://transparenta.eu/parlament', robots: 'index,follow' })
  })
})
