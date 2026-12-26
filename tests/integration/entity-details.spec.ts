/**
 * Entity Details Page Integration Tests
 *
 * Covers the current primarie-derived analysis experience rendered by
 * /entities/:cui. Legacy entity tabs are intentionally not asserted here.
 */

import { test, expect } from '../utils/ssr-api/test'
import type { Page } from '@playwright/test'
import type { MockApiFixture } from '../utils/types'
import { waitForHydration } from '../utils/test-helpers'
import { mockMapReads } from '../utils/map-mocks'

// The map's grouped-series read, answered from the dev API's recorded answers (TEST-001).
test.beforeEach(async ({ page }) => {
  await mockMapReads(page)
})

const TEST_ENTITY_CUI = '4305857'

async function mockEntityDetailsOperations(mockApi: MockApiFixture) {
  await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata')
  await mockApi.mockGraphQL('GetEntityBudget', 'entity-budget')
  await mockApi.mockGraphQL(
    'GetEntityLineItems',
    ['entity-line-items-expense', 'entity-line-items-income'],
  )
  await mockApi.mockGraphQL('GetEntityRelationships', 'challenge-entity-relationships')
  await mockApi.mockGraphQL('EntitySubordinateRanking', 'entity-subordinate-ranking')
  await mockApi.mockGraphQL('GetEntityReports', 'entity-reports')
  await mockApi.mockGraphQL('GetEntityLatestExecutionMonth', 'shared/entity-latest-execution-month')
  await mockApi.mockGraphQL('GetReports', 'get-reports')
  // Read in the browser (TEST-001): the dev API's answers of 2026-11-25, the functional chapter 51 series of
  // 2016–2026 and the 2025 UAT population, cut to Cluj-Napoca's cell (the country's 3,186 cells are 845 KB).
  await mockApi.mockGraphQL('GetExecutionLineItemsAnalytics', 'execution-analytics-fn51')
  await mockApi.mockGraphQL('MapPopulation', 'map-population-uat-2025')
}

async function openEntityDetails(page: Page) {
  await page.goto(`/entities/${TEST_ENTITY_CUI}?year=2025`)
  await expect(
    page.getByRole('heading', { name: /MUNICIPIUL CLUJ-NAPOCA/i, level: 1 }),
  ).toBeVisible({ timeout: 15000 })
  await waitForHydration(page)
}

