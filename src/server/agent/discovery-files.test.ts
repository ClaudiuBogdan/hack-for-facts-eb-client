import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { stripMarkdownSuffix } from './representation'
import { MARKDOWN_RENDERERS } from './markdown-response'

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
