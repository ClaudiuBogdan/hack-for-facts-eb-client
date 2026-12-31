import { findVisibleStudy } from '@/features/studies/registry/study-index'
import type { StudyPageData } from '@/features/studies/lib/study-page-loader'
import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'
import { hasEntityMarkdown, loadEntityMarkdownExtras, renderEntityMarkdown, type EntityMarkdownExtras, type EntityMarkdownLoaderData } from '@/features/entities/agent/entity-markdown'
import { hasCompanyMarkdown, renderCompanyMarkdown, type CompanyMarkdownExtras, type CompanyMarkdownLoaderData } from '@/features/private-companies/agent/company-markdown'
import { loadCompanyMarkdownExtras } from '@/features/private-companies/agent/company-markdown-extras'
import { renderLandingMarkdown } from '@/features/landing/agent/landing-markdown'
import { hasInsDatasetMarkdown, renderInsDatasetMarkdown } from '@/features/statistics/agent/ins-dataset-markdown'
import type { StatisticsDatasetDetailLoaderData } from '@/routes/ins/seturi/$cod'
import type { SeoLocale } from '@/lib/page-head'
import { holdsValidCnp } from '@/lib/privacy/cnp'
import { createDegradedHeaders, DEGRADED_RESPONSE_STATUS } from '@/lib/ssr/page-response'
import { getPublicHtmlCacheMode } from '@/server/public-html-cache'
import type { MarkdownRequest } from './representation'

/**
 * The server entry's markdown answers (owner's D3, 2026-11-28: a route writes
 * its own markdown from its own data; a page without a renderer answers HTML).
 *
 * Called from TanStack's server callback, after every loader has run: the route
 * already read its data and computed its head, so the markdown needs no React
 * render; a renderer's `prepare` may add reads of its own, for markdown only. The response keeps the HTML path's status and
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
  /** This view's query, re-encoded (`?year=2023`), or empty: withheld whole when it holds a valid CNP. For links only. */
  readonly search: string
  /** The matched route's own validated search: what the page read (a renderer picks its keys; never echoed raw). */
  readonly matchSearch: Readonly<Record<string, unknown>>
  /** The matched route's path params (`{ cod: 'POP107D' }`). */
  readonly params: Readonly<Record<string, string>>
  /** What `prepare` read for this request (markdown only). */
  readonly extras?: unknown
}

type MarkdownRenderer = {
  /** A page with no loader whose markdown comes from the static modules it renders (the landing): it needs no loader data. */
  readonly static?: true
  /** Whether this match's view has a markdown form (a page's other tabs may answer in HTML only). */
  readonly covers: (loaderData: unknown) => boolean
  /** Whether the read the markdown stands on failed: it then holds only a retry, and goes out as a 503 whatever the page is. */
  readonly unread?: (loaderData: unknown) => boolean
  /** Reads made for the markdown only, after the loaders (never for a browser's HTML). */
  readonly prepare?: (input: { readonly loaderData: unknown; readonly queryClient: QueryClient }) => Promise<unknown>
  readonly render: (input: RendererInput) => string
}

function studyRenderer(kind: 'article' | 'methodology' | 'demography'): MarkdownRenderer {
  return {
    covers: (data) => {
      const slug = (data as StudyPageData | undefined)?.study?.slug
      return slug === 'populatia-si-mobilitatea-romaniei' && !!findVisibleStudy(slug)
    },
    prepare: async () => {
      const { renderStudyMarkdown } = await import('@/features/studies/content/populatia-si-mobilitatea-romaniei/edition/agent')
      return (origin: string) => renderStudyMarkdown(kind, origin)
    },
    render: ({ extras, siteUrl }) => typeof extras === 'function' ? extras(siteUrl) : '',
  }
}

