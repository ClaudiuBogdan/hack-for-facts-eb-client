/**
 * Integration tests for the /companies hub: the figures are the client's
 * snapshot, so the page asks the API for nothing but the search; its choices
 * are in the URL; its links open the companies analysis and the profiles; and
 * the retired directory's addresses lead to the analysis for good.
 *
 * GraphQL is mocked (fixtures under tests/fixtures/companies-hub-flow/).
 */

import { test, expect } from '../utils/integration-base'
import { waitForHydration, waitForPageReady } from '../utils/test-helpers'
import type { MockApiFixture } from '../utils/types'

async function setupMocks(mockApi: MockApiFixture): Promise<void> {
  // The hub's field is the landing search pinned to `docTypes: ['company']`.
  await mockApi.mockGraphQL('SearchEntities', 'search-entities-dante')
}

/** The router JSON-encodes array search params, so read them back decoded. */
function searchParam(url: string, key: string): string | null {
  return new URL(url).searchParams.get(key)
}

test.describe('Companies hub', () => {
  test.beforeEach(async ({ mockApi }) => {
    await setupMocks(mockApi)
  })

  test('renders every band without asking the API for figures', async ({ page }) => {
    // The transports send `{ query, variables }` with no `operationName`, so the
    // name is read from the document itself, as the mock layer does.
    const operations: string[] = []
    const operationOf = (body: string | null): string | undefined => {
      try {
        const { query } = JSON.parse(body ?? '{}') as { query?: string }
        return /\b(?:query|mutation)\s+(\w+)/.exec(query ?? '')?.[1]
      } catch {
        return undefined
      }
    }
    page.on('request', (request) => {
      const operation = operationOf(request.postData())
      if (operation) operations.push(operation)
    })

    await page.goto('/companies')
    await waitForPageReady(page)

    await expect(page.getByRole('heading', { name: /Firmele din/, level: 1 })).toBeVisible({ timeout: 30000 })
    await expect(page.getByTestId('company-hub-leaders')).toContainText('OMV PETROM SA')
    // The analysis's derived activity selection, each class in its own revision — no ANAF code read into a division.
    await expect(page.getByTestId('company-hub-activities')).toContainText('4711 · ONRC Rev.3')
    await expect(page.getByTestId('company-hub-activities-rest')).toContainText('Mai multe activități clasificate ONRC, niciuna selectată')
    // Company size as three bars; the table behind them is for assistive technology.
    await expect(page.getByTestId('company-hub-size-bars')).toBeVisible()
    // No qualified breakdown of the year's new companies exists: none is drawn.
    await expect(page.getByTestId('company-hub-new-sectors')).toHaveCount(0)

    // The search may warm up; nothing else may be asked for.
    expect(operations.filter((name) => name !== 'SearchEntities')).toEqual([])
  })

  test.describe('on a wide screen', () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    // The title stands at the same height as on the other hubs: its column starts at the top of the hero, never
    // centred against the leaders' card (owner, 6 Dec 2026; centred, it stood 71px lower than on /procurement).
    test('opens the head at the top of the hero, beside the leaders', async ({ page }) => {
      await page.goto('/companies')
      const trail = page.getByRole('navigation', { name: /Ești aici|You are here/ })
      await expect(trail).toBeVisible({ timeout: 30000 })
      const offset = await trail.evaluate((nav) => {
        const grid = nav.closest('.grid')
        return grid ? Math.round(nav.getBoundingClientRect().top - grid.getBoundingClientRect().top) : null
      })
      expect(offset).toBe(0)
    })
  })

  test('a figure opens its band, by its own measure', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    await page.getByRole('link', { name: 'Salariați', exact: true }).first().click()
    await expect(page).toHaveURL(/domenii=salariati#domenii$/, { timeout: 30000 })
    await expect(
      page.getByRole('radiogroup', { name: 'Domeniile după' }).getByRole('radio', { name: 'Salariați' }),
    ).toHaveAttribute('aria-checked', 'true')
  })

  test('the section bar marks the band being read, and on a phone keeps it in view', async ({ page }) => {
    await page.goto('/companies')
    await waitForHydration(page)

    const bar = page.getByRole('navigation', { name: 'Secțiunile paginii' })
    await bar.getByRole('link', { name: /Domenii/ }).click()
    await expect(page).toHaveURL(/#domenii$/)
    await expect(bar.getByRole('link', { name: /Domenii/ })).toHaveAttribute('aria-current', 'location')

    // On a phone the list scrolls sideways: from the head, where no band is marked, the last band's link starts
    // past its edge, and reading that band brings it into the list's own view.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.setViewportSize({ width: 360, height: 740 })
    await expect(bar.locator('[aria-current]')).toHaveCount(0)
    const lastInList = () =>
      page.evaluate(() => {
        const list = document.querySelector('nav[aria-label="Secțiunile paginii"] ol')
        const link = list?.querySelector('a[href="#infiintari"]')
        if (!list || !link) return null
        const [box, item] = [list.getBoundingClientRect(), link.getBoundingClientRect()]
        return { inside: item.left >= box.left - 1 && item.right <= box.right + 1, scrolled: list.scrollLeft }
      })
    expect((await lastInList())?.inside).toBe(false)
    // Focus on a known control, to see that the list's scroll never takes it.
    const first = bar.getByRole('link', { name: /Județe/ })
    await first.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }))
    await expect(first).toBeFocused()
    await page.evaluate(() => document.getElementById('infiintari')?.scrollIntoView({ block: 'start', behavior: 'instant' }))
    const last = bar.getByRole('link', { name: /Firme noi/ })
    await expect(last).toHaveAttribute('aria-current', 'location')
    await expect.poll(async () => (await lastInList())?.inside).toBe(true)
    expect((await lastInList())?.scrolled).toBeGreaterThan(0)
    // Only the list scrolled: focus stayed where it was, and the page has no sideways scroll.
    await expect(first).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })

  test('a county row opens its companies in the analysis', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    await page.locator('#judete').getByRole('link', { name: /^01\s*Bucure/ }).waitFor({ timeout: 30000 })
    await page.locator('#judete ol').getByRole('link', { name: /Cluj/ }).first().click()

    await expect(page).toHaveURL(/\/companies\/analytics/, { timeout: 30000 })
    expect(searchParam(page.url(), 'judet')).toBe('CJ')
    expect(searchParam(page.url(), 'an')).toBe('2025')
  })

  test('the map’s indicator is written to the URL, and read back from it', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    const toggle = page.getByRole('radiogroup', { name: 'Indicatorul de pe hartă' })
    await toggle.getByRole('radio', { name: 'Firme noi' }).click()
    await expect(page).toHaveURL(/indicator=infiintari/, { timeout: 30000 })

    await page.reload()
    await waitForPageReady(page)
    await expect(
      page.getByRole('radiogroup', { name: 'Indicatorul de pe hartă' }).getByRole('radio', { name: 'Firme noi' }),
    ).toHaveAttribute('aria-checked', 'true')
  })

  test('the years band’s measure is in the URL, and its chart reads a year from the keyboard', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    await page.getByRole('radiogroup', { name: 'Anii după' }).getByRole('radio', { name: 'Salariați' }).click()
    await expect(page).toHaveURL(/evolutie=salariati/, { timeout: 30000 })
    const chart = page.getByTestId('company-hub-economy-chart').getByRole('slider')
    await expect(chart).toHaveAttribute('aria-label', /^Salariați, /)
    await chart.focus()
    await chart.press('Home')
    await expect(chart).toHaveAttribute('aria-valuetext', /^2008, /)
  })

  test('a largest company opens its profile', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    await expect(page.getByTestId('company-hub-leaders').getByRole('link', { name: /OMV PETROM SA/ }).first()).toHaveAttribute(
      'href',
      '/companies/1590082',
    )
  })

  test('the companies-in-business figure opens the analysis with its status applied', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    await page.getByRole('link', { name: 'Firme în funcțiune' }).first().click()

    await expect(page).toHaveURL(/\/companies\/analytics/, { timeout: 30000 })
    expect(searchParam(page.url(), 'stare')).toBe('1048')
  })

  test('the search asks the index for companies only, and typing navigates nowhere', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)

    const requests: string[] = []
    page.on('request', (request) => {
      const body = request.postData()
      if (body?.includes('SearchEntities')) requests.push(body)
    })

    await page.getByRole('combobox').first().fill('dante')
    await expect(page.getByRole('option', { name: /DANTE INTERNATIONAL/ })).toBeVisible({ timeout: 30000 })

    // The scope is sent to the server, not applied to a mixed page of hits.
    expect(requests.some((body) => body.includes('"company"'))).toBe(true)
    // Typing is not a commit: the reader is still on the hub.
    await expect(page).toHaveURL(/\/companies$/)
  })

  test('picking a result opens that company profile', async ({ page }) => {
    await page.goto('/companies')
    await waitForPageReady(page)
    // Where the pick goes is this test's question; the profile's own reads are companies-profile.spec's. They are held
    // unanswered, so a runner that starts them before the test ends sends nothing to the API (CI run 47285357787).
    await page.route('**/api/v1/graphql', (route) =>
      /\bquery\s+SearchEntities\b/.test(route.request().postData() ?? '') ? route.fallback() : new Promise<void>(() => {}),
    )

    await page.getByRole('combobox').first().fill('dante')
    await page.getByRole('option', { name: /DANTE INTERNATIONAL/ }).click()

    await expect(page).toHaveURL(/\/companies\/14399840/, { timeout: 30000 })
  })

  test('the retired directory’s address leads to the analysis for good, its filters and language kept', async ({ page }) => {
    const response = await page.request.get('/companies/search?county=CJ&status=1048&lang=en', { maxRedirects: 0 })
    expect(response.status()).toBe(301)
    expect(response.headers().location).toMatch(/\/companies\/analytics\?lang=en&onrc_judet=CJ&onrc_stare=1048$/u)
  })

  test('a legacy /companies deep link goes where the directory’s address goes, the hub’s own choices left behind', async ({ page }) => {
    const filtered = await page.request.get('/companies?county=CLUJ&indicator=densitate', { maxRedirects: 0 })
    expect(filtered.status()).toBe(301)
    expect(filtered.headers().location).toMatch(/\/companies\/analytics\?onrc_judet=CJ$/u)

    const named = await page.request.get('/companies?q=dante&indicator=densitate', { maxRedirects: 0 })
    expect(named.status()).toBe(301)
    expect(named.headers().location).toMatch(/\/companies\?indicator=densitate$/u)
  })
})