test.describe('Entity Details Page', () => {
  test.beforeEach(async ({ page, mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }

    await mockEntityDetailsOperations(mockApi)
    await openEntityDetails(page)
  })

  test('displays entity header with current analysis controls', async ({ page }) => {
    await expect(
      page.getByRole('heading', { name: /MUNICIPIUL CLUJ-NAPOCA/i, level: 1 }),
    ).toBeVisible()
    // The registry lists November, but the latest published execution figures are for October.
    await expect(page.getByTestId('entity-latest-report')).toHaveText('Ultimul raport: octombrie 2026')

    await expect(page.getByText(/CLUJ/i).first()).toBeVisible()
    // SSR can provide the initial value before browser API mocks run. Assert the
    // selected-year display contract here; numeric/source parity is tested in the API suite.
    await expect(page.getByText(/\d[\d.,\s]* (?:locuitori|inhabitants)\s*·\s*2025/).first()).toBeVisible()

    const viewMenuButton = page.getByRole('button', {
      name: /alege vizualizarea entității|choose entity view/i,
    }).first()
    await expect(viewMenuButton).toBeVisible()
    await expect(viewMenuButton).toContainText(/Execuții Bugetare|Budget Execution/i)

    const reportControlsButton = page.getByRole('button', {
      name: /deschide filtrele de raportare|open reporting filters/i,
    }).first()
    await expect(reportControlsButton).toBeVisible()
  })

  test('displays financial summary and budget analysis sections', async ({ page }) => {
    await expect(page.getByText(/^Venituri$|^Income$/i).first()).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText(/^Cheltuieli$|^Expenses$/i).first()).toBeVisible()
    await expect(
      page.getByText(/Venituri - Cheltuieli|Income - Expenses/i).first(),
    ).toBeVisible()
    // Visible text only: the collapsed sidebar's hidden currency switch also says RON.
    await expect(page.getByText(/RON/).filter({ visible: true }).first()).toBeVisible()

    await expect(
      page.getByText(/Evoluție Financiară|Financial Trends/i).first(),
    ).toBeVisible({ timeout: 10000 })

    await expect(
      page.getByText(/Distribuția Cheltuielilor|Spending breakdown/i).first(),
    ).toBeVisible({ timeout: 10000 })

    await expect(
      page.getByRole('button', { name: /Arată venituri|Show revenue/i }).first(),
    ).toBeVisible()
    await expect(
      page.getByRole('button', {
        name: /Arată (cum|pe ce) s-au cheltuit banii|Show (how the money was spent|where the money was spent)/i,
      }).first(),
    ).toBeVisible()
  })

  test('displays current view and report actions', async ({ page }) => {
    const viewNavigator = page.getByTestId('challenge-entity-view-navigator')
    await expect(viewNavigator).toBeVisible({ timeout: 10000 })
    await expect(
      viewNavigator.getByRole('button', {
        name: /Achiziții publice|Public procurement/i,
      }),
    ).toBeVisible()
    await expect(viewNavigator.getByRole('button', { name: /Angajamente|Commitments/i })).toBeVisible()
    await expect(viewNavigator.getByRole('button', { name: /INS/i })).toBeVisible()
    await expect(viewNavigator.getByRole('button', { name: /Contact/i })).toBeVisible()

    await expect(page.getByRole('button', { name: /Arată doar entitatea|Show entity only/i }).first())
      .toBeVisible()
    await expect(page.getByRole('button', { name: /Arată per capita|Show per capita/i }).first())
      .toBeVisible()
  })

  test('navigates from main info to another current analysis view', async ({ page }) => {
    await waitForHydration(page)

    const commitmentsViewButton = page
      .getByTestId('challenge-entity-view-navigator')
      .getByRole('button', { name: /^Angajamente$|^Commitments$/i })

    await expect(commitmentsViewButton).toBeEnabled({ timeout: 10000 })

    await Promise.all([
      page.waitForURL(/view=commitments/, { timeout: 10000 }),
      commitmentsViewButton.click(),
    ])
  })

  test('normalizes legacy entity views into main info content', async ({ page }) => {
    await page.goto(`/entities/${TEST_ENTITY_CUI}?view=expense-trends`)

    await expect(
      page.getByRole('heading', { name: /MUNICIPIUL CLUJ-NAPOCA/i, level: 1 }),
    ).toBeVisible({ timeout: 15000 })

    const viewMenuButton = page.getByRole('button', {
      name: /alege vizualizarea entității|choose entity view/i,
    }).first()
    await expect(viewMenuButton).toContainText(/Execuții Bugetare|Budget Execution/i)
    await expect(
      page.getByText(/Distribuția Cheltuielilor|Spending breakdown/i).first(),
    ).toBeVisible({ timeout: 10000 })
  })

  test('opens the procurement view in the page year, follows a year change, and reads no budget line items', async ({ page }) => {
    // The view's procurement reads are the browser's own: here they fail, so the view offers a retry, and the page stands.
    const procurementReads: string[] = []
    const lineItemReads: string[] = []
    // The years the procurement reads scope the institution to (`{ authorityCui, year }`): the page's year, not the default one.
    const scopedYears = new Set<unknown>()
    await page.route('**/graphql**', async (route) => {
      const request = route.request()
      const operation = request.method() === 'POST' ? /query\s+(\w+)/.exec(request.postData() ?? '')?.[1] : undefined
      if (operation === 'GetEntityLineItems') lineItemReads.push(operation)
      if (operation?.startsWith('Procurement')) {
        procurementReads.push(operation)
        const variables = (request.postDataJSON() as { variables?: Record<string, unknown> } | null)?.variables ?? {}
        for (const scope of Object.values(variables)) {
          if (scope && typeof scope === 'object' && (scope as { authorityCui?: unknown }).authorityCui === TEST_ENTITY_CUI) {
            scopedYears.add((scope as { year?: unknown }).year)
          }
        }
        await route.fulfill({ status: 503, body: '' })
        return
      }
      await route.fallback()
    })

    await page.goto(`/entities/${TEST_ENTITY_CUI}?year=2024&view=contracts`)
    await expect(
      page.getByRole('heading', { name: /MUNICIPIUL CLUJ-NAPOCA/i, level: 1 }),
    ).toBeVisible({ timeout: 15000 })
    await waitForHydration(page)

    const viewMenuButton = page.getByRole('button', {
      name: /alege vizualizarea entității|choose entity view/i,
    }).first()
    await expect(viewMenuButton).toContainText(/Achiziții publice|Public procurement/i)
    await expect(page.getByRole('button', { name: /Încearcă din nou|Try again/i })).toBeVisible({ timeout: 30000 })
    expect(procurementReads.length).toBeGreaterThan(0)
    expect(scopedYears.has(2024)).toBe(true)
    expect(scopedYears.has(2025)).toBe(false)

    // The head's year changes: the procurement reads follow it, and still no line item is read.
    scopedYears.clear()
    await page.getByRole('button', { name: /deschide filtrele de raportare|open reporting filters/i }).first().click()
    await page.getByRole('radio', { name: '2023' }).click()
    await expect(page).toHaveURL(/year=2023/)
    await expect.poll(() => scopedYears.has(2023), { timeout: 30000 }).toBe(true)
    expect(scopedYears.has(2024)).toBe(false)
    expect(lineItemReads).toEqual([])
  })
})

