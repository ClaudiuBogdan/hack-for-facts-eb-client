/**
 * Integration tests for one procedure's page (`/procurement/procedures/$id`) while it is hidden (PROC-001, owner
 * 29 November 2026, via root: "Hide pages"): the page reads legacy procurement only, which the API retired, so every
 * address answers 404 on the server, reading nothing, the first release's address included, and a contract's page
 * likewise. The page as it renders once shown again is tested on fixed records
 * (`src/features/procurement/components/procedure/procurement-procedure-page.test.tsx`, `procedure-model.test.ts`),
 * and the switch in `src/routes/procurement/-legacy-pages-hidden.test.ts`.
 */

import { test, expect } from '../utils/integration-base'

test.describe('Procurement procedure and contract pages, hidden', () => {
  for (const address of ['/procurement/procedures/337399', '/procurement/procedures/35106757', '/procurement/procedures/999999999999', '/procurement/contracts/1']) {
    test(`${address} answers 404 on the server`, async ({ page }) => {
      const response = await page.goto(address)
      expect(response?.status()).toBe(404)
    })
  }

  test('the first release’s addresses answer 404 too, redirecting nowhere', async ({ page }) => {
    for (const address of ['/achizitii/proceduri/337399', '/achizitii/contracte/1']) {
      const response = await page.goto(address)
      expect(response?.status()).toBe(404)
      expect(new URL(page.url()).pathname).toBe(address)
    }
  })
})
