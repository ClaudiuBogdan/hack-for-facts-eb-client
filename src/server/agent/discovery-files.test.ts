import { createHash } from 'node:crypto'
import { globSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SEARCH_STATUSES } from '@/features/legal/lib/search-filters'
import { POPULATIONS, unreadParams } from '@/features/procurement/lib/analytics-model'
import { stripMarkdownSuffix } from './representation'
import { DESCRIBEDBY_LINK, MARKDOWN_RENDERERS } from './markdown-response'

/**
 * No single company in a static discovery file (PRIV-GC4D, personal-data's condition of 30 Nov 2026): a company
 * page is indexed only when its registry profile is an eligible legal person, which only the API knows. Company
 * addresses are listed only by the API's own list, through the `companies` child sitemap (owner, 3 Dec 2026), never
 * written here by hand.
 */

const PUBLIC = path.resolve(__dirname, '../../../public')
// A company page in any spelling its route accepts: `RO`, spaces or an encoded space before the digits (they redirect).
const COMPANY_PAGE = /\/companies\/(?:ro)?(?:\s|%20)*\d+/iu

describe('discovery files', () => {
  it('introduces every supported Markdown address before the domain guides', () => {
    const intro = readFileSync(path.join(PUBLIC, 'llms.txt'), 'utf8').split('\n## ')[0]
    for (const route of Object.keys(MARKDOWN_RENDERERS)) {
      const address = route === '/' ? '/index.md' : route.replace(/\/$/u, '').replace(/\$(\w+)/gu, '{$1}') + '.md'
      expect(intro).toContain(address)
      expect(stripMarkdownSuffix(address.replace('{cui}', '1').replace('{cod}', 'POP107D'))).not.toBeNull()
    }
    expect(intro).toContain('eligible')
    expect(intro).toContain('https://transparenta.eu/robots.txt')
    expect(intro).toContain('https://transparenta.eu/.well-known/tdmrep.json')
    expect(intro).toContain('Content-Signal')
    expect(intro).toContain('written permission')
    expect(intro).toContain('text and data mining or AI training')
    expect(intro).toContain('404')
    expect(intro).toContain('https://transparenta.eu/terms')
  })

  it('names no PNRR project or beneficiary: record pages are kept out of search', () => {
    expect(Object.keys(MARKDOWN_RENDERERS).filter((route) => route.startsWith('/pnrr'))).toEqual([])
    const files = readdirSync(PUBLIC, { recursive: true, encoding: 'utf8' }).filter((name) => /^(?:ai\/|\.well-known\/|sitemap)|^[^/]+\.(?:md|txt|xml)$/u.test(name) && /\.(?:json|md|txt|xml)$/u.test(name))
    expect(files).toEqual(expect.arrayContaining(['llms.txt', 'api-guide.md', 'robots.txt', 'sitemap-sections.xml', 'ai/index.json']))
    for (const name of files) expect(readFileSync(path.join(PUBLIC, name), 'utf8'), name).not.toMatch(/\/pnrr\/(?:proiecte|organizatii)/u)
  })

  it('documents institution redirects and the budget explorer fallback', () => {
    const guide = readFileSync(path.join(PUBLIC, 'api-guide.md'), 'utf8')
    expect(guide).toContain('`percent_gdp` links redirect to `total`')
    expect(guide).toContain('/national-budget?an=2024')
    expect(guide).toContain('accountCategory')
    const explorer = JSON.parse(readFileSync(path.join(PUBLIC, 'ai/budget-explorer-parameters.json'), 'utf8'))
    expect(explorer.properties.depth.enum).toEqual(['chapter', 'subchapter', 'paragraph'])
    expect(explorer.properties.transferFilter.enum).toEqual(['all', 'no-transfers'])
    for (const key of ['view', 'primary', 'depth', 'transferFilter', 'search', 'filter', 'treemapPrimary', 'treemapPath', 'year']) {
      expect(explorer.properties).toHaveProperty(key)
      expect(guide).toContain('`' + key + '`')
    }
    expect(guide).toContain('`depth` (`chapter` | `subchapter` | `paragraph`)')
  })

  it('indexes every generated parameter schema exactly once', () => {
    const index = JSON.parse(readFileSync(path.join(PUBLIC, 'ai/index.json'), 'utf8')) as { routes: { parameters: string }[] }
    const schemas = readdirSync(path.join(PUBLIC, '../src/routes/ai')).filter((file) => file.endsWith('-parameters[.]json.ts'))
    expect(schemas.length).toBeGreaterThan(0)
    for (const file of schemas) {
      const url = 'https://transparenta.eu/ai/' + file.replace('[.]json.ts', '.json')
      expect(index.routes.filter(({ parameters }) => parameters === url), url).toHaveLength(1)
    }
  })

  it.each(['sitemap-sections.xml', 'llms.txt'])('%s lists no single company page', (file) => {
    const text = readFileSync(path.join(PUBLIC, file), 'utf8')
    expect(text).not.toMatch(COMPANY_PAGE)
  })
})

