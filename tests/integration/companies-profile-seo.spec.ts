/**
 * The company profile's SEO, SSR and agent contract (docs/seo-agent-readiness/companies-profile-plan.md, contract
 * C1–C14 of docs/seo-agent-readiness.md): what a crawler or an agent gets without JavaScript, the markdown answer,
 * real 404s and 301s, the closed state of PRIV-GC4D, accessibility and the WebMCP tools.
 *
 * Server reads come from tests/fixtures/ssr-api:
 * - Automobile-Dacia SA (160796) was recorded for this spec (an eligible legal person, with public money): the open
 *   state, and the payers the markdown reads for agents only. Dacia has no published contract awards: the API answers
 *   that read with NOT_FOUND, which record mode does not keep (it keeps answers without errors), so that one answer
 *   was saved by hand as the dev API gave it on 30 Nov 2026 (ProcurementWinnerContractAwards-1786565fc76b).
 *   The direct-purchase recordings (ProcurementAggregates-e6d2061e6ad8, ProcurementDaSupplierNewest-075345c7ecd0)
 *   carry the shared snapshot's publication (2026-11-26T11:34:06.658728Z, build 1795692846658728), not the day
 *   they were recorded: the server keeps the newest publication it has seen, and a newer one would make every later
 *   spec's procurement reads ask under it (TEST-001: one recorded snapshot). Dacia has no direct purchase in either.
 *   Its public money (CompanyPublicMoney-ff8486f26bc3), which the markdown reads on its own since the page's server
 *   render no longer asks it (11 Dec 2026), was cut by hand from its recorded profile (CompanyProfile-ff8486f26bc3):
 *   the same API answer, its `cui` and `publicMoney` alone.
 * - ABC-CON-Internațional SRL (23617561) is companies-profile.spec's recording, made before the eligibility field
 *   existed: the server reads it closed, the safe default.
 * The browser's reads for ABC are mocked with companies-profile.spec's fixtures (tests/fixtures/companies-profile-flow,
 * read in place), its profile from this spec's folder with the field set (eligible), so the hydrated page offers its
 * tools.
 */
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

const DACIA = '160796'
const ABC = '23617561'
/** A code that passes the CNP checks but is no one's (born 1 January 2099), for what must never be kept or repeated. */
const CNP = '5990101401234'

/** A fixture of companies-profile.spec's folder; mock fixtures resolve under this spec's own (companies-profile-seo-flow). */
const shared = (name: string) => `../companies-profile-flow/${name}`

