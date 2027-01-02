import '@/lib/install-url-state-codec'
import {
  createStartHandler,
  defaultStreamHandler,
  getRequestUrl,
  getResponseStatus,
  setResponseStatus,
} from '@tanstack/react-start/server'
import { getSsrStatus } from '@tanstack/react-router/ssr/server'
import type { Register } from '@tanstack/react-router'
import type { RequestHandler } from '@tanstack/react-start/server'
import { installServerCatalogs } from '@/lib/i18n-server-catalogs'
import {
  installRequestScopedI18n,
  runWithRequestI18n,
} from '@/lib/i18n-request-scope'
import { createDegradedHeaders, DEGRADED_RESPONSE_STATUS } from '@/lib/ssr/page-response'
import { resolveSsrResponseStatus } from '@/lib/ssr/response-status'
import { withDaNameScope } from '@/lib/ssr/da-name-scope'
import { withVisitorScope } from '@/server/visitor-scope'
import { uncachedWhenLocationHoldsCnp } from '@/lib/ssr/personal-code-redirect'
import { CONTENT_SIGNAL, DESCRIBEDBY_LINK, hasMarkdownRenderer, htmlVariesOnAccept, markdownAlternateLink, respondWithMarkdown } from '@/server/agent/markdown-response'
import { env, getRuntimeConfigBootstrapScript } from '@/config/env'
import { createStudyReader } from '@/server/study-pages'
import { finalizePublicHtml, getPublicHtmlCacheMode } from '@/server/public-html-cache'
import { refuseRequest } from '@/server/request-method'
import { readMarkdownRequest, routeAgentRequest, stripMarkdownSuffix } from '@/server/agent/representation'

installRequestScopedI18n()
installServerCatalogs()

/**
 * The default TanStack Start server entry, plus six things:
 * - a method the address does not take is answered here
 *   (`src/server/request-method.ts`), before any route runs;
 * - each request gets its own Lingui state (`lib/i18n-request-scope.ts`), so
 *   concurrent renders keep their own language and catalogs;
 * - a status a loader set with `setResponseStatus` (the entity page's "served
 *   past the SSR deadline" 503) gives way to the router's own 404 or 500, which
 *   Start alone would overwrite. See `src/lib/ssr/response-status.ts`. Every
 *   such 503 names when to come back (`Retry-After`, the route's own where it
 *   names one) and is kept by no cache, whatever its route's headers;
 * - a render that names a direct-purchase supplier goes out `no-store`, so no
 *   cache keeps the name (root ruling 2026-11-22 under API 22a47bb2). See
 *   `src/lib/ssr/da-name-scope.ts`;
 * - agents: a page asked for in markdown (`Accept: text/markdown`, or a `.md`
 *   address) answers with its route's markdown where the route has one, and any
 *   other `Accept` an agent sends gets HTML instead of Start's 406
 *   (`src/server/agent/`). Every page states the site's AI policy
 *   (`Content-Signal`, unless the page states its own) and points to
 *   `/llms.txt`; a page with markdown names it and varies on `Accept`;
 * - no cache keeps a redirect to an address holding a valid CNP
 *   (`src/lib/ssr/personal-code-redirect.ts`, owner 1 Dec 2026).
 */
const startFetch: RequestHandler<Register> = createStartHandler(async (ctx) => {
  const { router } = ctx
  const status = resolveSsrResponseStatus({
    routerStatus: getSsrStatus(router),
    responseStatus: getResponseStatus(),
  })
  if (status !== getResponseStatus()) setResponseStatus(status)
  if (status === DEGRADED_RESPONSE_STATUS) {
    // The routes' headers merge key by key: a CDN directive of a layout's own would outlive a `no-store` for browsers.
    const ownWait = ctx.responseHeaders.get('Retry-After')
    for (const [name, value] of Object.entries({ ...createDegradedHeaders(), 'CDN-Cache-Control': 'no-store' })) ctx.responseHeaders.set(name, value)
    if (ownWait) ctx.responseHeaders.set('Retry-After', ownWait)
  } else if (status === 404) {
    // An address below a page runs that page's loader, which may name a wait: a missing address has nothing to come back for.
    ctx.responseHeaders.delete('Retry-After')
  }

  // Only a GET or HEAD this entry marked itself (`routeAgentRequest` drops a client's own marker on those).
  const isRead = ctx.request.method === 'GET' || ctx.request.method === 'HEAD'
  const markdownRequest = isRead ? readMarkdownRequest(ctx.request) : null
  if (markdownRequest) {
    const markdown = await respondWithMarkdown({
      router,
      request: ctx.request,
      responseHeaders: ctx.responseHeaders,
      status,
      kind: markdownRequest,
      // The origin the head uses (Start honours x-forwarded-proto), so markdown links never say http:// where the head says https://.
      siteUrl: getRequestUrl().origin,
    })
    if (markdown) return markdown
  }

  // The site's policy, unless the page states its own (a closed company page: no search, no AI input; PRIV-GC4D).
  if (!ctx.responseHeaders.has('content-signal')) ctx.responseHeaders.set('content-signal', CONTENT_SIGNAL)
  ctx.responseHeaders.append('link', DESCRIBEDBY_LINK)
  if (hasMarkdownRenderer(router)) {
    // Not on a render Cloudflare may share (the landing): see htmlVariesOnAccept.
    if (htmlVariesOnAccept(ctx.request, process.env)) ctx.responseHeaders.append('vary', 'Accept')
    ctx.responseHeaders.append('link', markdownAlternateLink(new URL(ctx.request.url)))
  }

  return defaultStreamHandler(ctx)
})

