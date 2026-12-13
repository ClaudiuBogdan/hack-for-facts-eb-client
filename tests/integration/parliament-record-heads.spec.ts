/**
 * Parliament record pages, as a crawler gets them without JavaScript (gsc-duplicates-20261207). Search Console found
 * every bill served the same shell — the title "Transparenta.eu", the H1 "Proiecte legislative", no canonical — and
 * Google folded the distinct bill 23604 (PL-x 690/2026) under 23510 (PL-x 779/2026). Each record page now names
 * itself in its server HTML: its own title, H1 and self-canonical. A bill the API does not have is a real 404.
 *
 * Server reads come from tests/fixtures/ssr-api: the two bills were recorded from the dev API for this spec (7 Dec
 * 2026); the unknown bill's null answer too. Only raw HTTP here: no browser reads to mock.
 */
import { test, expect } from '../utils/ssr-api/test'

const BILLS = [
  { key: '23604', number: 'PL-x 690/2026', words: 'Ordonanţei de urgenţă a Guvernului nr.40/2026' },
  { key: '23510', number: 'PL-x 779/2026', words: 'Ordonanţei Guvernului nr.1/2000' },
] as const

const titleOf = (html: string) => /<title>([^<]*)<\/title>/u.exec(html)?.[1] ?? null
const canonicalsOf = (html: string) => [...html.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map((match) => match[1])
const robotsOf = (html: string) => /<meta name="robots" content="([^"]*)"/u.exec(html)?.[1] ?? null
const h1sOf = (html: string) => [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gu)].map((match) => match[1]!.replace(/<[^>]+>/gu, '').trim())

test.describe('Parliament record pages - SEO (gsc-duplicates-20261207)', () => {
  test.beforeEach(async ({ mockApi }) => {
    if (mockApi.mode === 'live') test.skip()
  })

  test('two distinct bills never share a canonical, and neither is the generic shell', async ({ request }) => {
    const pages = []
    for (const bill of BILLS) {
      const response = await request.get(`/parlament/proiecte/${bill.key}`, { headers: { accept: 'text/html' } })
      expect(response.status()).toBe(200)
      const html = await response.text()
      const title = titleOf(html)
      expect(title).not.toBe('Transparenta.eu')
      expect(title).toContain(bill.number)
      expect(canonicalsOf(html)).toHaveLength(1)
      expect(canonicalsOf(html)[0]).toMatch(new RegExp(`/parlament/proiecte/${bill.key}$`, 'u'))
      expect(robotsOf(html)).toBe('index,follow')
      // The bill's own title is the page's one H1, and its text is in the server's HTML.
      const h1s = h1sOf(html)
      expect(h1s).toHaveLength(1)
      expect(h1s[0]).toContain(bill.words)
      pages.push({ title, canonical: canonicalsOf(html)[0], h1: h1s[0] })
    }
    expect(pages[0]!.canonical).not.toBe(pages[1]!.canonical)
    expect(pages[0]!.title).not.toBe(pages[1]!.title)
    expect(pages[0]!.h1).not.toBe(pages[1]!.h1)
  })

  test('a bill’s tab is crawled but not indexed, and names no canonical', async ({ request }) => {
    const html = await (await request.get(`/parlament/proiecte/${BILLS[0].key}/documente`)).text()
    expect(robotsOf(html)).toBe('noindex,follow')
    expect(canonicalsOf(html)).toEqual([])
    expect(titleOf(html)).toContain(BILLS[0].number)
  })

  test('a bill the API does not have is a real 404', async ({ request }) => {
    const response = await request.get('/parlament/proiecte/99999999')
    expect(response.status()).toBe(404)
    expect(canonicalsOf(await response.text())).toEqual([])
  })

  test('invalid vote chambers get the vote 404 before the loader runs', async ({ request }) => {
    const response = await request.get('/parlament/voturi/bad/1?lang=en')
    expect(response.status()).toBe(404)
    const html = await response.text()
    expect(h1sOf(html)).toEqual(['Vote not found'])
    expect(html).toContain('href="/parlament/voturi?lang=en"')
    expect(html).not.toContain('chamber=bad')
  })

  test('English bill tabs preserve the language without carrying filters', async ({ request }) => {
    const base = `/parlament/proiecte/${BILLS[0].key}`
    const html = await (await request.get(`${base}?lang=en&q=abc`)).text()
    const body = html.split('<main')[1]?.split('</main>')[0] ?? ''
    const links = [...body.matchAll(/<a [^>]*href="(\/parlament[^"]*)"/gu)].map((match) => match[1]!)
    expect(links.length).toBeGreaterThan(4)
    for (const href of links) expect(href).toContain('lang=en')
    for (const suffix of ['', '/documente', '/etape', '/voturi']) {
      expect(html).toContain(`href="${base}${suffix}?lang=en"`)
    }
  })

  test('member tabs and overview links preserve English', async ({ request }) => {
    const response = await request.get('/parlament/membri/1%3A2024%3A1?lang=en')
    expect(response.status()).toBe(200)
    const html = await response.text()
    expect(html).toContain('href="/parlament/membri/1%3A2024%3A1/voturi?lang=en"')
    expect(html).toMatch(/href="\/parlament\/grupuri\?judet=cluj&amp;lang=en"/u)
  })
})
