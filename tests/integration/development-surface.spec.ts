/**
 * Local-only prototyping surface: `/development/*`, and `/test-error`, which
 * throws on purpose to try the error page.
 *
 * Route: /development, /development/$, /test-error
 * Focus: the surface must not exist in a production build.
 *
 * These run against the production build (`playwright.config.ts` builds and
 * serves it), which is the shape every deployed environment ships. Under
 * `yarn dev` the same URLs answer 200 — that is the point of the surface.
 *
 * See `docs/design/prototyping.md`.
 */

import { test, expect } from '../utils/integration-base'
import { waitForPageReady } from '../utils/test-helpers'
import { mockMapReads } from '../utils/map-mocks'

// The map's grouped-series read, answered from the dev API's recorded answers (TEST-001).
test.beforeEach(async ({ page }) => {
  await mockMapReads(page)
})

const PATHS = [
  '/development',
  '/development/_example/hello?v=dense',
  '/development/anything/else',
  '/test-error',
]

for (const path of PATHS) {
  test(`GET ${path} is not found in a production build`, async ({ request }) => {
    const response = await request.get(path)
    expect(response.status()).toBe(404)
  })
}

test('/test-error answers with the site’s not-found page, in the site’s frame, and never throws', async ({ page }) => {
  const response = await page.goto('/test-error')
  expect(response?.status()).toBe(404)
  // Drawn by the server, as a crawler gets it.
  const html = (await response?.text()) ?? ''
  expect(html).toContain('Fila asta lipsește din dosar')
  expect(html).toContain('<footer')
  await expect(page.getByRole('heading', { level: 1, name: 'Fila asta lipsește din dosar' })).toBeVisible()
  await expect(page.locator('[data-character="search"]')).toBeVisible()
  await expect(page.locator('footer').first()).toBeVisible()
  // The error page the route's component would have drawn.
  await expect(page.getByRole('heading', { name: 'Pagina s-a rupt' })).toHaveCount(0)
})

test('client-side navigation into /development loads no development code', async ({
  page,
}) => {
  const developmentRequests: string[] = []
  page.on('request', (request) => {
    if (/prototype|harness/i.test(request.url())) developmentRequests.push(request.url())
  })

  await page.goto('/')
  await waitForPageReady(page)

  // An in-app navigation through `beforeLoad`, not a document load: TanStack's
  // browser history subscribes to `popstate`.
  await page.evaluate(() => {
    window.history.pushState(null, '', '/development/_example/hello?v=dense')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })

  // The guard is what matters; the not-found copy is locale-dependent, so assert
  // on the absence of the surface rather than on its wording.
  await expect(page.locator('[data-dev-marker]')).toHaveCount(0)
  expect(developmentRequests).toEqual([])
})