test.describe('Company profile - SEO, SSR and agents (contract)', () => {
  test.beforeEach(async ({ mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }
    await mockApi.mockGraphQL('CompanyRegistry', shared('company-registry'))
    await mockApi.mockGraphQL('CompanyAnalysisRelease', shared('company-analysis-release'))
    await mockApi.mockGraphQL('ProcurementDaRelease', shared('procurement-da-release'))
    await mockApi.mockGraphQL('ProcurementCutoff', shared('procurement-cutoff'))
    await mockApi.mockGraphQL('CompanyProfile', 'abc-profile-eligible', { variables: { cui: ABC } })
    await mockApi.mockGraphQL('CompanyPublicMoney', shared('abc-public-money'), { variables: { cui: ABC } })
    // Asked only of an open company, as this one is.
    await mockApi.mockGraphQL('CompanyPnrrContracts', 'no-pnrr-contracts', { variables: { cui: ABC } })
    await mockApi.mockGraphQL('CompanyRegistrationDiff', shared('abc-registration-diff'), { variables: { cui: ABC } })
    await mockApi.mockGraphQL('ProcurementAggregates', shared('abc-aggregates'), { variables: { scope: { supplierCui: ABC, grain: 'direct_acquisition' } } })
    await mockApi.mockGraphQL('ProcurementDaSupplierNewest', shared('abc-da-newest'), { variables: { filter: { supplierFiscalCode: ABC, outcomes: ['accepted'] } } })
    await mockApi.mockGraphQL('ProcurementWinnerContractAwards', shared('abc-winner-awards'), { variables: { winnerFiscalCode: ABC } })
    await mockApi.mockGraphQL('ProcurementPartyNames', shared('abc-supplier-name'), { variables: { supplierCuis: [ABC] } })
    await mockApi.mockGraphQL('ProcurementPartyNames', shared('abc-authority-names'), { variables: { supplierCuis: [] } })
    await mockApi.mockGraphQL('ProcurementCpvDivisions', shared('cpv-divisions'))
    await mockApi.mockGraphQL('JudicialCompanyLitigation', shared('abc-litigation'), { variables: { cui: ABC } })
  })

  test('C1–C7: an open company is indexed, named once, and readable without JavaScript', async ({ request }) => {
    const response = await request.get(`/companies/${DACIA}`, { headers: { accept: 'text/html' } })
    expect(response.status()).toBe(200)
    expect(response.headers()['cache-control']).toContain('no-store')
    expect(response.headers()['content-signal']).toBe('search=yes, ai-input=yes, ai-train=no')
    expect(response.headers()['link']).toContain(`</companies/${DACIA}.md>; rel="alternate"; type="text/markdown"`)

    const html = await response.text()
    expect(html).toContain(`<title>Automobile-Dacia SA — CUI ${DACIA} — Transparenta.eu</title>`)
    expect(html.match(/<link rel="canonical"/g) ?? []).toHaveLength(1)
    expect(html).toMatch(/<meta name="robots" content="index,follow"/)
    for (const lang of ['ro', 'en', 'x-default']) expect(html).toMatch(new RegExp(`hreflang="${lang}"`, 'i'))
    // The company's own Organization block (the site's, Transparenta.eu, is on every page).
    expect(html).toContain(`/companies/${DACIA}#company"`)
    expect(html).toContain(`"taxID":"${DACIA}"`)
    expect(html).not.toMatch(/streetAddress|foundingDate/)
    expect(html.match(/<main[\s>]/g) ?? []).toHaveLength(1)
    // The public money is read by the browser after the page (owner, 11 December 2026: the server must not wait for
    // it), so the server's HTML says it is loading, never that there is none; the markdown answer carries it for agents.
    expect(html).toContain('Se încarcă banii publici ai firmei')
    expect(html).not.toContain('Nu arătăm contracte publice')
  })

  test('C3: a payments view is noindex and names no canonical', async ({ request }) => {
    const html = await (await request.get(`/companies/${DACIA}?plati=contracte`)).text()
    expect(html).toMatch(/<meta name="robots" content="noindex,follow"/)
    expect(html).not.toContain('rel="canonical"')
    expect(html).not.toMatch(/#company"|"taxID"/)
  })

  test('C8: agents get the company as markdown, with who buys from it; other Accept headers get HTML', async ({ request }) => {
    const markdown = await request.get(`/companies/${DACIA}`, { headers: { accept: 'text/markdown' } })
    expect(markdown.status()).toBe(200)
    expect(markdown.headers()['content-type']).toBe('text/markdown; charset=utf-8')
    expect(markdown.headers()['cache-control']).toBe('private, no-store')
    const body = await markdown.text()
    expect(body).toMatch(/^---\ntitle: "Automobile-Dacia SA — CUI 160796/)
    expect(body).toContain('\n# Automobile-Dacia SA\n')
    expect(body).toContain('## Situațiile financiare, an cu an')
    // The public money, read for the markdown alone since the page's server render no longer reads it (owner,
    // 11 December 2026): there, never a missing section read as "none".
    expect(body).toContain('## Bani publici')
    expect(body).toMatch(/- Contracte de achiziție publică, 2007–2011 și fără an: 52\.572\.143 lei \(82 de contracte\)/u)
    expect(body).toContain('## Cine cumpără de la firmă (SEAP)')
    // The buyers' read answered (the heading alone is also written when it could not be read): the list has no record
    // for this code, said beside the total it does not cover.
    expect(body).toContain('Lista contractelor atribuite nu are înregistrări publicate pentru acest CUI. Totalul de la „Bani publici” (82 de contracte) e numărat separat și nu se adună cu lista.')
    expect(body).not.toMatch(/nu au putut fi citi/u)
    expect(body).toMatch(/\n```json\n\{"@context":"https:\/\/schema\.org","@graph":\[[\s\S]*\]\}\n```\n$/)

    const suffix = await request.get(`/companies/${DACIA}.md`)
    expect(suffix.status()).toBe(200)
    expect(suffix.headers()['content-type']).toBe('text/markdown; charset=utf-8')
    // A query holding a valid CNP is repeated by neither the markdown nor the page's link to it (owner, 1 Dec 2026).
    const withCode = await request.get(`/companies/${DACIA}.md?ref=${CNP}`)
    expect(withCode.status()).toBe(200)
    expect(await withCode.text()).not.toContain(CNP)
    const pageWithCode = await request.get(`/companies/${DACIA}?ref=${CNP}`, { headers: { accept: 'text/html' } })
    expect(pageWithCode.headers()['link']).toContain(`</companies/${DACIA}.md>; rel="alternate"; type="text/markdown"`)
    expect(pageWithCode.headers()['link']).not.toContain(CNP)
    const json = await request.get(`/companies/${DACIA}`, { headers: { accept: 'application/json' } })
    expect(json.status()).toBe(200)
    expect(json.headers()['content-type']).toContain('text/html')
  })

  test('C1: other spellings move to the digits; what is not a CUI is a 404 that repeats nothing', async ({ request }) => {
    const moved = await request.get(`/companies/RO0${DACIA}?plati=contracte`, { maxRedirects: 0 })
    expect(moved.status()).toBe(301)
    expect(moved.headers()['location']).toContain(`/companies/${DACIA}?plati=contracte`)
    // A redirect that carries a valid CNP (a canonical 301, the router's trailing-slash 307) is kept by no cache.
    for (const path of [`/companies/RO${DACIA}?ref=${CNP}`, `/companies/${CNP}/`]) {
      const carried = await request.get(path, { maxRedirects: 0 })
      expect(carried.status()).toBeGreaterThanOrEqual(300)
      expect(carried.status()).toBeLessThan(400)
      expect(carried.headers()['cache-control']).toBe('no-store')
      expect(carried.headers()['cdn-cache-control']).toBe('no-store')
    }

    expect((await request.get('/companies/abc')).status()).toBe(404)
    for (const path of ['/companies/1234567890123', '/companies/RO1234567890123']) {
      const personalCode = await request.get(path)
      expect(personalCode.status()).toBe(404)
      // Kept by no cache: the router's state script carries the asked address back to the one who typed it, no one else.
      expect(personalCode.headers()['cache-control']).toContain('no-store')
      // Neither the title nor any text the page shows repeats the code (the router's own state script carries the URL asked).
      const text = (await personalCode.text()).replace(/<script[\s\S]*?<\/script>/gu, '').replace(/<[^>]+>/gu, ' ')
      expect(text).not.toContain('1234567890123')
    }
  })

  test('PRIV-GC4D: a company the server cannot call an eligible legal person stays out of indexes and agent outputs', async ({ request }) => {
    const response = await request.get(`/companies/${ABC}`)
    expect(response.status()).toBe(200)
    expect(response.headers()['link'] ?? '').not.toContain('.md>')
    // No search, no AI input: the site's policy is an open company's only (owner, 1 Dec 2026).
    expect(response.headers()['content-signal']).toBe('search=no, ai-input=no, ai-train=no')
    const html = await response.text()
    expect(html).toContain(`<title>Profil firmă — CUI ${ABC} — Transparenta.eu</title>`)
    expect(html).toMatch(/<meta name="robots" content="noindex,follow"/)
    expect(html).not.toContain('rel="canonical"')
    expect(html).not.toMatch(/#company"|"taxID"|og:url|hreflang/)
    expect((await request.get(`/companies/${ABC}.md`)).status()).toBe(404)
  })

  test('C12: no serious or critical axe violations in the profile', async ({ page }) => {
    await page.goto(`/companies/${ABC}`)
    await waitForHydration(page)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30000 })
    const { default: AxeBuilder } = await import('@axe-core/playwright')
    // The muted-text contrast is the site-wide carve-out (SEO-027).
    const results = await new AxeBuilder({ page }).include('main').disableRules(['color-contrast']).analyze()
    const blocking = results.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    expect(blocking.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  })

  test('C11: an open company registers its four WebMCP tools where the browser offers them', async ({ page }) => {
    await page.addInitScript(() => {
      const tools: Array<{ name: string; execute: (input: unknown, options: unknown) => Promise<unknown> }> = []
      Object.defineProperty(document, 'modelContext', {
        configurable: true,
        value: { registerTool: async (tool: (typeof tools)[number]) => void tools.push(tool) },
      })
      ;(window as unknown as { __webmcpTools: typeof tools }).__webmcpTools = tools
    })
    await page.goto(`/companies/${ABC}`)
    await waitForHydration(page)
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __webmcpTools: Array<{ name: string }> }).__webmcpTools.map((tool) => tool.name)), { timeout: 30000 })
      .toEqual(['get_company_summary', 'get_company_financials', 'get_company_public_money', 'show_company_payments'])
    const summary = await page.evaluate(async () => {
      const tool = (window as unknown as { __webmcpTools: Array<{ name: string; execute: (i: unknown, o: unknown) => Promise<unknown> }> }).__webmcpTools.find((t) => t.name === 'get_company_summary')
      return tool?.execute({}, { signal: new AbortController().signal })
    })
    expect(summary).toMatchObject({ status: 'ready', company: { cui: ABC } })
  })
})
