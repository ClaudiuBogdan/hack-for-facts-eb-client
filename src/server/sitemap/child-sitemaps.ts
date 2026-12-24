/**
 * The sitemap index (`/sitemap.xml`) and the generated child sitemaps (`/sitemap-<type>-<part>.xml`). Every sitemap
 * file sits at the site's root: a sitemap covers only addresses under its own folder.
 *
 * Approvals:
 * - The design: the owner on 1 Dec 2026, "Approve as reviewed". Step 1 with the server-built snapshot: the owner,
 *   "Ok, go ahead".
 * - Companies: the owner on 3 Dec 2026, "I want private companies in sitemap and seo optimized", then "Pages with
 *   substance" and "All at once" (agent-sessions/share-images-astra-20261203/DECISIONS.md, lines 65–69), reconfirmed
 *   to root; personal-data's GO with its guard changes (data repo docs/platform/privacy.md).
 * - The privacy conditions: personal-data, G1–G6.
 * - The design, the privacy verdict and the API contract (server-companies' sitemap-a/contract.md) are in
 *   docs/seo-agent-readiness.md (Sitemap).
 *
 * Who filters what:
 * - The API builds each type's list of page keys and applies the privacy filters itself: public bodies through
 *   `core.public_entities`, the name mask's sole-trader function, no code longer than 10 digits.
 * - This module is the second line. It keeps only the types it knows. It drops any key that fails its type's
 *   pattern, or whose page address holds a run of 11 or more digits. It leaves out a key whose page would not render.
 * - It lists only the types `SITEMAP_DETAIL_TYPES` releases (a comma list, set on production only, one type after
 *   another as personal-data gives each its GO), and none under the crawl guard. Every address is
 *   https://transparenta.eu.
 *
 * Responses:
 * - A failed or unusable API answer is a 503 with Retry-After, never a partial list.
 * - A list is cached no longer than the API keeps its own answer (at most an hour), with no stale-on-error.
 */

import { fetchPublicApi } from '@/lib/api/ssr-visitor'
import { PORTFOLIO_AUTHORITY_CUIS } from '@/features/public-enterprises/lib/portfolio-index'
import { INS_DATASET_CODE } from '@/features/statistics/lib/ins-share-address'
import { STUDY_INDEX } from '@/features/studies/registry/study-index'

export const SITE = 'https://transparenta.eu'
/**
 * The published studies' pages (owner, 7 Dec 2026: "Studies child sitemap", inert until a study is published). Built
 * from the bundled registry, not the API: a study is part of the build. Drafts are never listed, a local dev server
 * included (`status`, not `isStudyStatusVisible`).
 */
export const STUDIES_SITEMAP_PATH = '/sitemap-studii-1.xml'
/**
 * The learning paths and lessons, built from the bundled content like the studies. The section's hub is the reader's
 * own page and no page of the site links to a lesson, so this list is a crawler's way in (GSC-001 T5).
 */
export const LEARNING_SITEMAP_PATH = '/sitemap-learning-1.xml'
export const SECTIONS_PATH = '/sitemap-sections.xml'
export const MAX_KEYS_PER_PART = 50_000

const NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9'
const DEFAULT_RETRY_AFTER = '300'
/** How long the sections-only index is kept: an hour when detail lists are off, five minutes while the API has no lists yet. */
const SECTIONS_ONLY_TTL = 3600
const NO_API_LIST_TTL = 300
const MAX_TTL = 3600
const MAX_PARTS = 1000
/** No page address in a sitemap holds 11 or more digits in a row: a CNP has 13 (root's rule; Astra's review). */
const LONG_DIGIT_RUN = /[0-9]{11,}/u
/** The sitemap protocol's limit on a loc. */
const MAX_LOC_LENGTH = 2048

type SitemapType = {
  readonly pattern: RegExp
  readonly path: (key: string) => string
  /** Only where the page renders from a static snapshot of its own, not from a server read: a key outside it would answer 404. */
  readonly renders?: (key: string) => boolean
}

/**
 * The step-1 types, each with the API contract's key pattern and its page's address. A key is never rewritten: one
 * off its pattern is dropped.
 */