/** Route id → its markdown. Adding a domain's page is one entry here and its renderer beside its head. */
export const MARKDOWN_RENDERERS: Readonly<Record<string, MarkdownRenderer>> = {
  '/studii/$slug/': studyRenderer('article'),
  '/studii/$slug/metodologie': studyRenderer('methodology'),
  '/studii/$slug/demografie': studyRenderer('demography'),
  // Owner, 2 Dec 2026: the landing in markdown, from the modules the page renders (no loader).
  '/': { static: true, covers: () => true, render: (input) => renderLandingMarkdown(input) },
  '/entities/$cui': {
    covers: (loaderData) => hasEntityMarkdown(loaderData as EntityMarkdownLoaderData),
    // Owner's D2 (2026-11-28): the top spending chapters and subordinate institutions, for agents only.
    prepare: ({ loaderData, queryClient }) => loadEntityMarkdownExtras({ loaderData: loaderData as EntityMarkdownLoaderData, queryClient }),
    render: (input) =>
      renderEntityMarkdown({ ...input, loaderData: input.loaderData as EntityMarkdownLoaderData, extras: input.extras as EntityMarkdownExtras | undefined }),
  },
  '/companies/$cui': {
    // Only an open company (PRIV-GC4D): a closed one answers HTML, its `.md` a 404, and its HTML names no markdown.
    covers: (loaderData) => hasCompanyMarkdown(loaderData as CompanyMarkdownLoaderData),
    // Owner's Q1 (30 Nov 2026): who pays the company, read for agents only, under root's D6 conditions.
    prepare: ({ loaderData }) => loadCompanyMarkdownExtras({ loaderData: loaderData as CompanyMarkdownLoaderData }),
    render: (input) =>
      renderCompanyMarkdown({ ...input, loaderData: input.loaderData as CompanyMarkdownLoaderData, extras: input.extras as CompanyMarkdownExtras | undefined }),
  },
  // Owner, 6 Dec 2026: an INS dataset page for agents, from the server's own reads (no extra read); a selection's
  // markdown carries its HTML head's noindex.
  '/ins/seturi/$cod': {
    covers: (loaderData) => hasInsDatasetMarkdown(loaderData as StatisticsDatasetDetailLoaderData),
    // The page still names a set whose series failed; its markdown holds nothing of it.
    unread: (loaderData) => (loaderData as StatisticsDatasetDetailLoaderData).failed,
    render: (input) => renderInsDatasetMarkdown({ ...input, loaderData: input.loaderData as StatisticsDatasetDetailLoaderData }),
  },
}

/** The renderer for the deepest match, if it covers that match's view. */
function rendererFor(leaf: MatchLike | undefined): MarkdownRenderer | undefined {
  const entry = leaf ? MARKDOWN_RENDERERS[leaf.routeId] : undefined
  return entry && (entry.static || leaf?.loaderData !== undefined) && entry.covers(leaf?.loaderData) ? entry : undefined
}

/**
 * Whether the HTML answer of a page with a markdown twin names `Vary: Accept`.
 *
 * The paired edge rule bypasses requests for Markdown. Use the same mode-aware gate as the
 * render so only an eligible HTML response omits `Vary: Accept`. Negotiated Markdown and
 * the ordinary HTML variants retain their representation and no-store policy.
 */
export function htmlVariesOnAccept(request: Request, env: Readonly<Record<string, string | undefined>>): boolean {
  return getPublicHtmlCacheMode(request, env.CLOUDFLARE_PUBLIC_HTML) === undefined
}

/** The site's guide for agents, named on every page and markdown answer, by the type a `.txt` file is served as. */
export const DESCRIBEDBY_LINK = '</llms.txt>; rel="describedby"; type="text/plain"'

type HeadEntry = Readonly<Record<string, string | undefined>>
type MatchLike = {
  readonly routeId: string
  readonly loaderData?: unknown
  readonly meta?: readonly HeadEntry[]
  readonly links?: readonly HeadEntry[]
  readonly headScripts?: readonly HeadEntry[]
  readonly context?: { readonly locale?: string }
  readonly search?: Readonly<Record<string, unknown>>
  readonly params?: Readonly<Record<string, string>>
}

