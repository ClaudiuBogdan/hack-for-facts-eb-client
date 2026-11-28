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