const SITEMAP_TYPES: ReadonlyMap<string, SitemapType> = new Map(
  Object.entries({
    entities: { pattern: /^[1-9][0-9]{0,9}$/u, path: (key) => `/entities/${key}` },
    'procurement-institutions': { pattern: /^[1-9][0-9]{0,9}$/u, path: (key) => `/procurement/institutions/${key}` },
    'public-enterprises': { pattern: /^[1-9][0-9]{1,9}$/u, path: (key) => `/public-enterprises/${key}` },
    'public-enterprise-authorities': {
      pattern: /^[1-9][0-9]{1,9}$/u,
      path: (key) => `/public-enterprises/authorities/${key}`,
      // The authority page renders only the portfolios of its static snapshot (root, relaying server-companies, 1 Dec).
      renders: (key) => PORTFOLIO_AUTHORITY_CUIS.has(key),
    },
    courts: { pattern: /^[A-Za-z][A-Za-z0-9]{3,63}$/u, path: (key) => `/justice/courts/${key}` },
    'ins-datasets': { pattern: INS_DATASET_CODE, path: (key) => `/ins/seturi/${encodeURIComponent(key)}` },
    'ins-territories': { pattern: /^[1-9][0-9]{0,5}$/u, path: (key) => `/ins/teritorii/${key}` },
    elections: { pattern: /^ro:[a-z]+:[0-9]{4}(?::[0-9]{4}-[0-9]{2}-[0-9]{2})?$/u, path: (key) => `/alegeri/${encodeURIComponent(key)}` },
    'election-places': { pattern: /^[1-9][0-9]{0,6}$/u, path: (key) => `/alegeri/loc/${key}` },
    // The owner, 3 Dec 2026: "I want private companies in sitemap and seo optimized" (pages with substance, all at
    // once). The API lists only the companies whose page opens (an eligible legal person in the published registry)
    // and shows a filed year or public money, with personal-data's guards; this module only checks the CUI's form.
    companies: { pattern: /^[1-9][0-9]{0,9}$/u, path: (key) => `/companies/${key}` },
  } satisfies Record<string, SitemapType>),
)

const CHILD_FILE = /^([a-z]+(?:-[a-z]+)*)-([1-9][0-9]{0,3})\.xml$/u

export type ApiFetch = (path: string) => Promise<Response>
export type SitemapContext = { readonly env: Readonly<Record<string, string | undefined>>; readonly fetchApi?: ApiFetch }

/** Every type this module can list, in the API's order. A new type needs a new privacy review (G6). */
export function knownSitemapTypes(): ReadonlySet<string> {
  return new Set(SITEMAP_TYPES.keys())
}

/**
 * The types released for listing: the known types `SITEMAP_DETAIL_TYPES` names (set on production only, one type
 * after another as each gets its privacy GO). None under the crawl guard.
 */
export function releasedTypes(env: Readonly<Record<string, string | undefined>>): ReadonlySet<string> {
  if (env.ROBOTS_DISALLOW_ALL === 'true') return new Set()
  const named = new Set((env.SITEMAP_DETAIL_TYPES ?? '').split(',').map((type) => type.trim()))
  return new Set([...SITEMAP_TYPES.keys()].filter((type) => named.has(type)))
}

/**
 * The page address of one key, or null when the type is unknown, the key fails its pattern, its page would not render,
 * or the address holds a long digit run.
 */
export function sitemapPathOf(type: string, key: string): string | null {
  const outcome = classifyKey(type, key)
  return 'path' in outcome ? outcome.path : null
}

/** A key's page address, or why it is left out: a failed guard (which means the API's own guard failed), or a page that would not render. */
function classifyKey(type: string, key: string): { readonly path: string } | { readonly left: 'guard' | 'render' } {
  const sitemapType = SITEMAP_TYPES.get(type)
  if (!sitemapType || !sitemapType.pattern.test(key)) return { left: 'guard' }
  const path = sitemapType.path(key)
  if (LONG_DIGIT_RUN.test(decodeURIComponent(path)) || (SITE + path).length > MAX_LOC_LENGTH) return { left: 'guard' }
  return sitemapType.renders && !sitemapType.renders(key) ? { left: 'render' } : { path }
}

/**
 * Seconds a shared cache may keep our answer: what is left of the API answer's public max-age (less its `Age`), at
 * most an hour. 0 when the API's answer is not public or has no life left.
 */
export function sharedTtl(cacheControl: string | null, age: string | null = null): number {
  if (!cacheControl || !/\bpublic\b/iu.test(cacheControl) || /\b(no-store|private|no-cache)\b/iu.test(cacheControl)) return 0
  const maxAge = /\bmax-age=(\d+)/iu.exec(cacheControl)
  if (!maxAge) return 0
  const elapsed = age && /^\d+$/u.test(age) ? Number(age) : 0
  return Math.max(0, Math.min(Number(maxAge[1]) - elapsed, MAX_TTL))
}

