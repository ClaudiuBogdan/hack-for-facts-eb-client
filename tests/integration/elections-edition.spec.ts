/**
 * Integration tests for the election page (`/alegeri/<key>`), from the recorded answers (tests/fixtures/ssr-api; record
 * with SSR_API_MODE=record), whose candidates are name-free. The tests hold the page to its design
 * (docs/superpowers/specs/2026-12-22-elections-result-pages-design.md): the last round's result is in the server's HTML
 * and on the first screen, every older address still leads somewhere, and nobody is called elected.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'

const page$ = (key: string, search = '') => `/alegeri/${encodeURIComponent(key)}${search}`
// The recorded catalogue holds these elections; the others' pages are held by the unit tests.
const PRESIDENT = 'ro:presidential:2025'
const ANNULLED = 'ro:presidential:2024'
const PARLIAMENT = 'ro:parliamentary:2024'
const LOCAL = 'ro:local:2024'

test.describe('Election page', () => {
  test('the server renders who came first in the last round, never a winner', async ({ page }) => {
    const answer = await page.request.get(page$(PRESIDENT))
    expect(answer.status()).toBe(200)
    const html = await answer.text()
    expect(html).toContain('Alegeri prezidențiale 2025')
    expect(html).toMatch(/a primit cele mai multe voturi în turul 2\./u)
    expect(html).toMatch(/53,60[\s\u00a0]%/u)
    expect(html).not.toMatch(/a câștigat alegerile|a fost ales|președintele ales/iu)
    expect(html.match(/<link rel="canonical" href="[^"]*"/gu) ?? []).toHaveLength(1)
    expect((await page.request.get(page$('ro:presidential:1999'))).status()).toBe(404)
  })

  test('an annulled round is said annulled before anything else', async ({ page }) => {
    const html = await (await page.request.get(page$(ANNULLED))).text()
    expect(html).toMatch(/Turul 1 a fost anulat\. La numărătoarea de dinaintea anulării/u)
    expect(html).not.toMatch(/a primit cele mai multe voturi/u)
  })

  test('a parliament shows its chambers, and the address holds the one chosen and its county', async ({ page }) => {
    await page.goto(page$(PARLIAMENT))
    await waitForPageReady(page)
    await expect(page.getByText(/PSD a primit cele mai multe voturi la Cameră \(21,96[\s\u00a0]%\) și la Senat \(22,30[\s\u00a0]%\)\./u)).toBeVisible()
    await page.getByRole('radiogroup', { name: 'Camera sau Senatul' }).getByRole('radio', { name: 'Senatul' }).click()
    await expect(page).toHaveURL(/total=senate/u)
    await expect(page.getByRole('img', { name: /^Senatul: PSD 36/u })).toBeVisible()

    const counties = page.getByRole('region', { name: 'Pe județe' })
    await counties.scrollIntoViewIfNeeded()
    await counties.getByText('Toate județele, în tabel').click()
    await counties.getByRole('row').getByRole('button', { name: 'Cluj', exact: true }).click()
    await expect(page).toHaveURL(/zona=CJ/u)
    await expect(counties.getByRole('link', { name: 'Rezultatul complet din județ' })).toHaveAttribute('href', /senate/u)
    await page.goBack()
    await expect(page).not.toHaveURL(/zona=/u)
  })

  test('a local election leads with the mayoralties, and its list of contests opens by its own addresses', async ({ page }) => {
    const html = await (await page.request.get(page$(LOCAL))).text()
    expect(html).toContain('Primăriile, după lista câștigătoare')
    // The locality table is counted on the server and never sent.
    expect(html.length).toBeLessThan(400_000)

    await page.goto(page$(LOCAL, '?functie=county_council'))
    await waitForPageReady(page)
    await expect(page.getByRole('list', { name: 'Scrutinele zilei de vot' }).getByRole('listitem')).toHaveCount(20)
    await page.goto(page$(LOCAL, '#scrutine'))
    await waitForPageReady(page)
    await expect(page.getByRole('navigation', { name: 'Zilele de vot' })).toBeVisible()
    await page.goto(page$(LOCAL, '?data=2024-06-23'))
    await waitForPageReady(page)
    await expect(page.getByRole('navigation', { name: 'Zilele de vot' })).toBeHidden()
  })

  test('the strip of years leads to another election, which carries nothing over', async ({ page }) => {
    await page.goto(page$(PARLIAMENT, '?total=senate&zona=CJ'))
    await waitForPageReady(page)
    await page.getByRole('navigation', { name: 'Celelalte ediții' }).getByRole('link', { name: /^2020/u }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alegeri parlamentare 2020')
    await expect(page).not.toHaveURL(/total=|zona=/u)
  })

  for (const [name, key] of [['a president', PRESIDENT], ['a parliament', PARLIAMENT], ['a local election', LOCAL]] as const) {
    test(`on a phone the picture of ${name} is on the first screens and nothing runs off the side`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 })
      await page.goto(page$(key))
      await waitForPageReady(page)
      // The picture's own title: the first heading under the page's.
      const picture = page.locator('header', { has: page.getByRole('heading', { level: 1 }) }).getByRole('heading', { level: 2 }).first()
      expect((await picture.boundingBox())?.y ?? Infinity).toBeLessThan(900)
      // The page clips what runs off, so its scroll width never shows it: every piece of text must end inside the screen.
      const cut = await page.evaluate(() => {
        const root = document.getElementById('rezultate-nationale')?.parentElement
        const texts = [...(root?.querySelectorAll('h1, h2, h3, p, li, dt, dd, summary, a, button') ?? [])].filter((element) => !element.closest('nav'))
        return texts.filter((element) => element.getClientRects().length > 0 && element.getBoundingClientRect().right > window.innerWidth + 1).map((element) => element.textContent?.slice(0, 40))
      })
      expect(cut).toEqual([])
    })
  }
})