describe('the company-page pattern', () => {
  it('catches every spelling the company route redirects to a company page (companies sitemap review, #3)', () => {
    for (const url of ['https://transparenta.eu/companies/1590082', 'https://transparenta.eu/companies/RO1590082', '/companies/ro 1590082', '/companies/RO%201590082']) {
      expect(url, url).toMatch(COMPANY_PAGE)
    }
    expect('https://transparenta.eu/companies/analytics').not.toMatch(COMPANY_PAGE)
  })
})

const ROOT = path.join(PUBLIC, '..')
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8')
const LLMS = read('public/llms.txt')
const GUIDE = read('public/api-guide.md')
const SKILLS = JSON.parse(read('public/.well-known/agent-skills/index.json')).skills as readonly { readonly url: string; readonly digest: string }[]

describe('the agent skills index', () => {
  it('lists every skill file with the digest of its bytes: an installer refuses any other', () => {
    expect(SKILLS.map(({ url }) => url).sort()).toEqual(globSync('.well-known/agent-skills/*/SKILL.md', { cwd: PUBLIC }).map((file) => `/${file}`).sort())
    for (const { url, digest } of SKILLS) {
      expect(digest, url).toBe(`sha256:${createHash('sha256').update(readFileSync(path.join(PUBLIC, url))).digest('hex')}`)
    }
  })
})

