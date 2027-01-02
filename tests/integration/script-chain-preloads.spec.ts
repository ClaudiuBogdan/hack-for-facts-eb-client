/**
 * The script chain's preloads (src/components/app/script-chain.ts): the server writes one inline script at the end
 * of the body that preloads the entry's chunks, the page's catalogue and its matched lazy routes. On a build,
 * check that the stylesheet arrives before the first preload starts (PERF-002), the page imports the preloaded
 * catalogue in its own language and the script removes itself.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

interface Loaded {
  readonly preloads: readonly string[]
  readonly catalogues: readonly string[]
  readonly stylesheetEnd: number | null
  readonly firstChainStart: number
  readonly inlineScriptLeft: boolean
}

/**
 * The addresses of the documents a test has loaded. The site loads a page once more by itself when a script does not
 * arrive (src/lib/chunk-recovery.ts): the same address twice must fail a test here, never pass or look like something
 * else. Another address is a visit the test makes, such as the switch to English.
 */
let documents: string[] = []
const expectNoSecondLoad = () => expect(documents, 'the page loaded a second time: a script did not arrive, see chunk-recovery.ts').toEqual([...new Set(documents)])

function rememberDocuments(page: Page) {
  documents = []
  page.on('response', (response) => {
    const request = response.request()
    const redirect = response.status() >= 300 && response.status() < 400
    if (!request.isNavigationRequest() || request.frame() !== page.mainFrame() || redirect) return
    const address = new URL(response.url())
    address.searchParams.delete('__reload')
    documents.push(address.href)
  })
}

async function loadAndRead(page: Page, path: string): Promise<Loaded> {
  // The browser keeps 250 resource entries by default, and the catalogue comes after the entry's ~185 chunks.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
  // Hold the entry until the inline script requests the catalogue. Otherwise its own static imports can start
  // before the CSS finishes, and Chromium reports both those requests and modulepreloads as "script".
  const catalogueRequest = page.waitForRequest(/\/assets\/(?:messages|catalog-core)-[^/]+\.js$/u)
  await page.route(
    /\/assets\/index-[^/]+\.js$/u,
    async (route) => {
      await catalogueRequest
      await route.continue()
    },
    { times: 1 },
  )
  const response = await page.goto(path, { waitUntil: 'commit' })
  // Read the inline list itself, at once: a second load would drop these bytes, or set them beside another document.
  // Vite can add more modulepreload links later when the page imports its route.
  const html =
    (await response?.text().catch((error: unknown) => {
      expectNoSecondLoad()
      throw error
    })) ?? ''
  await page.waitForLoadState('load')
  const list = /for\(const h of (\[.*?\])\)/u.exec(html)?.[1]
  const hrefs: string[] = JSON.parse(list ?? '[]')
  const head = html.split('</head>')[0] ?? ''
  expect(hrefs.some((href) => head.includes(`href="${href}"`))).toBe(false)
  await waitForHydration(page)
  expectNoSecondLoad()
  const loaded = await page.evaluate((hrefs) => {
    const pathOf = (href: string) => new URL(href, location.href).pathname
    const chain = new Set(hrefs.map(pathOf))
    const preloads = [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].map((link) => pathOf(link.href)).filter((path) => chain.has(path))
    // What the page itself loads; `fetch` is the full catalogue it stores for the next page once idle.
    const resources = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((entry) => entry.initiatorType !== 'fetch')
    const requests = resources.filter((entry) => /\/assets\/(messages|catalog-[\w-]+|admin|pnrr|proposal)-[\w-]{8}\.js$/.test(pathOf(entry.name)))
    const catalogues = requests.map((entry) => pathOf(entry.name))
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
  expect(loaded.firstChainStart).toBeLessThan(Infinity)
  // The landing page carries its styles in the HTML: there is no stylesheet for the preloads to wait for.
  if (/^\/(?:\?|$)/u.test(path)) expect(loaded.stylesheetEnd).toBeNull()
  else {
    expect(loaded.stylesheetEnd).not.toBeNull()
    expect(loaded.firstChainStart).toBeGreaterThanOrEqual(loaded.stylesheetEnd ?? Infinity)
  }
  return loaded
}

test.beforeEach(({ page }) => rememberDocuments(page))
test.afterEach(() => expectNoSecondLoad())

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

  for (const { section, path, selector, labels } of [
    { section: 'proposal', path: '/national-budget/2027/proiect', selector: 'article[data-budget] h1', labels: ['Bugetul României pe 2027', 'Romania’s budget for 2027'] },
    { section: 'landing', path: '/', selector: 'main h1', labels: ['Date publice', 'Public data'] },
    { section: 'legislation', path: '/legislation/acts/72159', selector: 'header dl dt', labels: ['Tip', 'Type'] },
    { section: 'companies', path: '/companies', selector: 'h1', labels: ['Firmele din', 'Companies in'] },
    { section: 'entities', path: '/entity-analytics', selector: 'h1', labels: ['Analiza entităților', 'Entity Analytics'] },
    { section: 'parliament', path: '/parlament/proiecte/23604', selector: 'main a[href*="/23604/documente"]', labels: ['Documente', 'Documents'] },
  ] as const) {
    test(`${section} imports exactly its two preloaded catalogues after CSS, in the language of the address`, async ({ page }) => {
      if (section === 'legislation') await page.route('**/api/v1/legal/documents/**', (route) => route.abort())
      const seen = new Set<string>()
      for (const [index, query] of ['', '?lang=en'].entries()) {
        await page.coverage.startJSCoverage()
        const loaded = await loadAndRead(page, path + query)
        const executed = (await page.coverage.stopJSCoverage())
          .filter((entry) => entry.functions.some((fn) => fn.ranges.some((range) => range.count > 0)))
          .map((entry) => entry.url)
        await expect(page.locator(selector).first()).toContainText(labels[index])
        expect(loaded.catalogues).toHaveLength(2)
        const sectionPath = section === 'proposal' ? '/proposal-' : `/catalog-${section}-`
        expect(loaded.catalogues).toEqual(expect.arrayContaining([expect.stringContaining('/catalog-core-'), expect.stringContaining(sectionPath)]))
        for (const file of loaded.catalogues) {
          expect(loaded.preloads.filter((href) => href === file)).toHaveLength(1)
          expect(executed).toContain(new URL(file, page.url()).href)
          expect(seen.has(file)).toBe(false)
          seen.add(file)
        }
      }
    })
  }

  test('switches the act to English with its own pair and no full catalogue', async ({ page }) => {
    await page.route('**/api/v1/legal/documents/**', (route) => route.abort())
    await loadAndRead(page, '/legislation/acts/72159')
    const requests: string[] = []
    page.on('request', (request) => {
      if (request.resourceType() !== 'fetch') requests.push(new URL(request.url()).pathname)
    })
    // On a direct load Chromium's pointer starts inside the rail. Cross its boundary after hydration.
    await page.locator('header dl dt').first().hover()
    await page.getByRole('img', { name: 'Limbă: română' }).hover()
    await page.getByRole('group', { name: 'Limbă' }).getByRole('button', { name: 'English' }).click()
    await page.waitForURL(/\/legislation\/acts\/72159\?lang=en$/)
    await waitForHydration(page)
    await expect(page.locator('header dl dt').first()).toHaveText('Type')
    expect(requests.some((path) => path.startsWith('/assets/messages-'))).toBe(false)
  })

  test('keeps the act readable after the section fails and one fresh load cannot recover it', async ({ page }) => {
    let attempts = 0
    await page.route(/\/assets\/catalog-legislation-[\w-]{8}\.js$/, (route) => {
      attempts++
      return route.abort()
    })
    await page.goto('/legislation/acts/72159', { waitUntil: 'commit' })
    await expect.poll(() => attempts).toBe(2)
    await page.waitForLoadState('networkidle')
    expect(attempts).toBe(2)
    await expect(page.locator('header dl dt').first()).toHaveText('Tip')
    expect(await page.evaluate(() => Object.keys(document.body).some((key) => key.startsWith('__reactProps$')))).toBe(false)
    // Here the second load is what the site should do, and it stops there.
    expect(documents.splice(0)).toHaveLength(2)
  })

  test('an in-app visit from an act loads messages and back restores the act', async ({ page }) => {
    await page.route('**/api/v1/legal/documents/**', (route) => route.abort())
    await loadAndRead(page, '/legislation/acts/72159')
    const documentStart = await page.evaluate(() => performance.timeOrigin)
    const full = page.waitForResponse(/\/assets\/messages-[\w-]+\.js$/)
    await page.locator('footer a[href="/cookie-policy"]').click()
    expect((await full).ok()).toBe(true)
    await expect(page).toHaveURL(/\/cookie-policy$/)
    await page.goBack()
    await expect(page.locator('header dl dt').first()).toHaveText('Tip')
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart)
  })
})

