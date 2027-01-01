import { createHash } from 'node:crypto'
import { globSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ANALYSIS_SEARCH_KEYS } from '@/features/justice/lib/analysis-codes'
import { isCourtCode } from '@/features/justice/lib/justice-paths'
import { SEARCH_STATUSES } from '@/features/legal/lib/search-filters'
import { parseAdvanced } from '@/features/national-budget/analytics/lib/analytics-state'
import { POPULATIONS, queryOf, unreadParams } from '@/features/procurement/lib/analytics-model'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/direct-years'
import { insShareViewSearch } from '@/features/statistics/lib/ins-share-address'
import { STUDY_INDEX } from '@/features/studies/registry/study-index'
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
  it('names both addresses an institution’s Markdown can give, in the guide and in the skill', () => {
    for (const file of ['public/api-guide.md', 'public/.well-known/agent-skills/compare-municipal-spending/SKILL.md']) expect(read(file), file).toMatch(/`url`[^\n]*`evolution_url`/u)
  })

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

  it('names the map of local budgets: without it a model asks back where it should open the page', () => {
    expect(LLMS.split('\n').find((line) => line.startsWith('- [Compare municipal spending]'))).toMatch(/\]\(https:\/\/transparenta\.eu\/map\)/u)
  })

  it('is short enough to be read whole', () => {
    expect([...LLMS].length).toBeLessThanOrEqual(6_000)
  })

  it('opens with three tasks, each with its guide, its Romanian words and the look-alike to avoid', () => {
    const tasks = LLMS.split('\n').filter((line) => line.startsWith('- ')).slice(0, 3)
    const expected = [
      ['/.well-known/agent-skills/compare-municipal-spending/SKILL.md', 'primării', 'different totals'],
      ['/api-guide.md#procurement', 'by buyer or supplier CUI', 'proves a payment'],
      ['/api-guide.md#ins-statistics', 'statistici', 'different counts'],
    ]
    expected.forEach(([guide, romanian, lookalike], index) => {
      expect(tasks[index]).toContain(`](https://transparenta.eu${guide})`)
      expect(tasks[index]).toContain(romanian)
      expect(tasks[index]).toContain(lookalike)
    })
  })

  it('gives the settings that decide a scope or a period in full, as the pages read them', () => {
    const pinned = [...LLMS.matchAll(/`?(?:https:\/\/transparenta\.eu)?(\/(?:entities|national-budget)[^\s`)]*)\?([^\s`)]+)/gu)].map(([, page, query]) => ({ page, query: Object.fromEntries(new URLSearchParams(query)) }))
    expect(pinned.find(({ page }) => page.startsWith('/entities'))?.query).toEqual({ year: '2024', report_type: 'DETAILED' })
    expect(LLMS).toContain('`report_type=PRINCIPAL_AGGREGATED` adds the institutions')
    const national = pinned.filter(({ page }) => page === '/national-budget/analytics').map(({ query }) => parseAdvanced(query))
    expect(national).toEqual([expect.objectContaining({ tip: 'cheltuieli', perioada: '2024' }), expect.objectContaining({ tip: 'sold', perioada: '2024' })])
    // The homepage's Markdown holds each national figure for its latest period alone, with its source: the guide says so.
    expect(LLMS).toMatch(/`\/index\.md`[^\n]*latest annual GDP/u)
  })

  it('tells an agent to ask for the total and for the year when a question leaves them out', () => {
    for (const text of [LLMS, read('public/.well-known/agent-skills/compare-municipal-spending/SKILL.md')]) expect(text.split(/[.\n]/u).some((sentence) => [/\bask/iu, /year/iu, /scope|total/iu].every((word) => word.test(sentence)))).toBe(true)
  })

  it('names no study that is not published', () => {
    const named = [...LLMS.matchAll(/transparenta\.eu\/studii\/([\w-]+)/gu)].map(([, slug]) => slug)
    expect(named.length).toBeGreaterThan(0)
    const published = STUDY_INDEX.filter(({ status }) => status === 'published').map(({ slug }) => slug)
    for (const slug of named) expect(published).toContain(slug)
  })

  it('keeps the terms for search, cited answers and training word for word', () => {
    expect(LLMS.split('\n')).toContain(
      '- Search indexing and AI answers with source links are allowed. Obtain written permission before using the service for text and data mining or AI training. See the [terms of use](https://transparenta.eu/terms), the Content-Signal in [robots.txt](https://transparenta.eu/robots.txt) and the [text and data mining policy](https://transparenta.eu/.well-known/tdmrep.json).',
    )
  })

  it('says, apart from the general terms, that what a page says of itself comes first', () => {
    const lines = LLMS.split('\n')
    expect(lines).toContain('- A page’s own Content-Signal and robots rule come first.')
    // Next to the terms, so that both are read.
    expect(lines.findIndex((line) => line.startsWith('- A page’s own Content-Signal'))).toBe(lines.findIndex((line) => line.startsWith('- Search indexing and AI answers')) + 1)
    expect(GUIDE).toMatch(/A page's own Content-Signal and robots rule come before the general terms/u)
  })

  it('sends a question about a bill to its own page: the search of votes by its number lists one chamber', () => {
    expect(LLMS.split('\n').find((line) => line.startsWith('- [Parliament]'))).toContain('both chambers’ votes on its page')
  })

  it('gives the comparison a way without MCP that needs none of its calls or fields', () => {
    const [withMcp, without] = read('public/.well-known/agent-skills/compare-municipal-spending/SKILL.md').split('\n## Without MCP\n')
    expect(withMcp).toContain('get_budget_entity_snapshot')
    for (const scope of ['DETAILED', 'PRINCIPAL_AGGREGATED']) expect(without).toContain(`report_type=${scope}`)
    expect(without).toContain('/entities/{cui}.md?year={year}')
    expect(without).not.toMatch(/get_budget|meta\.|item\.|EXECUTION_|tools\/list|steps? \d/u)
    // The header fields it names are the ones the Markdown writes (entity-markdown.ts).
    const source = read('src/features/entities/agent/entity-markdown.ts')
    for (const field of ['period', 'currency', 'report_type', 'url']) {
      expect(without).toContain(`\`${field}\``)
      expect(source).toMatch(new RegExp(`\`${field}: `, 'u'))
    }
  })

  it('asks for the citation that shows one figure: a record’s own page, a statistic with its place and year', () => {
    expect(LLMS).toMatch(/For one record, cite its page, if it has one/u)
    expect(LLMS).toMatch(/cite it with its place and years/u)
    expect(GUIDE).toContain('https://transparenta.eu/ins/seturi/POP107D.md?teritoriu=siruta%3A54975&din=2026&pana=2026')
  })

  it('links the procurement records themselves, not the breakdown the bare address opens', () => {
    expect(LLMS).toContain('](https://transparenta.eu/procurement/analytics?dupa=inregistrari)')
  })

  it('asks for the address with its filters: the canonical one can open another figure', () => {
    for (const text of [LLMS, GUIDE]) expect(text).toMatch(/`url`[^\n]*`canonical`/u)
    // A study's Markdown has no such field: its chapters are linked instead.
    expect(LLMS).toMatch(/`url` when present/u)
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
    const datasets = [...pages.matchAll(/https:\/\/transparenta\.eu\/ins\/seturi\/\w+\.md\?([^)\s]+)/gu)].map(([, query]) => Object.fromEntries(new URLSearchParams(query)))
    expect(datasets.length).toBeGreaterThan(1)
    // As the router reads the address: a year is a number.
    const typed = (example: Record<string, string>) => Object.fromEntries(Object.entries(example).map(([key, value]) => [key, /^\d+$/u.test(value) ? Number(value) : value]))
    for (const example of datasets) expect(insShareViewSearch(typed(example))).toEqual(typed(example))
  })

  it('says what a count of purchases or suppliers is, on a page that counts every record and on one that counts those with a value (PROC-G0YS)', () => {
    const section = GUIDE.slice(GUIDE.indexOf('## Procurement'), GUIDE.indexOf('## INS statistics'))
    expect(section).toMatch(/number of records[^\n]*not a number of purchases made/u)
    expect(section).toMatch(/only when the same answer gives it for those filters[^\n]*not available/u)
    const suppliers = section.split('\n').find((line) => line.startsWith('- The number of suppliers'))
    for (const rule of ['each disclosed fiscal code once', 'all undisclosed suppliers together as one', 'records without a supplier left out', 'not a number of firms', 'either all listed records or only those with a counted value', 'another measure']) expect(suppliers).toContain(rule)
    // Refused and unconfirmed records are a matter of direct purchases alone: a framework agreement lists no amount.
    for (const line of section.split('\n').filter((text) => /refused|counted value/u.test(text))) expect(line).toMatch(/direct purchases/iu)
    expect(section).toMatch(/missing count is unavailable, not zero/u)
    // llms.txt sends the reader there: the rule itself, said here, made a model answer with it and open nothing.
    expect(LLMS.split('\n').find((line) => line.includes('#procurement'))).toMatch(/Read there what its counts mean/u)
    // The pages' short labels stand beside these numbers: a model that repeats them says something false in its first sentence.
    expect(section).toMatch(/Say from your first sentence what is counted[^\n]*records of direct purchases[^\n]*supplier groups[^\n]*labels/u)
    // The parts that answers left out, in one place, as a list to write from.
    const whole = section.split('\n').find((line) => line.startsWith('- A whole answer about direct purchases gives'))
    for (const part of ['number of records', 'refused', 'amount', 'period', 'VAT', 'where the pages show them', 'left out', 'how many of the listed records you read', 'filters', 'payment']) expect(whole).toContain(part)
    // A question can hold a false premise, and a group count can come without saying which records it covers (reader trial, 29 December 2026).
    // Two premises, each corrected on its own: a page can define a number of firms and still show no payment.
    expect(section).toMatch(/correct in the first sentence each of these that applies\. It speaks of money paid and the page shows no payment: say so, and name the amount, if one is shown, as the page does \(a counted, reported or awarded value, or a ceiling\)\. .+ It speaks of a number of firms and the page shows only the number under “Firme”: say that this is a number of supplier groups\. A number of firms that the page defines as such stands\./u)
    expect(section).not.toContain('shows neither')
    // Reader trial, 30 December 2026: across two earlier versions, 10 of 16 first sentences left the payment unchallenged, versus 0 of 8 with these words.
    expect(section).toContain('“The page does not show how much was paid” is not enough: it leaves the payment standing. Say “no payment is shown”.')
    expect(suppliers).toMatch(/when the answer does not say which and it matters, tell the reader that this is not known/u)
    expect(suppliers).toMatch(/Whether the number of records behind the amount is given is a separate matter/u)
    expect(suppliers).toMatch(/number of known firms with its own definition/u)
    // Not every list holds one; and only a counted value is known to be in lei without VAT (direct-purchase-value-text.ts).
    expect(whole).toContain('may be among them, unless a value range applies')
    // Contracts are ordinary contracts and call-offs, never a framework; whether VAT is in an award is said only by some of their pages (contract-award-text.ts).
    expect(section).toMatch(/`contracte` for ordinary contracts and call-offs \(orders under a framework agreement\), `acorduri` for framework agreements, which are never among the contracts/u)
    expect(section).not.toMatch(/may include orders under framework agreements/u)
    expect(section).toMatch(/often does not say whether an awarded value or a ceiling includes VAT: report what the record's page says/u)
    expect(section).toMatch(/12 months up to the last one with enough data/u)
    expect(section).toMatch(/counted value of direct purchases is in lei, excluding VAT\.[^\n]*not counted[^\n]*currency[^\n]*not confirmed/u)
    expect(section).not.toMatch(/Direct purchase values are in lei/u)
    expect(section).toMatch(/empty list for a supplier's code does not prove that it sold nothing/u)
    // No link: an award whose details are not here yet, and every framework agreement, though its page opens under its record's id (procurement-analytics-api.ts).
    expect(section).toMatch(/gives a record no link, say so and cite the filtered list/u)
    expect(section).toMatch(/contract-awards\/\{recordId\}`, also for a framework agreement, which the list does not link/u)
    expect(section).not.toMatch(/one without details|no page of its own/u)
    expect(section).toMatch(/first 25 records at most[^\n]*Later pages need sign-in/u)
    expect(section).toMatch(/amount needs its period, or the date of its record/u)
  })

  it('names the page of a locality’s statistics, which no section page links before scripts run', () => {
    expect(GUIDE).toMatch(/`\/ins\/teritorii\/\{siruta\}`[^\n]*\]\(https:\/\/transparenta\.eu\/ins\/teritorii\/54975\)/u)
  })

  it('has a reader settle place and measure before an INS figure, and says what a dataset or an answer may lack', () => {
    expect(GUIDE).toMatch(/Settle three things first: the place \(the country, a county or a locality; a county and its municipality can share a name\), the year and, for population, residents or people by domicile/u)
    expect(GUIDE).toMatch(/Some datasets are listed without figures/u)
    expect(GUIDE).toMatch(/`source_updated` where the answer has it/u)
  })

  it('asks for an address with its place and years for every INS figure, the national one too', () => {
    expect(GUIDE).toMatch(/For each figure cite the `url`[^\n]*for Romania too, as in `teritoriu=cod%3ARO&din=2025&pana=2025`/u)
  })

  it('says how to find an act without a browser: the finder lists nothing there (reader trial, 29 December 2026)', () => {
    const line = GUIDE.split('\n').find((text) => text.includes('Without a browser'))
    expect(line).toContain('Without a browser the finder lists nothing.')
    expect(line).toContain('{"query":"{ legalSearch(q: \\"Legea 47/1992\\", limit: 5) { acts { act { actId displayCitation issuerSlug status } } caveats } }"}')
    // Several issuers can have an act of one number and year.
    expect(line).toMatch(/`search_legal_acts`[^\n]*Take the act whose citation and issuer are the ones asked for[^\n]*`\/legislation\/acts\/\{actId\}`/u)
    // "Legea 999/2019" brings HG 999/2019 first, with a caveat that the citation was not found (dev, 29 December 2026).
    expect(line).toMatch(/When the caveats say that the citation was not found, the acts listed only match its text: say that the search did not find the act by that citation, which does not prove that it does not exist\./u)
    // The query is one the server's schema answers: the finder's own.
    expect(read('src/features/legal/api/legal-search-api.live.ts')).toMatch(/legalSearch\(q: \$q[^)]*limit: \$limit\) \{\s*acts \{[^}]*act \{\s*actId\s*displayCitation/u)
  })

  it('keeps the exceptions that the pages know: a repealed act found by its citation, an edition with no count, a series shorter than its dataset', () => {
    expect(GUIDE).toMatch(/left out, unless `q` is exactly one citation with no other filter/u)
    expect(GUIDE).toMatch(/The act page can say so, with their number/u)
    expect(GUIDE).toMatch(/outside the years of the chosen series/u)
    expect(GUIDE).toMatch(/registered unemployment rate/u)
  })

  it('promises no national figure and no indexed act where the pages do not', () => {
    expect(GUIDE).not.toMatch(/a dataset opens on Romania and/u)
    expect(GUIDE).toMatch(/Romania where the dataset has a national figure/u)
    expect(GUIDE).not.toMatch(/is not indexed; the bare address is\./u)
  })

  it('points to no export it gives no address for', () => {
    expect(GUIDE).not.toMatch(/export/iu)
  })
})

/**
 * What a figure covers, in words (reviews of 30 December 2026): a sum of institutions, an amount per inhabitant, a
 * town's population, a citation shared by several acts, the votes of two chambers, a court's address, a supplier
 * group, a value range, the first covered month, a contract won jointly. Each sentence is held here beside the code
 * it speaks of.
 */
describe('what the figures cover, in the agent files', () => {
  const part = (from: string, to: string) => GUIDE.slice(GUIDE.indexOf(from), GUIDE.indexOf(to))
  const lineOf = (text: string, start: string) => text.split('\n').find((line) => line.startsWith(start)) ?? ''
  const institutions = part('## Public institutions', '## Budget Explorer')
  const procurement = part('## Procurement', '## INS statistics')
  const skill = read('public/.well-known/agent-skills/compare-municipal-spending/SKILL.md')

  it('says that a total of all institutions can hold transfers between budgets twice, and where what the state spent is', () => {
    // "Can", never "is": of 100 sent, the other budget may have spent 60. A county's or a category's total can hold them too.
    expect(institutions).toMatch(
      /The total of all institutions' expenses is not what the state spent: money that one public budget passes to another \(economic titles 51\.01 and 51\.02\) can be in it twice, when it is sent and when it is spent, as it can be in a county's or a category's total\./u,
    )
    expect(institutions).toMatch(/What the state spent is on `\/national-budget\?an=2024` \(the general consolidated budget\)/u)
    for (const text of [GUIDE, skill]) expect(text).not.toMatch(/(?:is|are) (?:in (?:it|them|both) |counted )twice/u)
    expect(skill).toMatch(/Do not add up the totals of several institutions[^\n]*can be in both, so it would be counted twice\./u)
    // A town is not sent to the national budget: its city hall's total, with the scope named.
    expect(skill).toMatch(/For a town, give its city hall's total and name the scope; the total with the institutions it funds can hold such money twice too\. For the state, use the \[national budget\]\(https:\/\/transparenta\.eu\/national-budget\) page, which leaves these transfers out\./u)
    // The transfers are the page's own (`isExpenseTransfer`), and the page and its tool say the same beside the figure.
    expect(read('src/features/public-institutions/lib/public-institutions-selection.ts')).toMatch(/startsWith\('51\.01'\) \|\| code\.startsWith\('51\.02'\)/u)
    expect(read('src/features/public-institutions/lib/public-institutions-text.ts')).toContain('se pot număra de două ori')
    expect(read('src/features/public-institutions/components/public-institutions-breakdown.tsx')).toContain('aceiași bani se pot număra de două ori')
    expect(read('src/features/public-institutions/agent/public-institutions-webmcp-tools.ts')).toContain('transfersCountedTwice')
    // The consolidated budget is what `/national-budget` shows, for the year its address names (`an`).
    expect(read('src/features/national-budget/home/components/person-head.tsx')).toContain('Toate bugetele publice, fără transferurile dintre ele.')
    expect(read('src/routes/national-budget.index.tsx')).toContain('export type NationalBudgetHomeSearch = { readonly an?: number }')
  })

  it('never offers one total taken from the other as the amount counted twice: the consolidated budget is another source', () => {
    expect(institutions).toMatch(/\(the general consolidated budget\), another source: never subtract one from the other to find what was counted twice\./u)
    for (const text of [GUIDE, LLMS, skill]) expect(text).not.toMatch(/difference (?:between [^.\n]*)?(?:is|equals|shows|gives) (?:the|how much)/iu)
  })

  it('names the population behind an amount per inhabitant: by domicile for local budgets, residents for the national budget', () => {
    // Once, with each page named: a reader of the Entities section finds its own address here.
    expect(institutions).toMatch(/Per inhabitant: by domicile \(INS\) on `\/entities\/\{cui\}`, this ranking and the map; by residents \(POP105A\) on `\/national-budget`\. Name the base\./u)
    expect(GUIDE.match(/POP105A\)/gu)).toHaveLength(1)
    expect(lineOf(LLMS, '- [Compare municipal spending]')).toContain('also per inhabitant (by domicile).')
    // No table in the skill: Bucharest's sectors are not in POP107D.
    expect(skill).toMatch(/amount per inhabitant is divided by people with a registered domicile \(INS\), not by residents/u)
    // As the code has it: the series the per-inhabitant figures divide by, the map's own words, the national page's table.
    expect(read('src/lib/population-methodology.ts')).toMatch(/population by domicile at 1 January\), the series per-capita figures divide by\. \*\/\nexport const POPULATION_DATASET_PATH = '\/ins\/seturi\/POP107D'/u)
    expect(read('src/features/budget-map/components/map-page-legend.tsx')).toContain('populația după domiciliu la 1 ianuarie')
    expect(read('src/features/national-budget/home/lib/per-resident.ts')).toContain("POPULATION_SOURCE = { name: 'INS, Tempo POP105A'")
    expect(read('src/features/entities/agent/entity-markdown.ts')).toContain('pe locuitor (populația după domiciliu)')
  })

  it('says where INS has yearly residents: counties and Bucharest, not other towns, which have them at a census', () => {
    const line = lineOf(GUIDE, '- [Resident population]')
    expect(line).toMatch(/INS gives yearly residents only for the country, regions, counties and Bucharest\. Other towns and communes have people by domicile, and census residents\./u)
    expect(line).not.toMatch(/no yearly/u)
    // Bucharest is among the counties of the yearly table (POP105A), with its residents: the site's own figures.
    expect(read('src/features/ngos/hub/registry-summary.ts')).toMatch(/Population: INS POP105A, resident population on 1 January 2025, by county\.[^]*\{ code: 'B', source: 'BUCURESTI', [^}]*residents: 1709191 \}/u)
    // The study's residents of a town are the 2021 census's.
    expect(read('src/features/studies/content/populatia-si-mobilitatea-romaniei/index.ts')).toContain("reference: { ro: 'recensământul din 2021' }, measure: { ro: 'populația rezidentă' }")
  })

  it('finds the act among several of one number: the largest limit, never the issuer in `q`, a short citation', () => {
    const line = lineOf(GUIDE, '- Without a browser')
    expect(line).toMatch(/If a caveat counts more acts than are listed, ask again with `limit: 25`\./u)
    // The API's own caveat asks for the issuer; in `q` an issuer turns the citation into a search by words.
    expect(line).toMatch(/In `q` write `OUG 57\/2019`, never `Ordonanța de urgență 57\/2019` or an issuer, even if a caveat asks for one: that searches by words, without repealed acts\./u)
    // The order of the earlier sentences stays: the example, the act to take (by citation and issuer), then what a missing citation means.
    expect(line.indexOf('Take the act whose citation and issuer')).toBeLessThan(line.indexOf('If a caveat counts'))
    expect(line.indexOf('If a caveat counts')).toBeLessThan(line.indexOf('When the caveats say'))
  })

  it('sends a bill’s votes to its own page and says which Parliament lists and rows the server’s answer holds', () => {
    const section = part('## Parliamentary records', '## Courts')
    expect(section).toMatch(/\[its votes in the Chamber of Deputies\]\(https:\/\/transparenta\.eu\/parlament\/voturi\?q=555%2F2025\); both chambers' are on the bill's page\./u)
    expect(section).not.toMatch(/\[its votes\]\(https:\/\/transparenta\.eu\/parlament\/voturi\?q=/u)
    // The four other lists send their first page only without a filter (`isPageOne` in their loaders).
    expect(section).toMatch(/The server's answer holds the first page of results; without filters, so do `\/parlament\/grupuri`, `\/parlament\/comisii`, `\/parlament\/agenda` and `\/parlament\/stenograme`\./u)
    for (const list of ['grupuri', 'comisii', 'agenda', 'stenograme']) expect(read(`src/routes/parlament/_lists/${list}/index.tsx`), list).toMatch(/loaderDeps: \(\{ search \}\) => \(\{ firstPage: isPageOne\(search/u)
    expect(read('src/features/parliament/seo/parliament-list-loader.ts')).toContain('if (!firstPage || !shouldBlockLoaderForSsr()) return { complete: true }')
    expect(section).toMatch(/A group's members, the names in a vote and a member's activity are read in the browser: an empty list is not “none”\. MCP samples a member's activity\./u)
  })

  it('says how to reach a court: by its code, found among a county’s courts', () => {
    const section = part('## Courts', '## Elections')
    expect(section).toMatch(/A court's page is `\/justice\/courts\/\{code\}`\. Its code is in the links of `\/justice\/analytics\?judet=CJ`\./u)
    // A code is the portal's (`TribunalulCLUJ`), and the county's list is grouped by court, each row a link.
    expect(isCourtCode('TribunalulCLUJ')).toBe(true)
    expect(ANALYSIS_SEARCH_KEYS).toContain('judet')
  })

  it('defines a supplier group in words', () => {
    const suppliers = lineOf(procurement, '- The number of suppliers')
    expect(suppliers).toMatch(/is a number of groups: each disclosed fiscal code once, all undisclosed suppliers together as one, records without a supplier left out\. It is not a number of firms\./u)
  })

  it('gives a value range only with an institution or a county, and for direct purchases alone', () => {
    const line = lineOf(procurement, '- `valoare`')
    expect(line).toBe("- `valoare`: lei, `1000..5000` or `5000..`, direct purchases only. Add `cumparator` or `judet` (the buyer's county, `CJ`): country-wide the read can fail, which is not zero.")
    // No figure of a time limit: it is another service's, and moves.
    expect(line).not.toMatch(/\d+ ?(?:s\b|sec|seconds)/u)
    // As the page reads them.
    for (const valoare of ['1000..5000', '5000..']) {
      expect(unreadParams({ dupa: 'inregistrari', tip: 'directe', judet: 'CJ', valoare })).toEqual([])
      expect(unreadParams({ dupa: 'inregistrari', tip: 'directe', cumparator: '4305857', valoare })).toEqual([])
      for (const tip of ['contracte', 'acorduri']) expect(unreadParams({ tip, valoare }).map(({ param }) => param)).toEqual(['valoare'])
    }
    expect(queryOf({ tip: 'directe', valoare: '5000..' }).valoare).toEqual({ min: 5000, max: null })
  })

  it('says when direct purchases begin, and that an earlier period is not zero', () => {
    const line = lineOf(procurement, '- `perioada`')
    expect(line).toContain(`Direct purchases are published from ${DIRECT_COMPARABLE_FROM}; only isolated earlier records can appear. An earlier period is not covered, not zero.`)
    // The page's own words and its question „din 2018".
    expect(read('src/features/procurement/lib/analytics-text.ts')).toContain('Achizițiile directe sunt publicate din ${DIRECT_COMPARABLE_FROM}')
    expect(read('src/features/procurement/lib/analytics-questions.ts')).toContain(`from: '${DIRECT_COMPARABLE_FROM}-01'`)
  })

  it('counts a contract won jointly or over several lots once, and credits a joint win to no firm', () => {
    expect(procurement).toMatch(/A contract won jointly, or one over several lots, is one record\. Its award covers the whole contract, not one member's part, and a ranking by firm \(`dupa=firma`\) credits a joint win to no firm\./u)
    expect(unreadParams({ tip: 'contracte', dupa: 'firma' })).toEqual([])
    expect(queryOf({ tip: 'contracte', dupa: 'firma' }).dupa).toEqual({ axis: 'furnizor', level: 'cui' })
    // Never a framework among the contracts.
    expect(procurement).not.toMatch(/standalone/iu)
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