describe('the addresses the agent files name', () => {
  const routeTree = read('src/routeTree.gen.ts')
  const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  /** Every page and server route of the tree, a parameter standing for one path segment. */
  const ROUTES = [...routeTree.slice(routeTree.indexOf('fullPaths:'), routeTree.indexOf('fileRoutesByTo:')).matchAll(/\| '([^']+)'/gu)].map(([, route]) => ({
    route,
    pattern: new RegExp(`^${route.replace(/\/$/u, '').split(/(\{?\$\w*\}?)/u).map((part, index) => (index % 2 ? '[^/]+' : escaped(part))).join('')}/?$`, 'u'),
  }))
  /** The server's own handlers, which are neither files nor routes. */
  const HANDLERS = [...read('vite.config.ts').matchAll(/route: "([^"]+)"/gu)].map(([, route]) => route)
  /** Answered by the API behind the same host, never by this app. */
  const ELSEWHERE = ['/mcp']

  function isServed(pathname: string): boolean {
    if (ELSEWHERE.includes(pathname) || HANDLERS.includes(pathname) || statSync(path.join(PUBLIC, pathname), { throwIfNoEntry: false })?.isFile()) return true
    if (!pathname.endsWith('.md')) return ROUTES.some(({ pattern }) => pattern.test(pathname))
    // A Markdown address answers only where its page has a renderer.
    const page = stripMarkdownSuffix(pathname)
    return page !== null && ROUTES.some(({ route, pattern }) => route in MARKDOWN_RENDERERS && pattern.test(page))
  }
  /** `https://transparenta.eu/…` and code-marked `/…` addresses, a `{name}` filled with a plain value. */
  const addressesOf = (text: string) =>
    [...new Set([...text.matchAll(/https:\/\/transparenta\.eu(\/[^\s)`"]*)/gu), ...text.matchAll(/`(\/[^\s`]*)`/gu)].map(([, address]) => address.replace(/\{(\w+)\}|<(\w+)>/gu, '1').replace(/[.,;:]+$/u, '')))]

  it('tells an address that is served from one that is not', () => {
    for (const address of ['/', '/index.md', '/entities/1.md', '/companies/1.md', '/studii/x/metodologie.md', '/ai/index.json', '/ai/entities-parameters.json', '/.well-known/api-catalog', '/sitemap-1-1.xml']) expect(isServed(address), address).toBe(true)
    for (const address of ['/procurement.md', '/national-budget.md', '/no-such-page', '/ai/no-such-parameters.json', '/mcp/server-card']) expect(isServed(address), address).toBe(false)
  })

  it.each(['public/llms.txt', 'public/api-guide.md', ...SKILLS.map(({ url }) => `public${url}`)])('%s names no address that nothing serves', (file) => {
    const addresses = addressesOf(read(file))
    expect(addresses.length).toBeGreaterThan(0)
    for (const address of addresses) expect(isServed(new URL(address, 'https://transparenta.eu').pathname), address).toBe(true)
  })

  it('links only to sections the guide has', () => {
    const anchors = [...GUIDE.matchAll(/^#{2,3} (.+)$/gmu)].map(([, heading]) => heading.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ /gu, '-'))
    const linked = [
      ...[LLMS, read('docs/seo-agent-readiness.md'), read('src/routes/ai/legislation-search-parameters[.]json.ts')].flatMap((text) => [...text.matchAll(/api-guide\.md#([\w-]+)/gu)]),
      ...GUIDE.matchAll(/\]\(#([\w-]+)\)/gu),
    ].map(([, anchor]) => anchor)
    expect(linked.length).toBeGreaterThan(0)
    for (const anchor of linked) expect(anchors).toContain(anchor)
  })
})

describe('llms.txt', () => {
  it('is announced as the plain text it is served as', () => {
    expect(DESCRIBEDBY_LINK).toBe('</llms.txt>; rel="describedby"; type="text/plain"')
    expect(read('src/routes/__root.tsx')).toContain('{ rel: "describedby", type: "text/plain", href: "/llms.txt" }')
  })

  it('says what the server’s answer about a law holds: no article while no loader reads the text', () => {
    const entry = LLMS.split('\n').find((line) => line.startsWith('- [Legislation]'))
    expect(entry).toContain('The articles are not in that answer')
    expect(entry).toContain('legislatie.just.ro')
    expect(GUIDE).toContain('The articles are read in the browser')
    // Once the page's server read includes the text, both files must say so.
    expect(read('src/routes/legislation/acts/$actId.tsx')).not.toMatch(/legal-render|fetchLegalRender|useLegalRender/u)
  })

  it('is short enough to be read whole', () => {
    expect([...LLMS].length).toBeLessThanOrEqual(8_000)
  })

  it.each([
    ['llms.txt', LLMS],
    ['api-guide.md', GUIDE],
  ])('%s names the pages whose answer holds a budget code, the ballots of a place and a bill found by its number', (_file, text) => {
    for (const address of ['/classifications/functional/{code}', '/classifications/economic/{code}', '/alegeri/loc/{siruta}']) expect(text).toContain(`\`${address}\``)
    for (const example of ['/classifications/functional', '/classifications/economic', '/classifications/functional/65', '/alegeri/loc/54975', '/alegeri/contest/ro%3Alocal%3A2024%3A2024-06-09%3Amayor%3Auat%3A54975', '/parlament/proiecte?q=555%2F2025', '/parlament/voturi?q=555%2F2025']) expect(text).toContain(`](https://transparenta.eu${example})`)
  })

  it('leaves the browser tools to one sentence: its readers fetch addresses', () => {
    expect(LLMS.match(/WebMCP/gu)).toHaveLength(1)
    expect(LLMS).toContain('https://transparenta.eu/api-guide.md#browser-tools')
  })
})

describe('api-guide.md', () => {
  const [pages, tools] = GUIDE.split('\n## Browser tools\n')

  it('ends with the browser tools, exactly those the pages register', () => {
    expect(pages).not.toMatch(/WebMCP|modelContext/u)
    expect(tools).not.toContain('\n## ')
    const registered = globSync('src/features/*/agent/*webmcp-tools.ts', { cwd: ROOT }).flatMap((file) => [...read(file).matchAll(/^ {6}name: '(\w+)',\n {6}title:/gmu)].map(([, name]) => name))
    expect(registered.length).toBeGreaterThan(10)
    const named = [...tools.matchAll(/`([a-z]+(?:_[a-z]+)+)`/gu)].map(([, name]) => name)
    expect(named.sort()).toEqual(registered.sort())
  })

  it('names parameters and values the pages accept', () => {
    for (const tip of Object.keys(POPULATIONS)) expect(pages).toContain(`\`${tip}\``)
    expect(pages).toContain(SEARCH_STATUSES.map((status) => `\`${status}\``).join(' | '))
    const examples = [...pages.matchAll(/https:\/\/transparenta\.eu\/procurement\/analytics\?([^)\s]+)/gu)].map(([, query]) => Object.fromEntries(new URLSearchParams(query)))
    expect(examples.length).toBeGreaterThan(0)
    for (const example of examples) expect(unreadParams(example)).toEqual([])
  })

  it('points to no export it gives no address for', () => {
    expect(GUIDE).not.toMatch(/export/iu)
  })
})

describe('the MCP server card', () => {
  const card = JSON.parse(read('public/.well-known/mcp/server-card.json')) as Record<string, unknown> & { readonly remotes: readonly Record<string, unknown>[] }

  it('holds only the fields a server card has, each required one included', () => {
    const fields = ['$schema', '_meta', 'description', 'icons', 'name', 'remotes', 'repository', 'title', 'version', 'websiteUrl']
    expect(fields).toEqual(expect.arrayContaining(Object.keys(card)))
    for (const field of ['$schema', 'description', 'name', 'version']) expect(card[field], field).toEqual(expect.any(String))
    expect(String(card.description).length).toBeLessThanOrEqual(100)
    expect(card.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/u)
    for (const remote of card.remotes) {
      expect(['type', 'url', 'headers', 'variables', 'supportedProtocolVersions', 'extensionsInfo']).toEqual(expect.arrayContaining(Object.keys(remote)))
      expect(remote).toMatchObject({ type: 'streamable-http', url: 'https://transparenta.eu/mcp' })
    }
  })
})
