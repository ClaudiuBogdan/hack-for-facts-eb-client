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

  test('the Analysis view opened by the address has the report’s four sections in the server HTML when the bundle serves every value', async ({ page }) => {
    const html = await (await page.request.get('/maps/public/T9tableRows1?view=analysis')).text()
    for (const section of ['distribution', 'unusual', 'groups', 'relations']) expect(html).toContain(`data-report-section="${section}"`)
    // Places named from the shapes file the server read.
    expect(html).toContain('Timișoara și vecinii')
  })

  for (const width of [1280, 360]) {
    test(`at ${width} px the server’s Analysis sections hydrate in place, with no error`, async ({ browser, page }) => {
      const height = width < 768 ? 780 : 900
      // Within the report: the scroll box's own top follows the measured height of the cards above it (`topClear`).
      const sectionTops = (target: Page) => target.locator('[data-report-section]').evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top - (node.closest('[data-analysis-report]')?.getBoundingClientRect().top ?? 0))))
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height } })
      const serverPage = await context.newPage()
      await serverPage.goto('/maps/public/T9tableRows1?view=analysis')
      const before = await sectionTops(serverPage)
      await context.close()

      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      // The server's section and any skeleton put in after it, noted before the page's code runs (review I-1).
      await page.addInitScript(() => {
        const probe = window as unknown as { serverSection?: Element | null; skeletons?: number }
        probe.skeletons = 0
        document.addEventListener('DOMContentLoaded', () => {
          probe.serverSection = document.querySelector('[data-report-section="distribution"]')
          new MutationObserver((records) => {
            for (const record of records) for (const node of record.addedNodes) if (node instanceof Element && node.matches('[role="status"]')) probe.skeletons = (probe.skeletons ?? 0) + 1
          }).observe(document.body, { childList: true, subtree: true })
        })
      })
      await page.setViewportSize({ width, height })
      await page.goto('/maps/public/T9tableRows1?view=analysis')
      await waitForHydration(page)
      for (const name of ['Distribuție', 'Valori neobișnuite', 'Grupuri', 'Relații']) await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
      // Measured (no longer clipped to the default width): the report has drawn for its own width.
      await expect(page.locator('[data-analysis-report] .overflow-x-clip')).toHaveCount(0)
      const after = await sectionTops(page)
      // The server's node is the one shown: hydrated in place, never swapped for the skeleton.
      const kept = await page.evaluate(() => {
        const probe = window as unknown as { serverSection?: Element | null; skeletons?: number }
        return { same: probe.serverSection !== null && probe.serverSection === document.querySelector('[data-report-section="distribution"]'), skeletons: probe.skeletons }
      })
      expect(kept).toEqual({ same: true, skeletons: 0 })
      expect(before).toHaveLength(4)
      // On a desktop the measured width is the default one: nothing moves. On a phone the first chart stays in place and the
      // sections below it move up once it is drawn for the phone's width (by 48–64 px at 360 px, measured 8 Dec).
      if (width >= 1280) expect(after).toEqual(before)
      else expect(after[0]).toBe(before[0])
      expect(errors).toEqual([])
    })
  }

  test('Analysis: the report’s four sections, a preset written as aK, and „Show on the map” selecting the place on the map', async ({ page }) => {
    await answerBrowserReads(page)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(`${PATH}?view=analysis`)
    await waitForHydration(page)
    await expect(page.getByRole('heading', { level: 2, name: 'Analiză: Cheltuieli' })).toBeVisible()
    for (const name of ['Distribuție', 'Valori neobișnuite', 'Grupuri', 'Relații']) await expect(page.getByRole('region', { name, exact: true })).toBeVisible()

    const unusual = page.getByRole('region', { name: 'Valori neobișnuite', exact: true })
    await unusual.getByRole('radio', { name: 'Larg', exact: true }).click()
    await expect(page).toHaveURL(/[?&]aK=1\.5(?:&|$)/u)
    await expect(unusual.getByRole('radio', { name: 'Larg', exact: true })).toHaveAttribute('aria-checked', 'true')

    const pin = unusual.getByRole('table', { name: 'Valorile neobișnuite, de la cea mai îndepărtată' }).getByRole('button', { name: /^Arată pe hartă: / }).first()
    const place = ((await pin.getAttribute('aria-label')) ?? '').replace(/^Arată pe hartă: /u, '')
    await pin.click()
    await expect(page).toHaveURL(/[?&]selectedSiruta=(?:%22)?\d+(?:%22)?(?:&|$)/u)
    await expect(page).not.toHaveURL(/[?&]view=/u)
    await expect(page).toHaveURL(/[?&]series=expenses(?:&|$)/u)
    await expect(page.getByLabel('Vizualizare', { exact: true }).getByRole('radio', { name: 'Hartă' })).toHaveAttribute('aria-checked', 'true')
    // The place's details beside the map, and still selected once the map and its legend are up.
    await expect(page.locator('[data-viewer-frame]').getByText(place, { exact: true }).first()).toBeVisible()
    await expect(page.locator('[data-viewer-frame] [data-slot="legend"]')).toBeVisible()
    await expect.poll(() => page.evaluate(() => new URLSearchParams(location.search).get('selectedSiruta'))).not.toBeNull()
    expect(errors).toEqual([])
  })

  test('Analysis: „Show on the map” on a group lands on the grouped series with the group selected and its details shown', async ({ page }) => {
    await answerBrowserReads(page)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(`${PATH}?view=analysis`)
    await waitForHydration(page)
    await expect(page.getByRole('heading', { level: 2, name: 'Analiză: Cheltuieli' })).toBeVisible()
    const groups = page.getByRole('region', { name: 'Grupuri', exact: true })
    await groups.getByRole('button', { name: 'Arată pe hartă: Timișoara și vecinii', exact: true }).first().click()
    // From the per-UAT series to the grouped one, in one address change.
    await expect(page).toHaveURL(/[?&]series=expenses-metro(?:&|$)/u)
    await expect(page).toHaveURL(/[?&]selectedGroup=g-tm(?:&|$)/u)
    await expect(page.getByLabel('Vizualizare', { exact: true }).getByRole('radio', { name: 'Hartă' })).toHaveAttribute('aria-checked', 'true')
    // The group's details card on the map: its name and its members.
    const details = page.locator('[data-viewer-frame]').getByText('Timișoara și vecinii', { exact: true }).first()
    await expect(details).toBeVisible()
    await expect(page.locator('[data-viewer-frame]').getByText('Municipiu Timișoara', { exact: true }).first()).toBeVisible()
    await expect(page.locator('[data-viewer-frame] [data-slot="legend"]')).toBeVisible()
    await expect.poll(() => page.evaluate(() => new URLSearchParams(location.search).get('selectedGroup'))).toBe('g-tm')
    await expect(details).toBeVisible()
    expect(errors).toEqual([])
  })

  test('at 1920 px the Analysis report is one centred column, while the title and the view switch stay where the Map view has them (owner, rounds 11 and 12)', async ({
    browser,
    page,
  }) => {
    type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number; readonly width: number }
    const boxes = (target: Page) =>
      target.evaluate(() => {
        const box = (selector: string): Box | null => {
          const rect = document.querySelector(selector)?.getBoundingClientRect()
          return rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width } : null
        }
        return {
          frame: box('[data-viewer-frame]'),
          report: box('[data-analysis-report]'),
          title: box('[data-viewer-frame] h1'),
          views: box('[data-slot="controls"] [role="radiogroup"]'),
        }
      })
    const placed = (box: Box | null) => box && [box.left, box.top, box.right, box.bottom]
    // The server's HTML at 1280 px draws the report for its default width (1024 px): no redraw once measured.
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } })
    const serverPage = await context.newPage()
    await serverPage.goto('/maps/public/T9tableRows1?view=analysis')
    expect((await boxes(serverPage)).report?.width).toBe(1024)
    await context.close()

    await answerBrowserReads(page)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.goto('/maps/public/T9tableRows1?view=analysis')
    await waitForHydration(page)
    await expect(page.getByRole('region', { name: 'Distribuție', exact: true })).toBeVisible()
    const { frame, report, title, views } = await boxes(page)
    if (!frame || !report || !title || !views) throw new Error(`missing a box: ${JSON.stringify({ frame, report, title, views })}`)
    expect(report.width).toBe(1024)
    expect(Math.abs(report.left - frame.left - (frame.right - report.right))).toBeLessThanOrEqual(3)

    // The Map view: the same title and view switch, in the same place (within 1 px).
    await page.getByLabel('Vizualizare', { exact: true }).getByRole('radio', { name: 'Hartă' }).click()
    await expect(page).not.toHaveURL(/[?&]view=/u)
    const within = (a: readonly number[] | null, b: readonly number[] | null) => a != null && b != null && a.every((value, index) => Math.abs(value - b[index]!) <= 1)
    await expect.poll(async () => within(placed((await boxes(page)).title), placed(title))).toBe(true)
    await expect.poll(async () => within(placed((await boxes(page)).views), placed(views))).toBe(true)
    expect(errors).toEqual([])
  })

  test('a bad view in the address falls back to the map, never a server error', async ({ page }) => {
    await answerBrowserReads(page)
    const response = await page.goto(`${PATH}?view=%7B%7D&selectedSiruta=abc&outlines=maybe`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
    await expect(page.getByLabel('Vizualizare', { exact: true }).getByRole('radio', { name: 'Hartă' })).toHaveAttribute('aria-checked', 'true')
  })
})
