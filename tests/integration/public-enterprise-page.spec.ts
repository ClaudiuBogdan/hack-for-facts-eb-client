/**
 * Integration tests for one public enterprise's page
 * (`/public-enterprises/$cui`). The server reads the enterprise, its company
 * record and its last twelve months as a buyer from `VITE_API_URL` and renders
 * the page whole; on mount the browser reads only the D6 status check and the
 * supplier slice behind „Bani publici" (its payers and newest records). So these
 * tests hold the page to its structure and its address on live data — the
 * head, the bands in the pinned bar's order, the links that leave it, a CUI no
 * list holds — never to a figure the next source load changes. Tursib
 * (789401) is controlled by Consiliul Local Sibiu in ANAF's list.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'

/**
 * TEST-001: every GraphQL read the page makes, the server render's and the browser's, is answered from
 * tests/fixtures/ssr-api (recorded from the dev API with SSR_API_MODE=record, one snapshot, so the browser asks
 * with the build the server read), and an unrecorded read fails the test.
 */

const ROUTE = '/public-enterprises/789401'
const BANDS = ['afacerea', 'bani-publici', 'achizitii', 'conducere', 'control', 'surse'] as const

/**
 * The public-enterprise API is on the dev API only: against another (the
 * nightly's production API) the page has nothing to render, and these tests
 * say so instead of failing on it. Without the variable (a local dev server)
 * the page's own proxy decides, and the tests run.
 */
