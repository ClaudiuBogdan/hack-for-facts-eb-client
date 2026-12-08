/**
 * The public map page (`/maps/public/<id>`) on the new viewer (public map viewer phase 1, Task 9; spec
 * docs/superpowers/specs/2026-12-06-public-map-viewer-design.md §12).
 *
 * Every read is answered here, none by the live API (TEST-001):
 * - The server render's read of the map, `GET /api/v1/advanced-map-analytics/public/<id>`, comes from
 *   tests/fixtures/ssr-api/AdvancedMapPublic-73dyMJXG1FLg.json.gz, the TEST map's public read recorded on 6 Dec 2026
 *   (the same answer as src/features/map-viewer/model/__fixtures__/public-read-test-map.json). Any other id is the API's 404.
 * - The browser never reads the map again: the server's answer is in the page (no refetch on hydration). A browser read of
 *   it would reach the API guard and fail the test.
 * - `AdvancedMapPublic-T9tableRows1.json.gz` is the same read with its population series switched off (made for this
 *   spec, not recorded): every value is then in the bundle, so the Table view's rows are in the server HTML (§12).
 * - The browser's one read, the population of the map's population series (`MapPopulation`), is answered below, empty.
 *   The map's values come from the read's bundle; the shapes are the app's own file. The map may not draw in a headless
 *   browser (no WebGL): the spec asserts the frame and the controls, not the canvas.
 */
import type { Browser, Page, Route } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

const PUBLIC_ID = '73dyMJXG1FLg'
const PATH = `/maps/public/${PUBLIC_ID}`
const TITLE = 'TEST public map viewer 2026-12-06'
const DESCRIPTION = 'Hartă de test pentru noul vizualizator public (sesiunea client-maps-editor). Se șterge la final.'

async function answerBrowserReads(page: Page): Promise<{ readonly operations: string[] }> {
  const operations: string[] = []
  await page.route('**/graphql', async (route: Route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    const body = (request.postDataJSON() ?? {}) as { operationName?: string; query?: string }
    const operation = body.operationName ?? /\b(?:query|mutation)\s+(\w+)/u.exec(body.query ?? '')?.[1] ?? 'anonymous'
    operations.push(operation)
    if (operation === 'MapPopulation') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { mapAnnualPopulation: [] } }) })
    return route.fallback()
  })
  return { operations }
}

/** The page as the server sent it: a context with no JavaScript, at the given width. */
async function serverRendered(browser: Browser, width: number) {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: width < 768 ? 780 : 900 } })
  const page = await context.newPage()
  const response = await page.goto(PATH)
  return { context, page, status: response?.status() }
}