// The owner's default (6 Dec 2026): a bare address opens on 2026, the year in progress, and reads its line items for 2026.
test.describe('Entity Details - default year', () => {
  test('a bare address opens on 2026 and reads that year', async ({ page, mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }
    await mockEntityDetailsOperations(mockApi)
    type LineItemFilter = { reportingYear?: { eq?: unknown }; frequency?: { eq?: unknown }; accountCategory?: { eq?: unknown }; entityCuis?: { in?: unknown[] } }
    const lineItemFilters: LineItemFilter[] = []
    await page.route('**/graphql**', async (route) => {
      const request = route.request()
      if (request.method() === 'POST' && /query\s+GetEntityLineItems\b/.test(request.postData() ?? '')) {
        const filter = (request.postDataJSON() as { variables?: { filter?: LineItemFilter } } | null)?.variables?.filter
        if (filter) lineItemFilters.push(filter)
      }
      await route.fallback()
    })

    await page.goto(`/entities/${TEST_ENTITY_CUI}`)
    await expect(page.getByRole('heading', { name: /MUNICIPIUL CLUJ-NAPOCA/i, level: 1 })).toBeVisible({ timeout: 15000 })
    await waitForHydration(page)

    await expect(page.getByRole('button', { name: /deschide filtrele de raportare|open reporting filters/i }).first()).toContainText('2026')
    // Both the income and the expenses are read for the whole of 2026, for this institution.
    const yearReadsFor = (category: string) =>
      lineItemFilters.some(
        (filter) =>
          filter.accountCategory?.eq === category &&
          filter.reportingYear?.eq === 2026 &&
          filter.frequency?.eq === 'YEAR' &&
          JSON.stringify(filter.entityCuis?.in) === JSON.stringify([TEST_ENTITY_CUI]),
      )
    await expect.poll(() => [yearReadsFor('INCOME'), yearReadsFor('EXPENSE')], { timeout: 30000 }).toEqual([true, true])
  })
})

// The page scrolls; the line items never get a scroll of their own, even when names wrap on a narrow phone.
test.describe('Entity Details - line items on a phone', () => {
  test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true })

  test('shows every line item in full, with no scroll inside the list', async ({ page, mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }
    await mockEntityDetailsOperations(mockApi)
    await openEntityDetails(page)
    const frame = page.locator('div[style*="--budget-rows"]')
    await frame.scrollIntoViewIfNeeded()
    await expect(frame.getByTestId('budget-group-reservation')).toHaveCount(0, { timeout: 15000 })
    await expect.poll(() => frame.evaluate((el) => ({
      overflow: getComputedStyle(el).overflowY,
      clipped: el.scrollHeight > el.clientHeight + 1,
    }))).toEqual({ overflow: 'visible', clipped: false })
  })
})