const ttlOf = (answer: Response) => sharedTtl(answer.headers.get('cache-control'), answer.headers.get('age'))

async function defaultFetchApi(path: string): Promise<Response> {
  const { getApiBaseUrl } = await import('@/config/env')
  // A redirect is never followed: it answers as a status other than 200, so the route answers 503.
  return fetchPublicApi(`${getApiBaseUrl()}${path}`, { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(10_000) })
}

function escapeXml(text: string): string {
  return text.replace(/[<>&'"]/gu, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char] ?? char)
}

function xmlResponse(body: string, ttl: number): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      // must-revalidate: no cache serves a list past the API's freshness, not even when it cannot reach us.
      'Cache-Control': ttl > 0 ? `public, max-age=${ttl}, must-revalidate` : 'no-store',
    },
  })
}

function unavailable(retryAfter: string | null): Response {
  return new Response('Sitemap temporarily unavailable\n', {
    status: 503,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': retryAfter && /^[1-9][0-9]{0,5}$/u.test(retryAfter) ? retryAfter : DEFAULT_RETRY_AFTER,
    },
  })
}

function notFound(): Response {
  return new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
}

function sitemapIndex(files: readonly string[]): string {
  const entries = files.map((file) => `  <sitemap><loc>${escapeXml(SITE + file)}</loc></sitemap>\n`).join('')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="${NAMESPACE}">\n${entries}</sitemapindex>\n`
}

function urlset(paths: readonly string[]): string {
  const entries = paths.map((path) => `  <url><loc>${escapeXml(SITE + path)}</loc></url>\n`).join('')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${NAMESPACE}">\n${entries}</urlset>\n`
}

const isCount = (value: unknown, min: number): value is number => Number.isInteger(value) && (value as number) >= min
/** The contract's part count: ceil(total / 50,000), at least 1. */
const partsFor = (total: number) => Math.max(1, Math.ceil(total / MAX_KEYS_PER_PART))
/** How many keys a part must hold: 50,000, except the last part, which holds the rest. */
const keysInPart = (total: number, part: number, parts: number) => (part < parts ? MAX_KEYS_PER_PART : total - MAX_KEYS_PER_PART * (parts - 1))
/** The name of a failure, never its message: a message can carry a URL. */
const failureName = (error: unknown) => (error instanceof Error ? error.name : typeof error)

type IndexEntry = { readonly type: string; readonly parts: number; readonly total: number }

function indexEntries(body: unknown): readonly IndexEntry[] | null {
  const types = (body as { types?: unknown } | null)?.types
  if (!Array.isArray(types)) return null
  const entries: IndexEntry[] = []
  for (const entry of types as unknown[]) {
    const { type, parts, total } = (entry ?? {}) as Record<string, unknown>
    if (typeof type !== 'string' || !isCount(parts, 1) || parts > MAX_PARTS || !isCount(total, 0) || parts !== partsFor(total)) return null
    entries.push({ type, parts, total })
  }
  return entries
}

/** The published studies' pages: the catalogue, then each study's article and the sub-pages it has. */
export async function publishedStudyPaths(): Promise<readonly string[]> {
  const published = STUDY_INDEX.filter((entry) => entry.status === 'published')
  if (published.length === 0) return []
  const { loadStudyContent } = await import('@/features/studies/registry/study-catalog')
  const studies = await Promise.all(published.map(async (entry) => (await loadStudyContent(entry.slug)).STUDY))
  return [
    '/studii',
    ...studies.flatMap((study) => [
      `/studii/${study.slug}`,
      ...(study.pages.methodology ? [`/studii/${study.slug}/metodologie`] : []),
      ...(study.pages.demography ? [`/studii/${study.slug}/demografie`] : []),
      ...(study.pages.visuals ? [`/studii/${study.slug}/sinteza`] : []),
      ...(study.pages.play ? [`/studii/${study.slug}/play`] : []),
      ...(study.pages.explorer ? [`/studii/${study.slug}/exploreaza`] : []),
      `/studii/${study.slug}/editii`,
    ]),
  ]
}