const readStudy = createStudyReader()
function studySettings() {
  return {
    site: env.VITE_SITE_URL,
    environment: env.VITE_APP_ENVIRONMENT,
    bootstrap: getRuntimeConfigBootstrapScript(),
    trial: env.VITE_WEBMCP_ORIGIN_TRIAL_TOKEN,
    widget: env.VITE_APP_ENVIRONMENT === 'production' ? env.VITE_BETTER_STACK_STATUS_WIDGET_ID : undefined,
  }
}

const fetch: RequestHandler<Register> = async (
  ...args: Parameters<typeof startFetch>
) => {
  const [request, ...rest] = args
  const refused = refuseRequest(request)
  if (refused) return refused

  const url = new URL(request.url)
  // Use the incoming query before the router normalizes repeated parameters and encoding.
  if (url.pathname === '/ong' && (request.method === 'GET' || request.method === 'HEAD')) {
    return uncachedWhenLocationHoldsCnp(new Response(null, {
      status: 301,
      headers: { location: `/ngos${url.search}` },
    }))
  }

  if (import.meta.env.PROD && url.pathname.startsWith('/studii/')) {
    const response = await readStudy(request, studySettings)
    if (response) return response
  }

  const cacheMode = getPublicHtmlCacheMode(request, process.env.CLOUDFLARE_PUBLIC_HTML)
  // Access and ingress have already run. The shareable render sees only its address and a fixed HTML representation.
  // In particular neither an Access cookie, a Clerk session nor a future unkeyed request header can enter its HTML.
  const routed = cacheMode
    ? new Request(request.url, { headers: { accept: 'text/html' }, signal: request.signal })
    : routeAgentRequest(request)
  let response: Response
  try {
    response = await withVisitorScope(request, () =>
      runWithRequestI18n(() => withDaNameScope(async () =>
        finalizePublicHtml(await startFetch(routed, ...rest), cacheMode !== undefined, cacheMode === 'homepage'))))
  } catch (error) {
    // The reader left before the page was ready: Start rejects with the closed connection, and Nitro would log that as
    // an error of the server's. Nobody reads this answer, and Nitro's route cache keeps nothing at or above 400.
    if (request.signal.aborted) return new Response(null, { status: 499 })
    throw error
  }
  return uncachedWhenLocationHoldsCnp(readMarkdownRequest(routed) === 'suffix' ? keepMarkdownSuffix(response) : response)
}

/**
 * A `.md` address the router redirects (`/entities/RO4267117.md` → the digits)
 * keeps asking for markdown: the router saw the address without its suffix, so
 * its `Location` gets the `.md` back, unless the page it moved to has no
 * markdown (`/entities/10874881.md` → a state enterprise's page).
 */
function keepMarkdownSuffix(response: Response): Response {
  const location = response.headers.get('location')
  if (response.status < 300 || response.status >= 400 || !location) return response
  const url = new URL(location, 'http://placeholder.invalid')
  if (url.pathname.endsWith('.md')) return response
  url.pathname = `${url.pathname}.md`
  if (stripMarkdownSuffix(url.pathname) === null) return response
  const headers = new Headers(response.headers)
  headers.set('location', location.startsWith('/') ? `${url.pathname}${url.search}${url.hash}` : url.toString())
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

export default { fetch }