test.beforeAll(async () => {
  const api = process.env.VITE_API_URL
  if (!api) return
  const response = await fetch(`${api.replace(/\/+$/u, '')}/api/v1/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: '{ publicEnterpriseSources { family } }' }),
    signal: AbortSignal.timeout(20000),
  })
  const body = response.status === 404 ? null : ((await response.json().catch(() => null)) as { readonly errors?: readonly { readonly message?: string }[] } | null)
  const missing = response.status === 404 || (body?.errors ?? []).some((error) => error.message?.includes('Cannot query field "publicEnterpriseSources"'))
  test.skip(missing, `${api} does not serve the public-enterprise API`)
})

/** The D6 watch's status check (`procurementDaRelease`), with no variables; any other GraphQL read is named by its operation, or `anonymous`. */
const DISCLOSURE_STATUS = 'ProcurementDaRelease'
/** The buyer's direct purchases by category: read in the browser only, by design. */
const DIRECT_CATEGORIES = 'ProcurementBuyerDirectCategories'
/**
 * What it receives: „Bani publici" takes its sums from the server-read profile and only its payers and newest records from
 * the supplier slice, read in the browser after hydration, as on the company page (design, 3 Dec 2026).
 */
const SUPPLIER_SLICE = new Set(['ProcurementAggregates', 'ProcurementDaSupplierNewest', 'ProcurementWinnerContractAwards', 'ProcurementPartyNames', 'ProcurementCpvDivisions', 'ProcurementCutoff'])
const readName = (body: { readonly query?: unknown; readonly variables?: unknown; readonly operationName?: unknown } | null): string => {
  const named = typeof body?.operationName === 'string' ? body.operationName : typeof body?.query === 'string' ? /^\s*query\s+(\w+)/u.exec(body.query)?.[1] : undefined
  if (named === DISCLOSURE_STATUS) return JSON.stringify(body?.variables ?? {}) === '{}' ? DISCLOSURE_STATUS : `${DISCLOSURE_STATUS} with variables`
  return named ?? 'anonymous'
}

/**
 * Whether the server read the page whole: a partial read (a live read past its deadline) leaves its part to the
 * browser. Said by the page itself (`data-server-read`), not by its cache header: no page is public (CACHE-002).
 */
const isWhole = async (page: Page) => (await page.locator('[data-server-read]').getAttribute('data-server-read')) === 'whole'

test.describe('Public enterprise page — the server render', () => {
  test('the page draws its head and every band, in the pinned bar’s order', async ({ page }) => {
    const response = await page.goto(ROUTE)
    expect(response?.status()).toBe(200)
    await waitForPageReady(page)

    await expect(page).toHaveTitle(/^Tursib SA — Întreprinderi publice — Transparenta\.eu$/u)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tursib SA')
    await expect(page.getByText(/o controlează, după lista ANAF a întreprinderilor publice/u).first()).toBeVisible()
    const bar = page.getByRole('navigation', { name: 'Secțiunile paginii' })
    await expect(bar.getByRole('link')).toHaveCount(BANDS.length)
    for (const [position, id] of BANDS.entries()) {
      await expect(bar.getByRole('link').nth(position)).toHaveAttribute('href', `#${id}`)
      await expect(page.locator(`section#${id} h2`).first()).toBeVisible()
    }
    // The canonical a crawler reads is the server's. (Without VITE_SITE_URL, as in CI, the browser's head
    // re-run adds its own origin's: deployed builds set the variable, so the two agree there.)
    const html = await (await page.request.get(ROUTE)).text()
    expect(html).toMatch(/<link rel="canonical" href="[^"]*\/public-enterprises\/789401"/u)
  })

  test('the server’s HTML carries the page, its nodes survive hydration, and the browser reads only the supplier slice', async ({ page }) => {
    const html = await (await page.request.get(ROUTE)).text()
    expect(html).toContain('Tursib SA')
    for (const id of BANDS) expect(html).toContain(`id="${id}"`)

    await page.addInitScript(() => {
      const caught: Element[] = []
      ;(window as unknown as { __serverNodes: Element[] }).__serverNodes = caught
      new MutationObserver((records, observer) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof Element && (node.matches('h1') || node.matches('section#conducere'))) caught.push(node)
          }
        }
        if (caught.length >= 2) observer.disconnect()
      }).observe(document, { childList: true, subtree: true })
    })
    // A whole server render seeds every query: the browser reads no data on mount (in CI it could not). It only asks the
    // D6 watch's status check, which verifies the publication a (possibly CDN-kept) render was read under (design §24.4).
    const reads: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && /\/graphql(?:[?#]|$)/u.test(request.url())) reads.push(readName(request.postDataJSON()))
    })
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await page.waitForTimeout(1000)
    // A partial render (a live read past its deadline) is read again in the browser, as it should be.
    if (await isWhole(page)) {
      // No data read; the status check once, or twice when its first answer is older than the key the page was served under.
      // Accepted flake (root, 20 November 2026): for up to a minute after a publish the server can still render under the
      // status it keeps (60 s), the browser's fresh check rightly purges and reads again, and every attempt then fails.
      // The one data read the browser makes by design: the direct purchases by category, for a buyer that has some, are
      // never read on the server (the API can take past the render's deadline for them: owner, 23 November 2026). And the
      // supplier slice behind what the enterprise receives.
      expect(reads.filter((read) => read !== DISCLOSURE_STATUS && read !== DIRECT_CATEGORIES && !SUPPLIER_SLICE.has(read))).toEqual([])
      expect(reads.filter((read) => read === DIRECT_CATEGORIES).length).toBeLessThanOrEqual(1)
      expect([1, 2]).toContain(reads.filter((read) => read === DISCLOSURE_STATUS).length)
    } else test.info().annotations.push({ type: 'note', description: `partial server read: the browser read ${reads.join(', ') || 'nothing'}` })
    const kept = await page.evaluate(() => {
      const caught = (window as unknown as { __serverNodes: Element[] }).__serverNodes
      return { caught: caught.length, kept: caught.filter((node) => document.contains(node)).length }
    })
    expect(kept.caught).toBe(2)
    expect(kept.kept).toBe(2)
  })

  test('its links leave for the authority’s budget, the company page, the procurement page and its payers', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    // Each link needs its read: on a partial render, the one that failed is the browser's to read again.
    test.skip(!(await isWhole(page)), 'partial server read: the links wait on the browser')

    await expect(page.locator('section#control a[href="/entities/4270740"]').first()).toBeVisible()
    await expect(page.locator('section#control a[href^="/public-enterprises/"]').first()).toBeVisible()
    await expect(page.locator('a[href="/companies/789401"]').first()).toBeVisible()
    await expect(page.locator('section#achizitii a[href="/procurement/institutions/789401"]')).toBeVisible()
    // What it receives: once the supplier slice answers, its payers link to their procurement pages.
    await expect(page.locator('section#bani-publici a[href^="/procurement/institutions/"]').first()).toBeVisible()
  })

  test('on a phone, the page and its bar fit the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(ROUTE)
    await waitForPageReady(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('AMEPIP’s values, year by year, open on a click', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    // The tables need the indicator pages: on a partial render they may be the browser's to read again.
    test.skip(!(await isWhole(page)), 'partial server read: the indicators wait on the browser')

    const amepip = page.locator('section#conducere')
    await expect(amepip.getByRole('table')).toHaveCount(0)
    await amepip.getByRole('button', { name: /Toate valorile AMEPIP, pe ani/u }).click()
    await expect(amepip.getByRole('table')).toHaveCount(2)
  })
})

test.describe('Public enterprise page — the ways in', () => {
  test('a CUI no list holds is a 404', async ({ page }) => {
    const response = await page.goto('/public-enterprises/14399840')
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: 'Nu e o întreprindere publică' })).toBeVisible()
  })

  test('an address that is not a CUI is a 404, in the page’s own frame', async ({ page }) => {
    const response = await page.goto('/public-enterprises/RO789401')
    expect(response?.status()).toBe(404)
    // The params fail before the page's lazy file loads: the not-found page is the route's own all the same.
    await expect(page.getByRole('heading', { name: 'Nu e o întreprindere publică' })).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/u)
  })
})