test.describe('Entity Details - redesign transport boundary', () => {
  test('does not dispatch legacy entity endpoints', async ({ page, mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }

    await page.addInitScript(() => {
      let runtimeConfig: Record<string, string> = {}
      Object.defineProperty(window, '__APP_RUNTIME_CONFIG__', {
        configurable: false,
        get: () => runtimeConfig,
        set: (next: Record<string, string>) => {
          runtimeConfig = { ...next, VITE_API_MODE: 'redesign' }
        },
      })
    })

    const forbiddenRequests: string[] = []
    const redesignRankingRequests: string[] = []
    const nativeMapRequests: string[] = []
    const nativeMapPath = '/api/v1/advanced-map-analytics/grouped-series'
    await page.route(`**${nativeMapPath}`, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.abort('blockedbyclient')
        return
      }
      const body = route.request().postDataJSON() as {
        granularity: 'UAT' | 'County'
        series: { id: string }[]
      }
      await route.fulfill({ json: { ok: true, data: {
        manifest: { generated_at: '2026-09-07T00:00:00Z', format: 'wide_matrix_v1',
          granularity: body.granularity, series: body.series.map((series) => ({
            series_id: series.id, unit: 'RON', defined_value_count: 1,
          })) },
        payload: { mime: 'text/csv', compression: 'none', data: [
          ['siruta_code', ...body.series.map((series) => series.id)].join(','),
          ['54975', ...body.series.map(() => '2000000')].join(','),
        ].join('\n') }, warnings: [],
      } } })
    })
    page.on('request', (request) => {
      const pathname = new URL(request.url()).pathname
      if (
        request.method() === 'POST' &&
        pathname.endsWith('/api/v1/graphql') &&
        (request.postData() ?? '').includes('EntitySubordinateRanking')
      ) {
        redesignRankingRequests.push(pathname)
      }
      if (pathname === nativeMapPath && request.method() === 'POST') {
        nativeMapRequests.push(pathname)
      }
      if (
        (pathname.endsWith('/graphql') &&
          !pathname.endsWith('/api/v1/graphql')) ||
        (pathname.startsWith('/api/v1/advanced-map-analytics') && (pathname !== nativeMapPath || request.method() !== 'POST'))
      ) {
        forbiddenRequests.push(`${request.method()} ${pathname}`)
      }
    })

    await mockEntityDetailsOperations(mockApi)
    await openEntityDetails(page)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(
      page.getByText(/Instituții subordonate|Subordinate institutions/i).first(),
    ).toBeVisible({ timeout: 10000 })

    // The jump to the end passed the map, which starts only near the screen: go to it.
    await page.locator('#challenge-entity-map-preview-switcher').scrollIntoViewIfNeeded()
    await expect.poll(() => nativeMapRequests.length).toBeGreaterThan(0)
    expect(forbiddenRequests).toEqual([])
    expect(redesignRankingRequests.length).toBeGreaterThan(0)
  })
})