test.describe('Public map viewer page', () => {
  test('the server HTML names the map in its head: title, plain description, one canonical without search', async ({ page }) => {
    const html = await (await page.request.get(`${PATH}?view=table&selectedSiruta=155243`)).text()
    expect(html).toContain(`<title>${TITLE} — Transparenta.eu</title>`)
    expect(html).toMatch(new RegExp(`<meta name="description" content="${DESCRIPTION.replace(/[.()]/gu, '\\$&')}"`, 'u'))
    const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/gu)].map((match) => new URL(match[1]!).pathname + new URL(match[1]!).search)
    expect(canonicals).toEqual([PATH])
  })

  for (const width of [1280, 360]) {
    test(`at ${width} px the server HTML holds the title, the control row and the map frame`, async ({ browser }) => {
      const { context, page, status } = await serverRendered(browser, width)
      try {
        expect(status).toBe(200)
        await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
        await expect(page.locator('[data-viewer-frame]')).toBeVisible()
        // Edge to edge of the content (right of the sidebar's rail from `md`; a scrollbar's width spared), and tall.
        const frame = await page.locator('[data-viewer-frame]').boundingBox()
        expect((frame?.x ?? 0) + (frame?.width ?? 0)).toBeGreaterThanOrEqual(width - 16)
        expect(frame?.height ?? 0).toBeGreaterThanOrEqual(360)
        if (width >= 768) {
          // The desktop row: Map | Table | Analysis and the settings button, floating top right.
          const views = page.getByLabel('Vizualizare', { exact: true })
          await expect(views).toBeVisible()
          for (const name of ['Hartă', 'Tabel', 'Analiză']) await expect(views.getByRole('radio', { name })).toBeVisible()
          await expect(page.getByRole('button', { name: 'Setări hartă' })).toBeVisible()
        } else {
          // The phone's title strip with its options button.
          await expect(page.getByRole('button', { name: 'Opțiuni' })).toBeVisible()
        }
      } finally {
        await context.close()
      }
    })
  }

  for (const width of [1280, 360]) {
    test(`at ${width} px the frame has the same box in the server HTML and after hydration`, async ({ browser, page }) => {
      const height = width < 768 ? 780 : 900
      const { context, page: serverPage } = await serverRendered(browser, width)
      const before = await serverPage.locator('[data-viewer-frame]').boundingBox()
      await context.close()

      await answerBrowserReads(page)
      await page.setViewportSize({ width, height })
      await page.goto(PATH)
      await waitForHydration(page)
      // The values and the legend have settled: the frame is sized by CSS alone, so nothing may have moved it.
      await expect(page.locator('[data-viewer-frame] [data-slot="legend"]')).toBeVisible()
      await page.waitForTimeout(1500)
      const after = await page.locator('[data-viewer-frame]').boundingBox()
      const rounded = (box: { x: number; y: number; width: number; height: number } | null) =>
        box && Object.fromEntries(Object.entries(box).map(([key, value]) => [key, Math.round(value)]))
      expect(before).not.toBeNull()
      expect(rounded(after)).toEqual(rounded(before))
    })
  }

  test('hydrates without reading the map again, and keeps the view in the address', async ({ page }) => {
    const { operations } = await answerBrowserReads(page)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    const response = await page.goto(PATH)
    expect(response?.status()).toBe(200)
    await waitForHydration(page)
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()

    const views = page.getByLabel('Vizualizare', { exact: true })
    await views.getByRole('radio', { name: 'Tabel' }).click()
    await expect(page).toHaveURL(/[?&]view=table(?:&|$)/u)
    await expect(page.locator('[data-map-viewer-table]')).toBeVisible()
    await views.getByRole('radio', { name: 'Analiză' }).click()
    await expect(page).toHaveURL(/[?&]view=analysis(?:&|$)/u)
    await views.getByRole('radio', { name: 'Hartă' }).click()
    await expect(page).not.toHaveURL(/[?&]view=/u)
    // Only the population read; the map's own read was the server's.
    expect(operations.filter((operation) => operation !== 'MapPopulation')).toEqual([])
    expect(errors).toEqual([])
  })

  test('the Table view opened by the address has its rows in the server HTML when the bundle serves every value', async ({ page }) => {
    const html = await (await page.request.get('/maps/public/T9tableRows1?view=table')).text()
    expect(html).toContain('data-map-viewer-table')
    // A group and a member UAT, named from the shapes file the server read (not „UAT 155243").
    expect(html).toContain('Timișoara și vecinii')
    expect(html).toContain('Municipiu Timișoara')
    // The TEST map draws a population series, which only the browser reads: its rows wait for the browser.
    const waiting = await (await page.request.get(`${PATH}?view=table`)).text()
    expect(waiting).toContain('data-map-viewer-table')
    expect(waiting).not.toContain('Municipiu Timișoara')
  })

  test('an unknown map is a 404 with the site’s not-found scene', async ({ page }) => {
    const response = await page.goto('/maps/public/noSuchMap000')
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1, name: 'Harta asta nu e (sau nu mai e) publică' })).toBeVisible()
    await expect(page.getByText('Poate autorul a făcut-o privată sau a șters-o, ori linkul are o greșeală.')).toBeVisible()
    await expect(page.locator('[data-character="search"]')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Mergi la prima pagină' })).toHaveAttribute('href', '/')
  })

  test('an unknown map reached in the app sits as the direct load does: no page notice, no empty band above the footer', async ({ page }) => {
    // Where the scene's bottom rule ends and the footer starts, and whether the page notice shows.
    const layout = async () => {
      await expect(page.getByRole('heading', { level: 1, name: 'Harta asta nu e (sau nu mai e) publică' })).toBeVisible()
      const scene = await page.locator('[data-error-scene]').boundingBox()
      const footer = await page.locator('footer').first().boundingBox()
      return { gap: Math.round((footer?.y ?? 0) - ((scene?.y ?? 0) + (scene?.height ?? 0))), notice: await page.getByText('Lucrăm încă la această pagină').isVisible() }
    }
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/maps/public/noSuchMap000')
    const direct = await layout()

    // The browser's read of the other map answers the API's 404 (the server read only the TEST map's).
    await page.route(/\/api\/v1\/advanced-map-analytics\/public\/noSuchMap111(?:\?|$)/u, (route) =>
      route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'NotFoundError', message: 'Public map not found' }) }),
    )
    await answerBrowserReads(page)
    await page.goto(PATH)
    await waitForHydration(page)
    await page.evaluate(() => (window as unknown as { __TSR_ROUTER__: { navigate: (options: unknown) => Promise<void> } }).__TSR_ROUTER__.navigate({ to: '/maps/public/$mapId', params: { mapId: 'noSuchMap111' } }))
    const inApp = await layout()

    expect(direct.notice).toBe(false)
    expect(inApp).toEqual(direct)
  })

  test('a bad view in the address falls back to the map, never a server error', async ({ page }) => {
    await answerBrowserReads(page)
    const response = await page.goto(`${PATH}?view=%7B%7D&selectedSiruta=abc&outlines=maybe`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
    await expect(page.getByLabel('Vizualizare', { exact: true }).getByRole('radio', { name: 'Hartă' })).toHaveAttribute('aria-checked', 'true')
  })
})
