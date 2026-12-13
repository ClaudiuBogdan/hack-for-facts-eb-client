/**
 * The script chain's preloads (src/components/app/script-chain.ts): the server writes one inline script at the end
 * of the body that preloads the entry's chunks, the page's catalogue and its matched lazy routes. On a build,
 * check that the stylesheet arrives before the first preload starts (PERF-002), the page imports the preloaded
 * catalogue in its own language and the script removes itself.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

interface Loaded {
  readonly preloads: readonly string[]
  readonly catalogues: readonly string[]
  readonly stylesheetEnd: number | null
  readonly firstChainStart: number
  readonly inlineScriptLeft: boolean
}

async function loadAndRead(page: import('@playwright/test').Page, path: string): Promise<Loaded> {
  // The browser keeps 250 resource entries by default, and the catalogue comes after the entry's ~185 chunks.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
  // Hold the entry until the inline script requests the catalogue. Otherwise its own static imports can start
  // before the CSS finishes, and Chromium reports both those requests and modulepreloads as "script".
  const catalogueRequest = page.waitForRequest(/\/assets\/messages-[^/]+\.js$/u)
  await page.route(
    /\/assets\/index-[^/]+\.js$/u,
    async (route) => {
      await catalogueRequest
      await route.continue()
    },
    { times: 1 },
  )
  const response = await page.goto(path)
  // Read the inline list itself. Vite can add more modulepreload links later when the page imports its route.
  const html = (await response?.text()) ?? ''
  const list = /for\(const h of (\[.*?\])\)/u.exec(html)?.[1]
  const hrefs: string[] = JSON.parse(list ?? '[]')
  const head = html.split('</head>')[0] ?? ''
  expect(hrefs.some((href) => head.includes(`href="${href}"`))).toBe(false)
  await waitForHydration(page)
  const loaded = await page.evaluate((hrefs) => {
    const pathOf = (href: string) => new URL(href, location.href).pathname
    const chain = new Set(hrefs.map(pathOf))
    const preloads = [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].map((link) => pathOf(link.href)).filter((path) => chain.has(path))
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const catalogues = [...new Set(resources.map((entry) => pathOf(entry.name)).filter((path) => /\/assets\/messages-[^/]+\.js$/.test(path)))]
    const stylesheet = resources.find((entry) => /\/assets\/index-[^/]+\.css$/.test(pathOf(entry.name)))
    const starts = resources.filter((entry) => chain.has(pathOf(entry.name))).map((entry) => entry.startTime)
    return {
      preloads,
      catalogues,
      stylesheetEnd: stylesheet ? stylesheet.responseEnd : null,
      firstChainStart: Math.min(...starts),
      inlineScriptLeft: [...document.querySelectorAll('script:not([src])')].some((script) => script.textContent?.includes("l.rel='modulepreload'")),
    }
  }, hrefs)
  expect(loaded.stylesheetEnd).not.toBeNull()
  expect(loaded.firstChainStart).toBeLessThan(Infinity)
  expect(loaded.firstChainStart).toBeGreaterThanOrEqual(loaded.stylesheetEnd ?? Infinity)
  return loaded
}

test.describe('Script chain preloads', () => {
  test('preloads the entry chunks and the Romanian catalogue the page imports, after the stylesheet', async ({ page }) => {
    const loaded = await loadAndRead(page, '/cookie-policy')
    expect(loaded.preloads.length).toBeGreaterThan(50)
    expect(loaded.catalogues).toHaveLength(1)
    expect(loaded.preloads).toContain(loaded.catalogues[0])
    expect(loaded.preloads).toContainEqual(expect.stringMatching(/\/cookie-policy\.lazy-/u))
    expect(loaded.inlineScriptLeft).toBe(false)
  })

  test('preloads the bill layout and index after CSS, without the cookie policy route', async ({ page }) => {
    const bill = await loadAndRead(page, '/parlament/proiecte/23604')
    expect(bill.preloads).toContainEqual(expect.stringMatching(/\/route\.lazy-/u))
    expect(bill.preloads).toContainEqual(expect.stringMatching(/\/index\.lazy-/u))
    expect(bill.preloads).not.toContainEqual(expect.stringMatching(/\/cookie-policy\.lazy-/u))
  })

  test("follows the address's language: the English catalogue on lang=en", async ({ page }) => {
    const romanian = await loadAndRead(page, '/cookie-policy')
    const english = await loadAndRead(page, '/cookie-policy?lang=en')
    expect(english.catalogues).toHaveLength(1)
    expect(english.catalogues[0]).not.toBe(romanian.catalogues[0])
    expect(english.preloads).toContain(english.catalogues[0])
    expect(english.preloads).not.toContain(romanian.catalogues[0])
  })
})

test('a code-only warm-up fetches the loader before the click', async ({ page }) => {
  const loader = /\/assets\/route-loader-privacy-[^/]+\.js$/u
  const requests: string[] = []
  page.on('request', (request) => {
    if (loader.test(request.url())) requests.push(request.url())
  })
  await page.goto('/cookie-policy')
  await waitForHydration(page)
  expect(requests).toHaveLength(0)

  // A plain anchor reaches the shell's warm-up without TanStack Link's own preload.
  const response = page.waitForResponse(loader)
  await page.evaluate(() => {
    const link = document.createElement('a')
    link.href = '/privacy'
    document.body.append(link)
    link.dispatchEvent(new Event('touchstart', { bubbles: true }))
    link.remove()
  })
  await (await response).finished()
  expect(requests).toHaveLength(1)

  await page.locator('footer a[href="/privacy"]').evaluate((link: HTMLAnchorElement) => link.click())
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/privacy$/u)
  expect(requests).toHaveLength(1)
})