/** The page's own JSON-LD (the deepest match's head), written after the markdown as a fenced block, as Cloudflare's converter does. */
function jsonLdBlock(leaf: MatchLike): string {
  const blocks = (leaf.headScripts ?? []).filter((script) => script.type === 'application/ld+json' && script.children).map((script) => script.children)
  return blocks.length > 0 ? `\n\`\`\`json\n${blocks.join('\n')}\n\`\`\`\n` : ''
}

/** Whether the deepest matched route can answer in markdown (the HTML answer then names its alternate). */
export function hasMarkdownRenderer(router: AnyRouter): boolean {
  const matches = router.state.matches as unknown as readonly MatchLike[]
  return rendererFor(matches[matches.length - 1]) !== undefined
}

function decodeURISafe(path: string): string {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

function readHead(matches: readonly MatchLike[]): RendererInput['head'] & { readonly robots?: string } {
  let title: string | undefined
  let description: string | undefined
  let canonical: string | undefined
  let robots: string | undefined
  for (const match of matches) {
    for (const entry of match.meta ?? []) {
      if (entry.title) title = entry.title
      if (entry.name === 'description') description = entry.content
      if (entry.name === 'robots') robots = entry.content
    }
    for (const link of match.links ?? []) if (link.rel === 'canonical') canonical = link.href
  }
  return { title, description, canonical, robots }
}

/**
 * The query, re-encoded: brackets, parentheses and angle brackets cannot reach a markdown link or a header. A query
 * that holds a valid CNP is left out whole (owner, 1 Dec 2026): no agent output repeats one.
 */
function safeSearch(url: URL): string {
  const search = new URLSearchParams(url.searchParams).toString()
  return search && !holdsValidCnp(search) ? `?${search}` : ''
}

/** The HTML page's `Link` to its markdown twin, with the page's query when it may be repeated (`safeSearch`). The landing's is `/index.md`. */
export function markdownAlternateLink(url: URL): string {
  return `<${url.pathname === '/' ? '/index' : url.pathname}.md${safeSearch(url)}>; rel="alternate"; type="text/markdown"`
}

/**
 * A negotiated answer shares its URL with the HTML, and a CDN that keys HTML
 * without `Vary` (Cloudflare) could hand a cached markdown copy to a browser:
 * it is never kept. The `.md` address is its own URL and keeps the route's
 * cache headers; a 404 is never kept either.
 */
function markdownHeaders({
  base,
  body,
  html,
  keepable,
  indexable,
}: {
  readonly base: Headers
  readonly body: string
  /** The HTML page: its canonical when it has one, else this view's own address; none for a 404. */
  readonly html: { readonly url: string; readonly canonical: boolean } | null
  readonly keepable: boolean
  /** The HTML page's robots policy, carried over: a noindex variant's markdown is noindex too (D1). */
  readonly indexable: boolean
}): Headers {
  const headers = new Headers(base)
  if (!keepable) {
    headers.set('cache-control', 'private, no-store')
    headers.set('cdn-cache-control', 'no-store')
  }
  if (!indexable) headers.set('x-robots-tag', 'noindex')
  headers.set('content-type', 'text/markdown; charset=utf-8')
  const vary = headers.get('vary')?.split(',').map((field) => field.trim().toLowerCase()) ?? []
  if (!vary.includes('*') && !vary.includes('accept')) headers.append('vary', 'Accept')
  // A closed profile keeps its page policy even on the generic Markdown 404.
  if (!headers.has('content-signal')) headers.set('content-signal', CONTENT_SIGNAL)
  headers.set('x-markdown-tokens', String(Math.floor(new TextEncoder().encode(body).length / 4)))
  if (html) headers.append('link', html.canonical ? `<${html.url}>; rel="canonical"` : `<${html.url}>; rel="alternate"; type="text/html"`)
  headers.append('link', DESCRIBEDBY_LINK)
  return headers
}

/**
 * The markdown answer for a request `routeAgentRequest` marked, or null to let
 * the HTML render answer. A missing page answers a short markdown 404, and a
 * `.md` address on a page that has no markdown is a 404 too: that URL does not
 * exist.
 */
export async function respondWithMarkdown({
  router,
  request,
  responseHeaders: pageHeaders,
  status: pageStatus,
  kind,
  siteUrl,
}: {
  readonly router: AnyRouter
  readonly request: Request
  readonly responseHeaders: Headers
  readonly status: number
  readonly kind: MarkdownRequest
  /** The public origin, as the head computes it (`getRequestUrl()`), not the socket's. */
  readonly siteUrl?: string
}): Promise<Response | null> {
  const matches = router.state.matches as unknown as readonly MatchLike[]
  const leaf = matches[matches.length - 1]
  const url = new URL(request.url)
  const origin = siteUrl ?? url.origin
  const locale: SeoLocale = matches[0]?.context?.locale === 'en' ? 'en' : 'ro'
  const search = safeSearch(url)
  const htmlUrl = `${origin}${encodeURI(decodeURISafe(url.pathname))}${search}`
  const renderer = rendererFor(leaf)
  const unread = pageStatus === 200 && renderer?.unread?.(leaf?.loaderData) === true
  const status = unread ? DEGRADED_RESPONSE_STATUS : pageStatus
  const responseHeaders = new Headers(pageHeaders)
  if (unread) for (const [name, value] of Object.entries(createDegradedHeaders())) responseHeaders.set(name, value)
  const bodyFor = (body: string) => (request.method === 'HEAD' ? null : body)

  if (status === 404 || (kind === 'suffix' && !renderer && status < 400)) {
    // Never echoes the requested path: brackets and parentheses survive in a
    // path unencoded, so a crafted address would have the site itself hand an
    // agent a markdown link of someone else's choosing.
    const noMarkdown = kind === 'suffix' && status !== 404
    const body =
      locale === 'en'
        ? `# Not found\n\nThere is no ${noMarkdown ? 'markdown version of this page' : 'page at this address'}. See ${origin}/llms.txt for what the site offers.\n`
        : `# Pagina nu există\n\nNu există ${noMarkdown ? 'o versiune markdown a acestei pagini' : 'o pagină la această adresă'}. Vezi ${origin}/llms.txt pentru ce oferă site-ul.\n`
    return new Response(bodyFor(body), {
      status: 404,
      // A missing page names no HTML twin: there is none.
      headers: markdownHeaders({ base: responseHeaders, body, html: null, keepable: false, indexable: false }),
    })
  }
  if (!renderer || !leaf || (!renderer.static && !leaf.loaderData) || (status >= 500 && status !== 503)) return null

  const head = readHead(matches)
  const queryClient = (router.options.context as { queryClient: QueryClient }).queryClient
  // A HEAD sends no body: nothing more to read for it.
  const extras = renderer.prepare && request.method !== 'HEAD' && status === 200 ? await renderer.prepare({ loaderData: leaf.loaderData, queryClient }) : undefined
  const rendered = renderer.render({
    loaderData: leaf.loaderData,
    queryClient,
    extras,
    head,
    locale,
    siteUrl: origin,
    search,
    matchSearch: leaf.search ?? {},
    params: leaf.params ?? {},
  })
  const body = `${rendered}${jsonLdBlock(leaf)}`
  return new Response(bodyFor(body), {
    status,
    headers: markdownHeaders({
      base: responseHeaders,
      body,
      html: head.canonical ? { url: head.canonical, canonical: true } : { url: htmlUrl, canonical: false },
      keepable: kind === 'suffix' && status === 200 && !(url.pathname.startsWith('/studii/') && head.robots?.includes('noindex')),
      indexable: status === 200 && head.robots !== undefined && !head.robots.includes('noindex'),
    }),
  })
}
