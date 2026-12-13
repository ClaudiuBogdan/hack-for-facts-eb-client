import { expect, test } from '../utils/integration-base'
import { waitForHydration } from '../utils/test-helpers'

test('hovering a sidebar link keeps the PNRR wording on the open page', async ({ page }) => {
  // Start on a static page so the browser makes the release reads. No project data is needed for a filter chip.
  const release = { releaseId: 'test', releaseKind: 'operational_snapshot', state: 'abstained', sourceSnapshotAt: null, completedAt: null, limitation: 'Unavailable', lanes: [] }
  await page.route('**/graphql', (route) => route.fulfill({ json: { data: { pnrrCurrentRelease: release, pnrrCapabilities: [] } } }))
  await page.goto('/cookie-policy')
  await waitForHydration(page)
  const sidebar = page.locator('[data-sidebar="sidebar"]')
  await sidebar.locator('a[href="/pnrr"]').click()
  await page.locator('#pnrr-header-project-search').fill('drum')
  const clear = page.getByRole('button', { name: 'Șterge toate', exact: true })
  await expect(clear).toBeVisible()

  const charts = page.waitForResponse(/\/assets\/index\.lazy-[\w-]+\.js$/)
  await sidebar.locator('a[href="/charts"]').hover()
  await charts
  // Allow the router's intent delay and the root's beforeLoad to finish after the code warm-up.
  await page.waitForTimeout(300)
  await expect(clear).toBeVisible()
})
