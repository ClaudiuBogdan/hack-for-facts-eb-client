/**
 * The entity page's map in a browser without WebGL 2 (locked-down computers, remote desktops). MapLibre cannot draw
 * there, and its half-built map threw when the reader left: the next page showed „Pagina s-a rupt".
 */

import { test, expect } from '../utils/ssr-api/test'
import { mockMapReads } from '../utils/map-mocks'
import { waitForHydration } from '../utils/test-helpers'

// A laptop's window: the map's section is well below the first screen.
test.use({ viewport: { width: 1280, height: 860 }, launchOptions: { args: ['--disable-3d-apis'] } })

test('draws the map on a canvas, with the details of a place, and the next page opens', async ({ page, mockApi }) => {
  test.skip(mockApi.mode === 'live', 'The figures come from recorded answers.')
  await mockMapReads(page)
  // The answers recorded for `entity-details.spec.ts`.
  const recorded = (name: string) => `../entity-details-flow/${name}`
  await mockApi.mockGraphQL('GetEntityMetadata', recorded('entity-metadata'))
  await mockApi.mockGraphQL('GetEntityBudget', recorded('entity-budget'))
  await mockApi.mockGraphQL('GetEntityLineItems', [recorded('entity-line-items-expense'), recorded('entity-line-items-income')])
  await mockApi.mockGraphQL('GetEntityRelationships', recorded('challenge-entity-relationships'))
  await mockApi.mockGraphQL('EntitySubordinateRanking', recorded('entity-subordinate-ranking'))
  await mockApi.mockGraphQL('GetEntityReports', recorded('entity-reports'))
  await mockApi.mockGraphQL('GetEntityLatestExecutionMonth', 'shared/entity-latest-execution-month')
  await mockApi.mockGraphQL('GetReports', recorded('get-reports'))
  await mockApi.mockGraphQL('GetExecutionLineItemsAnalytics', recorded('execution-analytics-fn51'))
  await mockApi.mockGraphQL('MapPopulation', recorded('map-population-uat-2025'))

  const borders: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/geojson/')) borders.push(request.url())
  })
  await page.goto('/entities/4305857?year=2025')
  await waitForHydration(page)
  // The map starts when the reader comes near it: its place is there, below the first screen, and nothing is asked for.
  const place = page.locator('#challenge-entity-map-preview-switcher')
  await expect(place).toBeVisible({ timeout: 20000 })
  await page.waitForLoadState('networkidle')
  expect(borders).toEqual([])
  await place.scrollIntoViewIfNeeded()
  const map = page.getByTestId('leaflet-map')
  await expect(map).toBeVisible({ timeout: 20000 })
  await map.scrollIntoViewIfNeeded()

  // The map opens on the entity: the middle of the canvas is coloured, and is Cluj-Napoca.
  const middle = () =>
    map
      .locator('canvas')
      .first()
      .evaluate((canvas: HTMLCanvasElement) => [...(canvas.getContext('2d')?.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data ?? [])][3])
  await expect.poll(middle).toBeGreaterThan(0)
  await map.getByRole('img').hover()
  await expect(map.getByText(/Cluj-Napoca/i)).toBeVisible()

  await page.locator('footer a[href="/cookie-policy"]').evaluate((link: HTMLAnchorElement) => link.click())
  await expect(page.locator('h1').first()).toHaveText(/cookie/i)
})
