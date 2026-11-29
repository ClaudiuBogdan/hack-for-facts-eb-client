/**
 * A cookie that is not valid percent-encoding reads as no preference: the page renders, and the first in-app
 * navigation too, with no page error (ERR-003). Before the fix, `ui-theme` turned every load into the error page and
 * `page-notices-dismissed` the first navigation.
 */
import { test, expect } from '../utils/api-guard'
import { waitForHydration } from '../utils/test-helpers'

test('malformed cookies leave the page working', async ({ page, context, baseURL }) => {
  await context.addCookies(['ui-theme', 'user-locale', 'page-notices-dismissed'].map((name) => ({ name, value: '%E0', url: baseURL! })))
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/cookies')
  await waitForHydration(page)
  // The page's own heading, not the error page's (a bad cookie reads as no locale, so Romanian).
  await expect(page.getByRole('heading', { level: 1, name: 'Ce ține minte browserul tău' })).toBeVisible()

  await page.locator('footer a[href="/privacy"]').first().click()
  await expect(page).toHaveURL(/\/privacy$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Politica de confidențialitate' })).toBeVisible()
  expect(pageErrors).toEqual([])
})