/** The files built from the site's own content, unless it is under the crawl guard: the learning pages, and the studies when one is published. */
function ownFiles(env: SitemapContext['env']): readonly string[] {
  if (env.ROBOTS_DISALLOW_ALL === 'true') return []
  return [LEARNING_SITEMAP_PATH, ...(STUDY_INDEX.some((entry) => entry.status === 'published') ? [STUDIES_SITEMAP_PATH] : [])]
}

const OWN_PATHS: Readonly<Record<string, () => Promise<readonly string[]>>> = {
  [LEARNING_SITEMAP_PATH]: async () => (await import('@/features/learning/seo/learning-sitemap')).learningSitemapPaths(),
  [STUDIES_SITEMAP_PATH]: publishedStudyPaths,
}

/** `/sitemap.xml`: the sections, the site's own content, then every part of each released, non-empty type the API lists. */
export async function respondSitemapIndex({ env, fetchApi = defaultFetchApi }: SitemapContext): Promise<Response> {
  const released = releasedTypes(env)
  const own = ownFiles(env)
  if (released.size === 0) return xmlResponse(sitemapIndex([SECTIONS_PATH, ...own]), SECTIONS_ONLY_TTL)
  let answer: Response
  try {
    answer = await fetchApi('/api/v1/sitemap')
  } catch (error) {
    console.error('[sitemap] index read failed', { error: failureName(error) })
    return unavailable(null)
  }
  // An API without the lists yet: the sections stand alone.
  if (answer.status === 404) return xmlResponse(sitemapIndex([SECTIONS_PATH, ...own]), NO_API_LIST_TTL)
  if (answer.status !== 200) {
    console.error('[sitemap] index unavailable', { status: answer.status })
    return unavailable(answer.headers.get('retry-after'))
  }
  const entries = indexEntries(await answer.json().catch(() => null))
  if (!entries) {
    console.error('[sitemap] index answer of the wrong shape')
    return unavailable(null)
  }
  const files = entries
    .filter(({ type, total }) => total > 0 && released.has(type))
    .flatMap(({ type, parts }) => Array.from({ length: parts }, (_, index) => `/sitemap-${type}-${index + 1}.xml`))
  return xmlResponse(sitemapIndex([SECTIONS_PATH, ...own, ...files]), ttlOf(answer))
}

/** `/sitemap-<type>-<part>.xml`: one part of one type's pages, from the API's list. */
export async function respondChildSitemap(file: string, { env, fetchApi = defaultFetchApi }: SitemapContext): Promise<Response> {
  const ownPaths = OWN_PATHS[`/sitemap-${file}`]
  if (ownPaths) {
    if (!ownFiles(env).includes(`/sitemap-${file}`)) return notFound()
    return xmlResponse(urlset(await ownPaths()), SECTIONS_ONLY_TTL)
  }
  const match = CHILD_FILE.exec(file)
  if (!match || !releasedTypes(env).has(match[1])) return notFound()
  const type = match[1]
  const part = Number(match[2])
  let answer: Response
  try {
    answer = await fetchApi(`/api/v1/sitemap/${type}?part=${part}`)
  } catch (error) {
    console.error('[sitemap] list read failed', { type, part, error: failureName(error) })
    return unavailable(null)
  }
  if (answer.status === 404) return notFound()
  if (answer.status !== 200) {
    console.error('[sitemap] list unavailable', { type, part, status: answer.status })
    return unavailable(answer.headers.get('retry-after'))
  }
  const body = (await answer.json().catch(() => null)) as Record<string, unknown> | null
  const keys = body?.keys
  const usable =
    body?.type === type &&
    body.part === part &&
    isCount(body.parts, part) &&
    isCount(body.total, 0) &&
    body.parts === partsFor(body.total) &&
    Array.isArray(keys) &&
    keys.length === keysInPart(body.total, part, body.parts) &&
    keys.every((key) => typeof key === 'string')
  if (!usable) {
    console.error('[sitemap] list answer of the wrong shape', { type, part })
    return unavailable(null)
  }
  const outcomes = (keys as string[]).map((key) => classifyKey(type, key))
  const paths = outcomes.flatMap((outcome) => ('path' in outcome ? [outcome.path] : []))
  // A guard drop means the API let through a key it should not have: worth a warning. A page that would not render is expected.
  const dropped = outcomes.filter((outcome) => 'left' in outcome && outcome.left === 'guard').length
  if (dropped > 0) console.warn('[sitemap] keys dropped by the guard', { type, part, dropped })
  return xmlResponse(urlset(paths), ttlOf(answer))
}
