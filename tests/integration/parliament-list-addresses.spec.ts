/**
 * The Parliament lists' own addresses (owner, 9 Dec 2026). The votes, bills and members lists left
 * `/parlament?tab=…` for `/parlament/voturi`, `/parlament/proiecte` and `/parlament/grupuri`; `/parlament/membri`
 * joined the members list. Every old address answers 301 on the server in one hop, to an address that answers 200
 * itself, with the list's filters and the language kept and what the list cannot read dropped. The new addresses name
 * themselves in their server HTML: one h1, a self-canonical, and an English canonical with `?lang=en`.
 *
 * Raw HTTP, including the anonymous vote and bill fixtures supplied by the SSR test server.
 */
import { test, expect } from '../utils/integration-base'

const canonicalsOf = (html: string) => [...html.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map((match) => match[1])
const robotsOf = (html: string) => /<meta name="robots" content="([^"]*)"/u.exec(html)?.[1] ?? null
const h1sOf = (html: string) => [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gu)].map((match) => match[1]!.replace(/<[^>]+>/gu, '').trim())

const LEGACY: ReadonlyArray<{ readonly from: string; readonly path: string; readonly search: Readonly<Record<string, string>> }> = [
  { from: '/parlament?tab=voturi', path: '/parlament/voturi', search: {} },
  { from: '/parlament?tab=voturi&chamber=senat&outcome=junk&page=2&lang=en', path: '/parlament/voturi', search: { chamber: 'senat', page: '2', lang: 'en' } },
  { from: '/parlament?tab=proiecte&q=buget&billType=guvern', path: '/parlament/proiecte', search: { q: 'buget', billType: 'guvern' } },
  { from: '/parlament?tab=grupuri&judet=cluj', path: '/parlament/grupuri', search: { judet: 'cluj' } },
  { from: '/parlament?tab=membri&find=1&lang=en', path: '/parlament/grupuri', search: { find: '1', lang: 'en' } },
  { from: '/parlament?tab=prezentare&q=buget&lang=en', path: '/parlament', search: { lang: 'en' } },
  { from: '/parlament?tab=nonsense', path: '/parlament', search: {} },
  { from: '/parlament/membri', path: '/parlament/grupuri', search: {} },
  { from: '/parlament/membri?find=1&judet=cluj&lang=en', path: '/parlament/grupuri', search: { find: '1', judet: 'cluj', lang: 'en' } },
]

test.describe('Parliament lists - old addresses answer 301 in one hop', () => {
  for (const { from, path, search } of LEGACY) {
    test(`${from} → ${path}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 })
      expect(response.status()).toBe(301)
      const location = new URL(response.headers()['location'] ?? '', 'http://localhost')
      expect(location.pathname).toBe(path)
      expect(Object.fromEntries(location.searchParams)).toEqual(search)

      // One hop: the target answers for itself.
      const target = await request.get(`${location.pathname}${location.search}`, { maxRedirects: 0 })
      expect(target.status()).toBe(200)
    })
  }
})

test.describe('Parliament lists - their own addresses', () => {
  for (const path of ['/parlament/voturi', '/parlament/proiecte', '/parlament/grupuri']) {
    test(`${path} names itself`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0, headers: { accept: 'text/html' } })
      expect(response.status()).toBe(200)
      const html = await response.text()
      expect(h1sOf(html)).toHaveLength(1)
      expect(robotsOf(html)).toBe('index,follow')
      const canonicals = canonicalsOf(html)
      expect(canonicals).toHaveLength(1)
      expect(new URL(canonicals[0]!).pathname).toBe(path)
      expect(new URL(canonicals[0]!).search).toBe('')
      // The section bar names the lists by their own addresses: no link to an old one.
      expect(html).not.toMatch(/href="[^"]*[?&](amp;)?tab=/u)
      expect(html).not.toContain('href="/parlament/membri"')

      const english = await (await request.get(`${path}?lang=en`, { headers: { accept: 'text/html' } })).text()
      expect(canonicalsOf(english).map((href) => href && new URL(href).pathname + new URL(href).search)).toEqual([`${path}?lang=en`])
      expect(h1sOf(english)).toHaveLength(1)
      // The records must be real anchors before JavaScript, with the encoded identifier and language intact.
      const record = path === '/parlament/voturi' ? '/camera/cdep%3A1' : path === '/parlament/proiecte' ? '/plx%3A127%2F2026' : null
      if (record) {
        expect(html).toContain(`href="${path}${record}"`)
        expect(english).toContain(`href="${path}${record}?lang=en"`)
      }
    })
  }

  test('keeps the rows out of a later page, and later pages and filters out of the index', async ({ request }) => {
    // The first page of a search or a filter is read for its own address, within a short wait: its rows may be in the
    // HTML or not (`-server-html.test.tsx` holds that they are). A later page is read in the browser only.
    for (const path of ['/parlament/proiecte?page=2', '/parlament/proiecte?q=buget', '/parlament/voturi?chamber=senat']) {
      const html = await (await request.get(path)).text()
      if (path.includes('page=')) expect(html).not.toMatch(/href="\/parlament\/(?:proiecte|voturi)\//u)
      expect(robotsOf(html)).toBe('noindex,follow')
    }
  })

  test('a filtered list is crawled, not indexed', async ({ request }) => {
    const html = await (await request.get('/parlament/voturi?chamber=senat', { headers: { accept: 'text/html' } })).text()
    expect(robotsOf(html)).toBe('noindex,follow')
    expect(canonicalsOf(html)).toHaveLength(0)
  })
})

for (const path of ['stenograme?view=interventii', 'grupuri?chamber=senat', 'comisii?chamber=senat', 'agenda?an=2024']) {
  test(`only the selected filter is current on ${path}`, async ({ request }) => {
    const html = await (await request.get(`/parlament/${path}`)).text()
    const content = html.split('data-parliament-list=')[1]?.split('</main>')[0] ?? ''
    expect(content).toBeTruthy()
    const current = content.match(/<a [^>]*aria-current="(?:page|true)"[^>]*>/gu) ?? []
    expect(current).toHaveLength(path.startsWith('agenda') ? 0 : 1)
    if (current.length) expect(current[0]).toContain(`href="/parlament/${path}"`)
  })
}
