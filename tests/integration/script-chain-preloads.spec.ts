/**
 * The script chain's preloads (src/components/app/script-chain.ts): the server writes one inline script at the end
 * of the body that preloads the entry's chunks and the page's catalogue once the stylesheet is in. Checked on a
 * build: the catalogue preloaded is the one the page then imports, in the page's language; the stylesheet has
 * arrived before the preloads start (first paint must not wait for them, PERF-002); and the script is gone
 * from the document once it has run.
 */

import { test, expect } from '../utils/integration-base'
import { waitForHydration } from '../utils/test-helpers'

interface Loaded {
  readonly preloads: readonly string[]
  readonly catalogues: readonly string[]
  readonly stylesheetEnd: number | null
  readonly catalogueStart: number | null
  readonly inlineScriptLeft: boolean
}

async function loadAndRead(page: import('@playwright/test').Page, path: string): Promise<Loaded> {
  // The browser keeps 250 resource entries by default, and the catalogue comes after the entry's ~185 chunks.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
  const response = await page.goto(path)
  // The server HTML's own preloads (the entry, the route's chunks); the chain's are those the inline script adds.
  const html = (await response?.text()) ?? ''
  const serverPreloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((match) => match[1] ?? '')
  await waitForHydration(page)
  return page.evaluate((serverPreloads) => {
    const pathOf = (href: string) => new URL(href, location.href).pathname
    const preloads = [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].map((link) => pathOf(link.href))
    const chain = new Set(preloads.filter((href) => !serverPreloads.includes(href)))
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const catalogues = [...new Set(resources.map((entry) => pathOf(entry.name)).filter((path) => /\/assets\/messages-[^/]+\.js$/.test(path)))]
    const stylesheet = resources.find((entry) => /\/assets\/index-[^/]+\.css$/.test(pathOf(entry.name)))
    // The catalogue is a dynamic import the entry starts only once its chunks have run, so only the preload fetches
    // it this early: its start tells when the preloads began. (The entry's chunks can start sooner on their own.)
    const catalogue = resources.find((entry) => chain.has(pathOf(entry.name)) && /\/assets\/messages-[^/]+\.js$/.test(pathOf(entry.name)))
    return {
      preloads,
      catalogues,
      stylesheetEnd: stylesheet ? stylesheet.responseEnd : null,
      catalogueStart: catalogue ? catalogue.startTime : null,
      inlineScriptLeft: [...document.querySelectorAll('script:not([src])')].some((script) => script.textContent?.includes("l.rel='modulepreload'")),
    }
  }, serverPreloads)
}

test.describe('Script chain preloads', () => {
  test('preloads the entry chunks and the Romanian catalogue the page imports, after the stylesheet', async ({ page }) => {
    const loaded = await loadAndRead(page, '/cookie-policy')
    expect(loaded.preloads.length).toBeGreaterThan(50)
    expect(loaded.catalogues).toHaveLength(1)
    expect(loaded.preloads).toContain(loaded.catalogues[0])
    expect(loaded.stylesheetEnd).not.toBeNull()
    expect(loaded.catalogueStart).not.toBeNull()
    expect(loaded.catalogueStart ?? 0).toBeGreaterThanOrEqual(loaded.stylesheetEnd ?? Infinity)
    expect(loaded.inlineScriptLeft).toBe(false)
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