test.describe('Entity Details - SSR Metadata and Share Image', () => {
  test('returns entity-specific SSR meta tags with dynamic image URL', async ({ request, mockApi }) => {
    if (mockApi.mode !== 'live') {
      test.skip()
      return
    }

    const response = await request.get(`/entities/${TEST_ENTITY_CUI}?year=2025&period=YEAR&normalization=total&currency=RON`)
    expect(response.ok()).toBeTruthy()

    const html = await response.text()

    const titleMatch = html.match(/<title>([^<]+)<\/title>/i)
    expect(titleMatch?.[1]).toContain('Transparenta.eu')
    expect(titleMatch?.[1]).toContain('Buget')

    const descriptionMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i)
    expect(descriptionMatch?.[1]).toBeTruthy()
    // The head names the entity as its heading does (word case), not in the source's capitals.
    expect(descriptionMatch?.[1]).toContain('Municipiul Cluj-Napoca')

    const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)
    expect(ogTitleMatch?.[1]).toContain('Transparenta.eu')

    const ogImageMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)
    expect(ogImageMatch?.[1]).toContain(`/entities/${TEST_ENTITY_CUI}/share-image.png?`)

    const twitterImageMatch = html.match(/<meta\s+name="twitter:image"\s+content="([^"]+)"/i)
    expect(twitterImageMatch?.[1]).toContain(`/entities/${TEST_ENTITY_CUI}/share-image.png?`)
  })

  test('serves share image endpoint as PNG', async ({ request, mockApi }) => {
    if (mockApi.mode !== 'live') {
      test.skip()
      return
    }

    const imageResponse = await request.get(
      `/entities/${TEST_ENTITY_CUI}/share-image.png?year=2025&period=YEAR&normalization=total&currency=RON`,
    )

    expect(imageResponse.status()).toBe(200)

    const contentType = imageResponse.headers()['content-type']
    expect(contentType).toContain('image/png')

    const cacheControl = imageResponse.headers()['cache-control']
    expect(cacheControl).toContain('max-age=86400')
    expect(cacheControl).toContain('s-maxage=86400')

    const body = await imageResponse.body()
    expect(body.length).toBeGreaterThan(100)

    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    expect(Buffer.from(body).subarray(0, 8).equals(pngSignature)).toBe(true)
  })
})

/**
 * The SEO, SSR and agent pilot's contract on this page
 * (docs/seo-agent-readiness/entities-pilot-plan.md §1): what a crawler or an
 * agent gets without JavaScript, the markdown answer, real 404s, accessibility,
 * and the WebMCP tools. Server reads come from tests/fixtures/ssr-api.
 */
