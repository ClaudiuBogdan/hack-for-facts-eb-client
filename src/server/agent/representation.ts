/**
 * Which representation a page request asks for, decided before the router
 * sees it.
 *
 * TanStack Start answers a page request whose `Accept` names neither
 * `text/html` nor `*\/*` with a 500 JSON body ("Only HTML requests are
 * supported here", `executeRouter` in `createStartHandler`). Agents send
 * `Accept: text/markdown`, `application/json` or `text/plain`, so every such
 * request failed. Here:
 * - a page request that prefers markdown (by `Accept`, or a `.md` suffix) is
 *   rewritten to an HTML request for the router and marked, so the server
 *   entry can answer it with the route's markdown, where the route has one;
 * - any other GET/HEAD whose `Accept` would fail the router's check gets
 *   `text/html` added at the lowest weight, so it is served as HTML instead of
 *   a 500. Its own types stay first, for server routes that read them.
 *
 * Owner's decision D3 (2026-11-28): markdown only from a route's own renderer
 * (no HTML-to-markdown converter); pages without one answer with HTML.
 */

export const REPRESENTATION_HEADER = 'x-transparenta-representation'

export type MarkdownRequest = 'accept' | 'suffix'

type AcceptEntry = { readonly type: string; readonly q: number }

function parseAccept(accept: string): AcceptEntry[] {
  return accept.split(',').flatMap((part) => {
    const [rawType, ...params] = part.trim().toLowerCase().split(';')
    const type = rawType?.trim()
    if (!type) return []
    const qParam = params.map((param) => param.trim()).find((param) => param.startsWith('q='))
    const q = qParam === undefined ? 1 : Number(qParam.slice(2))
    return [{ type, q: Number.isFinite(q) ? q : 0 }]
  })
}

/** `text/markdown` asked for, and at least as strongly as `text/html`. Browsers never ask for it. */
export function prefersMarkdown(accept: string | null): boolean {
  if (!accept) return false
  const entries = parseAccept(accept)
  const weight = (type: string) => Math.max(-1, ...entries.filter((entry) => entry.type === type).map((entry) => entry.q))
  const markdown = weight('text/markdown')
  return markdown > 0 && markdown >= weight('text/html')
}

/** The router's own test (`executeRouter`): a part that starts with `*\/*` or `text/html`. A missing header counts as `*\/*`. */
export function passesRouterHtmlCheck(accept: string | null): boolean {
  const parts = (accept || '*/*').split(',')
  return ['*/*', 'text/html'].some((mime) => parts.some((part) => part.trim().startsWith(mime)))
}

/**
 * The pages that have a markdown form, by path (kept in step with the
 * renderers in `markdown-response.ts`). Only these take a `.md` address: on
 * any other path a `.md` suffix is left alone, so it can never alias a JSON or
 * image route (`/ai/entities-parameters.json.md`).
 */
// A company is addressed by its digits only (`/companies/1590082.md`): the analysis and search pages have no markdown.
// An INS dataset by its code (`/ins/seturi/POP107D.md`), as the page addresses it; the hub and the catalogue have no markdown.
const MARKDOWN_PAGE_PATHS: readonly RegExp[] = [
  /^\/studii\/[^/.]+(?:\/(?:metodologie|demografie))?$/u,
  /^\/entities\/[^/.]+$/u,
  /^\/companies\/\d+$/u,
  /^\/ins\/seturi\/[^/.]+$/u,
]

/** `/entities/4267117.md` → `/entities/4267117`, `/index.md` → `/` (the landing); null for any other path. Static `.md` files never reach the app. */
export function stripMarkdownSuffix(pathname: string): string | null {
  if (pathname === '/index.md') return '/'
  if (!pathname.endsWith('.md')) return null
  const stripped = pathname.slice(0, -3)
  return MARKDOWN_PAGE_PATHS.some((pattern) => pattern.test(stripped)) ? stripped : null
}

/**
 * Whether the router may render this path: not an API or a server function
 * (those keep the `Accept` their client sent, untouched). Image and JSON server
 * routes (`share-image.png`, `portfolio.json`) ignore `Accept`, so the lowest-
 * weight `text/html` added below changes nothing for them, while any path the
 * router does render (a page, or the 404 for `/national-budget.md`) is served
 * instead of TanStack's 500.
 */
function looksLikePage(pathname: string): boolean {
  return !/^\/(api|backend|_serverFn|_build|assets)(\/|$)/u.test(pathname)
}

/** What the runtime hangs on its request besides the Fetch API's own fields (Nitro/srvx: the client IP, the runtime). */
const REQUEST_EXTENSIONS = ['ip', 'runtime', 'waitUntil', 'context'] as const

function withHeaders(request: Request, url: string, headers: Headers): Request {
  // The server's request is the runtime's own class, not undici's: rebuilt from
  // its parts. Only GET and HEAD come here, so there is no body to carry; the
  // runtime's extensions are carried over, so nothing downstream loses them.
  const rebuilt = new Request(url, { method: request.method, headers, signal: request.signal })
  for (const key of REQUEST_EXTENSIONS) {
    const value = (request as unknown as Record<string, unknown>)[key]
    if (value !== undefined) Object.defineProperty(rebuilt, key, { value, configurable: true, enumerable: true })
  }
  return rebuilt
}

/** The request the router should see. Leaves every non-GET/HEAD request (server functions, GraphQL POSTs) alone. */
export function routeAgentRequest(request: Request): Request {
  if (request.method !== 'GET' && request.method !== 'HEAD') return request
  const accept = request.headers.get('accept')
  const url = new URL(request.url)
  const page = looksLikePage(url.pathname)
  const strippedPath = stripMarkdownSuffix(url.pathname)
  const markdown: MarkdownRequest | null = strippedPath !== null ? 'suffix' : page && prefersMarkdown(accept) ? 'accept' : null

  if (markdown) {
    const headers = new Headers(request.headers)
    headers.set('accept', 'text/html')
    headers.set(REPRESENTATION_HEADER, markdown)
    if (strippedPath !== null) url.pathname = strippedPath
    return withHeaders(request, url.toString(), headers)
  }

  // A client may not set the marker itself: it only ever comes from here.
  const fallback = page && !passesRouterHtmlCheck(accept)
  if (request.headers.has(REPRESENTATION_HEADER) || fallback) {
    const headers = new Headers(request.headers)
    headers.delete(REPRESENTATION_HEADER)
    if (fallback) headers.set('accept', `${accept}, text/html;q=0.01`)
    return withHeaders(request, request.url, headers)
  }
  return request
}

/** The marker `routeAgentRequest` set, if any. */
export function readMarkdownRequest(request: Request): MarkdownRequest | null {
  const value = request.headers.get(REPRESENTATION_HEADER)
  return value === 'accept' || value === 'suffix' ? value : null
}