test('a page that loads only its section downloads the full catalogue once idle, and the next page has its texts', async ({ page }) => {
  const stored = page.waitForResponse((response) => /\/assets\/messages-[\w-]{8}\.js$/u.test(response.url()) && response.request().resourceType() === 'fetch')
  await page.goto('/companies')
  await waitForHydration(page)
  await (await stored).finished()
  const documentStart = await page.evaluate(() => performance.timeOrigin)
  await page.locator('footer a[href="/cookie-policy"]').evaluate((link: HTMLAnchorElement) => link.click())
  await expect(page.locator('h1').first()).toHaveText(/cookie/i)
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart)
})

test('a hover on a link to another section fetches its translations, then its code', async ({ page }) => {
  // The preload also reads the page's data. This test is about its code, and the mock API has none of it.
  await page.route('**/graphql', (route) => route.abort())
  // Save-Data: no full catalogue stored before the hover, which would serve it instead.
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } }))
  await page.goto('/companies')
  await waitForHydration(page)
  const heading = await page.locator('h1').first().textContent()
  const scripts: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'fetch') return
    const file = /\/assets\/([^/]+)-[\w-]{8}\.js$/u.exec(request.url())?.[1]
    if (file) scripts.push(file)
  })
  await page.locator('a[href="/parlament"]').first().hover()
  await expect.poll(() => scripts.filter((file) => file !== 'catalog-parliament').length).toBeGreaterThan(0)
  expect(scripts[0]).toBe('catalog-parliament')
  expect(scripts).not.toContain('messages')
  await expect(page.locator('h1').first()).toHaveText(heading ?? '')
})

test('a code-only warm-up fetches the loader before the click', async ({ page }) => {
  // The saved charts' list: a page the sidebar links, whose loader is a chunk of its own and reads nothing from the API.
  const loader = /\/assets\/route-loader-charts-[^/]+\.js$/u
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
    link.href = '/charts'
    document.body.append(link)
    link.dispatchEvent(new Event('touchstart', { bubbles: true }))
    link.remove()
  })
  await (await response).finished()
  expect(requests).toHaveLength(1)

  await page.locator('[data-sidebar="sidebar"] a[href="/charts"]').first().evaluate((link: HTMLAnchorElement) => link.click())
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/charts$/u)
  expect(requests).toHaveLength(1)
})
