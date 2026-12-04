import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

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
