import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'
import { renderEntityMarkdown, type EntityMarkdownLoaderData } from '@/features/entities/agent/entity-markdown'
import type { SeoLocale } from '@/lib/page-head'
import type { MarkdownRequest } from './representation'

/**
 * The server entry's markdown answers (owner's D3, 2026-11-28: a route writes
 * its own markdown from its own data; a page without a renderer answers HTML).
 *
 * Called from TanStack's server callback, after every loader has run: the route
 * already read its data and computed its head, so the markdown costs no extra
 * read and no React render. The response keeps the HTML path's status and
 * cache headers (the layout's `no-store`, a degraded 503's `Retry-After`, the
 * DA-name scope's `no-store`, applied later by the entry), and adds:
 * - `Content-Type: text/markdown; charset=utf-8` and `Vary: Accept`;
 * - `Content-Signal: search=yes, ai-input=yes, ai-train=no`, the owner's policy
 *   (2026-11-28), stated by the site itself so no proxy states another;
 * - `Link: <html>; rel="canonical"` and `x-markdown-tokens` (bytes / 4).
 */

/** The owner's AI policy (2026-11-28): search yes, answers yes, training no. Also in `public/robots.txt`. */
export const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=no'

type RendererInput = {
  readonly loaderData: unknown
  readonly queryClient: QueryClient
  readonly head: { readonly title?: string; readonly description?: string; readonly canonical?: string }
  readonly locale: SeoLocale
  readonly siteUrl: string
  /** This view's query, re-encoded (`?year=2023`), or empty. */
  readonly search: string
}

/** Route id → its markdown. Adding a domain's page is one line here and its renderer beside its head. */
const MARKDOWN_RENDERERS: Readonly<Record<string, (input: RendererInput) => string>> = {
  '/entities/$cui': (input) => renderEntityMarkdown({ ...input, loaderData: input.loaderData as EntityMarkdownLoaderData }),
}

type HeadEntry = Readonly<Record<string, string | undefined>>
type MatchLike = {
  readonly routeId: string
  readonly loaderData?: unknown
  readonly meta?: readonly HeadEntry[]
  readonly links?: readonly HeadEntry[]
  readonly context?: { readonly locale?: string }
}

/** Whether the deepest matched route can answer in markdown (the HTML answer then names its alternate). */
export function hasMarkdownRenderer(router: AnyRouter): boolean {
  const matches = router.state.matches as unknown as readonly MatchLike[]
  const leaf = matches[matches.length - 1]
  return Boolean(leaf && MARKDOWN_RENDERERS[leaf.routeId])
}

function decodeURISafe(path: string): string {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

function readHead(matches: readonly MatchLike[]): RendererInput['head'] {
  let title: string | undefined
  let description: string | undefined
  let canonical: string | undefined
  for (const match of matches) {
    for (const entry of match.meta ?? []) {
      if (entry.title) title = entry.title
      if (entry.name === 'description') description = entry.content
    }
    for (const link of match.links ?? []) if (link.rel === 'canonical') canonical = link.href
  }
  return { title, description, canonical }
}

/** The query, re-encoded: brackets, parentheses and angle brackets cannot reach a markdown link or a header. */
function safeSearch(url: URL): string {
  const search = new URLSearchParams(url.searchParams).toString()
  return search ? `?${search}` : ''
}

/**
 * A negotiated answer shares its URL with the HTML, and a CDN that keys HTML
 * without `Vary` (Cloudflare) could hand a cached markdown copy to a browser:
 * it is never kept. The `.md` address is its own URL and keeps the route's
 * cache headers; a 404 is never kept either.
 */
function markdownHeaders(base: Headers, body: string, htmlUrl: string, keepable: boolean): Headers {
  const headers = new Headers(base)
  if (!keepable) {
    headers.set('cache-control', 'private, no-store')
    headers.set('cdn-cache-control', 'no-store')
  }
  headers.set('content-type', 'text/markdown; charset=utf-8')
  headers.set('vary', 'Accept')
  headers.set('content-signal', CONTENT_SIGNAL)
  headers.set('x-markdown-tokens', String(Math.floor(new TextEncoder().encode(body).length / 4)))
  headers.append('link', `<${htmlUrl}>; rel="canonical"`)
  return headers
}

/**
 * The markdown answer for a request `routeAgentRequest` marked, or null to let
 * the HTML render answer. A missing page answers a short markdown 404, and a
 * `.md` address on a page that has no markdown is a 404 too: that URL does not
 * exist.
 */
export function respondWithMarkdown({
  router,
  request,
  responseHeaders,
  status,
  kind,
}: {
  readonly router: AnyRouter
  readonly request: Request
  readonly responseHeaders: Headers
  readonly status: number
  readonly kind: MarkdownRequest
}): Response | null {
  const matches = router.state.matches as unknown as readonly MatchLike[]
  const leaf = matches[matches.length - 1]
  const url = new URL(request.url)
  const locale: SeoLocale = matches[0]?.context?.locale === 'en' ? 'en' : 'ro'
  const search = safeSearch(url)
  const htmlUrl = `${url.origin}${encodeURI(decodeURISafe(url.pathname))}${search}`
  const renderer = leaf ? MARKDOWN_RENDERERS[leaf.routeId] : undefined

  if (status === 404 || (kind === 'suffix' && !renderer && status < 400)) {
    // Never echoes the requested path: brackets and parentheses survive in a
    // path unencoded, so a crafted address would have the site itself hand an
    // agent a markdown link of someone else's choosing.
    const noMarkdown = kind === 'suffix' && status !== 404
    const body =
      locale === 'en'
        ? `# Not found\n\nThere is no ${noMarkdown ? 'markdown version of this page' : 'page at this address'}. See ${url.origin}/llms.txt for what the site offers.\n`
        : `# Pagina nu există\n\nNu există ${noMarkdown ? 'o versiune markdown a acestei pagini' : 'o pagină la această adresă'}. Vezi ${url.origin}/llms.txt pentru ce oferă site-ul.\n`
    return new Response(body, { status: 404, headers: markdownHeaders(responseHeaders, body, htmlUrl, false) })
  }
  if (!renderer || !leaf?.loaderData || (status >= 500 && status !== 503)) return null

  const head = readHead(matches)
  const body = renderer({
    loaderData: leaf.loaderData,
    queryClient: (router.options.context as { queryClient: QueryClient }).queryClient,
    head,
    locale,
    siteUrl: url.origin,
    search,
  })
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: markdownHeaders(responseHeaders, body, head.canonical ?? htmlUrl, kind === 'suffix'),
  })
}
