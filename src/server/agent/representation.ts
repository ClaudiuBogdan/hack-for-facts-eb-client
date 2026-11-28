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

/** `/entities/4267117.md` → `/entities/4267117`; null for any other path. Static `.md` files never reach the app. */
export function stripMarkdownSuffix(pathname: string): string | null {
  if (!pathname.endsWith('.md')) return null
  const stripped = pathname.slice(0, -3)
  return stripped.length > 1 && !stripped.endsWith('/') ? stripped : null
}

function rebuild(request: Request, url: string, headers: Headers): Request {
  // The server's request is the runtime's own class, not undici's: rebuilt from
  // its parts. Only GET and HEAD come here, so there is no body to carry.
  return new Request(url, { method: request.method, headers, signal: request.signal })
}

/** The request the router should see. Leaves every non-GET/HEAD request (server functions, GraphQL POSTs) alone. */
export function routeAgentRequest(request: Request): Request {
  if (request.method !== 'GET' && request.method !== 'HEAD') return request
  const accept = request.headers.get('accept')
  const url = new URL(request.url)
  const strippedPath = stripMarkdownSuffix(url.pathname)
  const markdown: MarkdownRequest | null = strippedPath !== null ? 'suffix' : prefersMarkdown(accept) ? 'accept' : null

  if (markdown) {
    const headers = new Headers(request.headers)
    headers.set('accept', 'text/html')
    headers.set(REPRESENTATION_HEADER, markdown)
    if (strippedPath !== null) url.pathname = strippedPath
    return rebuild(request, url.toString(), headers)
  }

  // A client may not set the marker itself: it only ever comes from here.
  if (request.headers.has(REPRESENTATION_HEADER) || !passesRouterHtmlCheck(accept)) {
    const headers = new Headers(request.headers)
    headers.delete(REPRESENTATION_HEADER)
    if (!passesRouterHtmlCheck(accept)) headers.set('accept', `${accept}, text/html;q=0.01`)
    return rebuild(request, request.url, headers)
  }
  return request
}

/** The marker `routeAgentRequest` set, if any. */
export function readMarkdownRequest(request: Request): MarkdownRequest | null {
  const value = request.headers.get(REPRESENTATION_HEADER)
  return value === 'accept' || value === 'suffix' ? value : null
}