test.describe('Entity Details - SEO, SSR and agents (pilot contract)', () => {
  test.beforeEach(async ({ mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }
    await mockEntityDetailsOperations(mockApi)
  })

  test('C1–C7: the bare page is indexed, named once, and readable without JavaScript', async ({ request }) => {
    const response = await request.get(`/entities/${TEST_ENTITY_CUI}`, { headers: { accept: 'text/html' } })
    expect(response.status()).toBe(200)
    expect(response.headers()['content-signal']).toBe('search=yes, ai-input=yes, ai-train=no')
    expect(response.headers()['vary']).toMatch(/accept/i)
    expect(response.headers()['link']).toContain(`</entities/${TEST_ENTITY_CUI}.md>; rel="alternate"; type="text/markdown"`)
    const html = await response.text()

    expect(html.match(/<link rel="canonical"/g) ?? []).toHaveLength(1)
    expect(html).not.toContain('name="canonical"')
    expect(html).toMatch(/<meta name="robots" content="index,follow"/)
    for (const lang of ['ro', 'en', 'x-default']) expect(html).toMatch(new RegExp(`hreflang="${lang}"`, 'i'))
    expect(html).toMatch(/<title>Municipiul Cluj-Napoca — Buget \d{4} — Transparenta\.eu<\/title>/)
    expect(html).toContain('"@type":"WebPage"')
    expect(html.match(/<main[\s>]/g) ?? []).toHaveLength(1)
    expect(html).toContain('Vezi datele graficului')
    expect(html.match(/<tr[\s>]/g)?.length ?? 0).toBeGreaterThan(3)
    expect(html).not.toContain('Se încarcă harta')
  })

  test('C3: a view-state variant is noindex and names no canonical', async ({ request }) => {
    const html = await (await request.get(`/entities/${TEST_ENTITY_CUI}?year=2025`)).text()

    expect(html).toMatch(/<meta name="robots" content="noindex,follow"/)
    expect(html).not.toContain('rel="canonical"')
  })

  test('C8: agents asking for markdown get the page as markdown; other agent Accept headers get HTML, never a 500', async ({ request }) => {
    const markdown = await request.get(`/entities/${TEST_ENTITY_CUI}`, { headers: { accept: 'text/markdown' } })
    expect(markdown.status()).toBe(200)
    expect(markdown.headers()['content-type']).toBe('text/markdown; charset=utf-8')
    expect(markdown.headers()['cache-control']).toBe('private, no-store')
    const body = await markdown.text()
    expect(body).toMatch(/^---\ntitle: "Municipiul Cluj-Napoca — Buget/)
    expect(body).toContain('\n# Municipiul Cluj-Napoca\n')
    expect(body).toMatch(/\| Venituri \| .* RON \|/)
    expect(body).toContain('## Evoluție')
    // The markdown-only sections (owner's D2), from the recorded reads.
    expect(body).toContain('## Cheltuieli pe capitole funcționale')
    // A chapter's code leads to its own page, under the same two digits.
    expect(body).toMatch(/\| [^|]+ \| \[(\d{2})\]\([^)\s]*\/classifications\/functional\/\1\) \| .* RON \|/)
    // The page's own JSON-LD closes the markdown (plan C8).
    expect(body).toMatch(/\n```json\n\{"@context":"https:\/\/schema\.org","@graph":\[[\s\S]*\]\}\n```\n$/)

    const suffix = await request.get(`/entities/${TEST_ENTITY_CUI}.md`)
    expect(suffix.status()).toBe(200)
    expect(suffix.headers()['content-type']).toBe('text/markdown; charset=utf-8')

    for (const accept of ['application/json', 'text/plain']) {
      const response = await request.get(`/entities/${TEST_ENTITY_CUI}`, { headers: { accept } })
      expect(response.status(), accept).toBe(200)
      expect(response.headers()['content-type']).toContain('text/html')
    }
  })

  test('C1: no CUI at all is a 404 before any read; other spellings move to the digits', async ({ request }) => {
    expect((await request.get('/entities/abc')).status()).toBe(404)
    const moved = await request.get(`/entities/RO0${TEST_ENTITY_CUI}?year=2025`, { maxRedirects: 0 })
    expect(moved.status()).toBe(301)
    expect(moved.headers()['location']).toContain(`/entities/${TEST_ENTITY_CUI}?year=2025`)
    // A .md address keeps asking for markdown through the redirect.
    const movedMarkdown = await request.get(`/entities/RO0${TEST_ENTITY_CUI}.md`, { maxRedirects: 0 })
    expect(movedMarkdown.status()).toBe(301)
    expect(movedMarkdown.headers()['location']).toMatch(new RegExp(`/entities/${TEST_ENTITY_CUI}\\.md$`))
  })

  test('C12: no serious or critical axe violations beyond the owner\'s carve-outs', async ({ page }) => {
    await openEntityDetails(page)
    const { default: AxeBuilder } = await import('@axe-core/playwright')
    // Carved out of the pilot by the owner (2026-11-28): SEO-027 contrast, SEO-028 nested accordion triggers.
    const results = await new AxeBuilder({ page }).include('main').disableRules(['color-contrast', 'nested-interactive']).analyze()
    const blocking = results.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    expect(blocking.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  })

  test('C11: the page registers its WebMCP tools where the browser offers them', async ({ page }) => {
    await page.addInitScript(() => {
      const tools: Array<{ name: string; execute: (input: unknown, options: unknown) => Promise<unknown> }> = []
      Object.defineProperty(document, 'modelContext', {
        configurable: true,
        value: { registerTool: async (tool: (typeof tools)[number]) => void tools.push(tool) },
      })
      ;(window as unknown as { __webmcpTools: typeof tools }).__webmcpTools = tools
    })
    await openEntityDetails(page)

    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __webmcpTools: Array<{ name: string }> }).__webmcpTools.map((tool) => tool.name)))
      .toEqual(['get_entity_summary', 'get_entity_budget_evolution', 'set_entity_view', 'search_entities', 'open_entity'])
    const summary = await page.evaluate(async () => {
      const tool = (window as unknown as { __webmcpTools: Array<{ name: string; execute: (i: unknown, o: unknown) => Promise<unknown> }> }).__webmcpTools.find((t) => t.name === 'get_entity_summary')
      return tool?.execute({}, { signal: new AbortController().signal })
    })
    expect(summary).toMatchObject({ entity: { name: 'Municipiul Cluj-Napoca', cui: TEST_ENTITY_CUI } })
  })
})
