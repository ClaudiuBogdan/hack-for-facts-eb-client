import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * `public/sitemap-sections.xml`, the first file of the sitemap index (`/sitemap.xml`), lists the site's section front doors and nothing else.
 * - Owner, 1 Dec 2026, by the question tool: "32 now, design all types".
 * - personal-data reviewed it the same day: GO for exactly these 32, provided the digit and query bans below stay.
 * - Owner, 10 Dec 2026, by the question tool: add /parlament/voturi, /parlament/proiecte and /parlament/grupuri (35).
 *   personal-data cleared exactly these three the day before; a record- or member-level address needs a new review.
 * - 22 Dec 2026: include /connect/mcp, a public integration guide with no record identifiers.
 * - Detail pages are in the generated child sitemaps (`src/server/sitemap/child-sitemaps.ts`), each type released after
 *   its own privacy GO.
 * The inclusion rule, and the pages checked and left out, are in docs/seo-agent-readiness.md (Sitemap).
 */

const ROOT = path.resolve(__dirname, '../../..')
const SITEMAP = readFileSync(path.join(ROOT, 'public/sitemap-sections.xml'), 'utf8')
const ROUTE_TREE = readFileSync(path.join(ROOT, 'src/routeTree.gen.ts'), 'utf8')
const ORIGIN = 'https://transparenta.eu'

const SECTION_PATHS = [
  '/',
  '/national-budget',
  '/national-budget/analytics',
  '/classifications/functional',
  '/classifications/economic',
  '/public-institutions',
  '/map',
  '/procurement',
  '/procurement/analytics',
  '/pnrr',
  '/companies',
  '/companies/analytics',
  '/ngos',
  '/public-enterprises',
  '/parlament',
  '/parlament/voturi',
  '/parlament/proiecte',
  '/parlament/grupuri',
  '/parlament/comisii',
  '/parlament/agenda',
  '/parlament/stenograme',
  '/legislation',
  '/legislation/search',
  '/legislation/changes',
  '/legislation/analytics',
  '/justice',
  '/justice/analytics',
  '/justice/echr',
  '/alegeri',
  '/alegeri/analize',
  '/ins',
  '/ins/seturi',
  '/ins/comparatii',
  '/provocare',
  '/connect/mcp',
  '/privacy',
  '/terms',
  '/cookie-policy',
]

/** A bare path made of lower-case words and hyphens: no digit, query, fragment or trailing slash. */
const BARE_PATH = /^\/(?:[a-z]+(?:-[a-z]+)*(?:\/[a-z]+(?:-[a-z]+)*)*)?$/u
const PRIVATE_AREAS = ['/development', '/admin', '/settings', '/sign-in', '/sign-up', '/alerts', '/api', '/share', '/unsubscribe', '/certificates']

function urlsetBody(xml: string): string {
  const match = /^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">([\s\S]*)<\/urlset>\s*$/u.exec(xml)
  if (!match) throw new Error('not one sitemaps.org urlset')
  return match[1]
}

function listedPaths(xml: string): string[] {
  return [...urlsetBody(xml).matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, loc]) => {
    expect(loc.startsWith(`${ORIGIN}/`)).toBe(true)
    return loc.slice(ORIGIN.length)
  })
}

describe('public/sitemap-sections.xml', () => {
  it('is one urlset in the sitemaps.org namespace, not an index', () => {
    expect(() => urlsetBody(SITEMAP)).not.toThrow()
    expect(SITEMAP).not.toContain('<sitemapindex')
  })

  it('holds one loc per url and nothing else: no lastmod, changefreq or priority', () => {
    const rest = urlsetBody(SITEMAP).replace(/<url>\s*<loc>[^<]+<\/loc>\s*<\/url>/gu, '')
    expect(rest.trim()).toBe('')
  })

  it('lists exactly the 38 reviewed section pages', () => {
    expect(listedPaths(SITEMAP)).toEqual(SECTION_PATHS)
  })

  it.each(SECTION_PATHS)('%s is a bare path outside private areas', (page) => {
    expect(page).toMatch(BARE_PATH)
    expect(PRIVATE_AREAS.some((area) => page === area || page.startsWith(`${area}/`))).toBe(false)
  })

  it.each(SECTION_PATHS)('%s is a page in the route tree', (page) => {
    const fullPaths = new Set([...ROUTE_TREE.matchAll(/fullPath: '([^']*)'/gu)].map(([, fullPath]) => fullPath))
    expect(fullPaths.has(page) || fullPaths.has(`${page}/`)).toBe(true)
  })
})
