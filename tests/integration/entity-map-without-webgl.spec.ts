/**
 * The entity page's map in a browser without WebGL 2 (locked-down computers, remote desktops). MapLibre cannot draw
 * there, and its half-built map threw when the reader left: the next page showed „Pagina s-a rupt".
 */

import { test, expect } from '../utils/ssr-api/test'
import { mockMapReads } from '../utils/map-mocks'
import { waitForHydration } from '../utils/test-helpers'

test.use({ launchOptions: { args: ['--disable-3d-apis'] } })

test('draws the map on a canvas, with the details of a place, and the next page opens', async ({ page, mockApi }) => {
  test.skip(mockApi.mode === 'live', 'The figures come from recorded answers.')
  await mockMapReads(page)
  await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata')
  await mockApi.mockGraphQL('GetEntityBudget', 'entity-budget')
  await mockApi.mockGraphQL('GetEntityLineItems', ['entity-line-items-expense', 'entity-line-items-income'])
  await mockApi.mockGraphQL('GetEntityRelationships', 'challenge-entity-relationships')
  await mockApi.mockGraphQL('EntitySubordinateRanking', 'entity-subordinate-ranking')
  await mockApi.mockGraphQL('GetEntityReports', 'entity-reports')
  await mockApi.mockGraphQL('GetEntityLatestExecutionMonth', 'shared/entity-latest-execution-month')
  await mockApi.mockGraphQL('GetReports', 'get-reports')
  await mockApi.mockGraphQL('GetExecutionLineItemsAnalytics', 'execution-analytics-fn51')
  await mockApi.mockGraphQL('MapPopulation', 'map-population-uat-2025')

  await page.goto('/entities/4305857?year=2025')
  await waitForHydration(page)
  const map = page.getByTestId('leaflet-map')
  await expect(async () => {
    await page.mouse.wheel(0, 600)
    await expect(map).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 20000 })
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
