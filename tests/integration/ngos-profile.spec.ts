/**
 * Integration tests for the NGO profile, `/ngos/:cui`, in the company profile's design: the server renders the
 * organisation (its profile and statements), the browser then reads the public money linked to its CUI — PNRR
 * projects, SEAP as a supplier and as a buyer — and each block links to its full page filtered by the CUI.
 *
 * Every read, the server's and the browser's, comes from tests/fixtures/ssr-api (TEST-001), recorded from the dev API
 * on 2 December 2026 with SSR_API_MODE=record for Asociația GO-AHEAD (38075655): one MIPE project, direct purchases
 * and contract awards as a supplier, direct purchases as a buyer.
 */
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

const GO_AHEAD = '38075655'

test.describe('NGO profile', () => {
  test('renders the organisation on the server, then its public money with links filtered by its CUI', async ({ page, request }) => {
    // The server's document names the organisation and carries its served figures before any script runs: the chart's
    // reading of the newest statement, which only a statements read that succeeded can draw.
    const html = await (await request.get(`/ngos/${GO_AHEAD}`)).text()
    expect(html).toContain('ngo-profile-title')
    expect(html).toMatch(/aria-valuetext="2025: venituri 12,9.mil\. lei, cheltuieli 12,9.mil\. lei, excedent 32\.820 lei"/)

    await page.goto(`/ngos/${GO_AHEAD}`)
    await waitForHydration(page)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('GO', { timeout: 30000 })

    const money = page.locator('#bani-publici')
    await expect(money.getByRole('heading', { level: 2, name: 'Bani publici' })).toBeVisible({ timeout: 30000 })
    const pnrr = money.getByRole('link', { name: /Proiectele PNRR ale organizației/ })
    await expect(pnrr).toHaveAttribute('href', new RegExp(`^/pnrr\\?.*beneficiaryCui=%22${GO_AHEAD}%22`))
    await expect(pnrr).toHaveAttribute('href', /view=projects/)
    await expect(money.getByRole('link', { name: /furnizor al statului/ })).toHaveAttribute('href', `/procurement/suppliers/${GO_AHEAD}`)
    await expect(money.getByRole('link', { name: /Organizația ca cumpărător/ })).toHaveAttribute('href', `/procurement/institutions/${GO_AHEAD}`)
    // Its own purchases as a buyer, over the years the API groups them by.
    await expect(money.getByText('Achizițiile directe ale organizației în SEAP, 2020–2026.')).toBeVisible()

    // The pinned bar names the band once it has something to show.
    const bar = page.getByRole('navigation', { name: 'Secțiunile paginii' })
    await expect(bar.getByRole('link', { name: /Bani publici/ })).toHaveAttribute('href', '#bani-publici')
  })

  test('reads a year of the chart from the keyboard, in a tooltip', async ({ page }) => {
    await page.goto(`/ngos/${GO_AHEAD}`)
    await waitForHydration(page)
    const chart = page.locator('#bani').getByRole('slider')
    const tooltip = page.locator('#bani [data-chart-tooltip]')
    // Focus reads the newest year; Home moves the reading to the first.
    await chart.focus()
    await expect(chart).toHaveAttribute('aria-valuetext', /^2025: /, { timeout: 30000 })
    await expect(tooltip).toContainText('2025')
    await chart.press('Home')
    await expect(chart).toHaveAttribute('aria-valuetext', /^2020: /)
    await expect(tooltip).toContainText('2020')
    await expect(tooltip).not.toContainText('2025')
  })

  test('fits a phone: no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/ngos/${GO_AHEAD}`)
    await waitForHydration(page)
    await expect(page.locator('#bani-publici')).toBeVisible({ timeout: 30000 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
