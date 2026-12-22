/**
 * Integration tests for the contest page (`/alegeri/contest/<key>`), from the recorded answers
 * (tests/fixtures/ssr-api; record with SSR_API_MODE=record), whose candidates are name-free. The tests hold the page
 * to its design (docs/superpowers/specs/2026-12-22-elections-result-pages-design.md): the result is in the server's
 * HTML and on the first screen, another place's result is an address of its own, and no contest is called won.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'

const page$ = (key: string) => `/alegeri/contest/${encodeURIComponent(key)}`
const MAYOR = 'ro:local:2024:2024-06-09:mayor:uat:54975'
const CHAMBER = 'ro:parliamentary:2024:2024-12-01:chamber:county:CJ'
const PRESIDENT = 'ro:presidential:2025:2025-05-18:president:national'
const REFERENDUM = 'ro:referendum:2019:2019-05-26:referendum:q1:national'

test.describe('Contest page', () => {
  test('the server renders the result: who had the most votes, and by how much', async ({ page }) => {
    const chamber = await page.request.get(page$(CHAMBER))
    expect(chamber.status()).toBe(200)
    const html = await chamber.text()
    expect(html).toContain('Județul Cluj, 2024')
    expect(html).toMatch(/PNL a primit cele mai multe voturi: 19,78[\s\u00a0]%, cu 16\.351 \(4,9 pp\) peste USR\./u)
    expect(html).toContain('Mandate: 10')
    // The votes say who came first, never who won.
    expect(html).not.toMatch(/a câștigat alegerile|a fost ales/iu)
    expect(html.match(/<link rel="canonical" href="[^"]*"/gu) ?? []).toHaveLength(1)
    expect((await page.request.get(page$('ro:local:2024:2024-06-09:mayor:uat:9999999'))).status()).toBe(404)
  })

  test('a county’s contest shows its localities, its other years and the other chamber', async ({ page }) => {
    await page.goto(page$(CHAMBER))
    await waitForPageReady(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Județul Cluj, 2024')
    const all = page.getByRole('region', { name: 'Toate listele' })
    await expect(all.getByRole('listitem').first()).toContainText('PNL')
    await all.getByRole('button', { name: 'Arată toate rândurile (40)' }).click()
    await expect(all.getByRole('button', { name: 'Arată mai puțin' })).toBeVisible()

    const localities = page.getByRole('region', { name: 'Pe localități' })
    await localities.scrollIntoViewIfNeeded()
    await expect(localities.getByText('35 de localități')).toBeVisible()
    const others = page.getByRole('region', { name: 'Aici, la celelalte alegeri' })
    await others.scrollIntoViewIfNeeded()
    await expect(others.getByRole('link')).toHaveCount(2)
    await expect(others.getByRole('link').first()).toContainText('2020')
    await expect(page.getByRole('region', { name: 'În aceeași zi' }).getByRole('link', { name: 'Senat' })).toHaveAttribute('href', /senate/u)
  })

  test('a mayor’s race shows each other year on its deciding day', async ({ page }) => {
    await page.goto(page$(MAYOR))
    await waitForPageReady(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Municipiul Cluj-Napoca, 2024')
    const others = page.getByRole('region', { name: 'Aici, la celelalte alegeri' })
    await others.scrollIntoViewIfNeeded()
    // 2004 was decided on 20 June, in the runoff.
    await expect(others.getByRole('link', { name: /2004/u })).toHaveAttribute('href', /2004-06-20/u)
    await expect(others.getByRole('link')).toHaveCount(4)
  })

  test('a national contest opens in another place, and leads back', async ({ page }) => {
    await page.goto(page$(PRESIDENT))
    await waitForPageReady(page)
    const strip = page.getByRole('region', { name: 'Rezultatul în alt loc' })
    await strip.getByRole('combobox', { name: 'Județ' }).selectOption({ label: 'Cluj' })
    await expect(page).toHaveURL(/loc=county(?::|%3A)CJ/u)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Județul Cluj')
    await strip.getByRole('link', { name: 'Rezultatul întregului scrutin' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('România')
    await expect(page).not.toHaveURL(/loc=/u)
  })

  test('a referendum is headed by its question, its answers against each other and none of them first', async ({ page }) => {
    await page.goto(page$(REFERENDUM))
    await waitForPageReady(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sunteți de acord cu interzicerea amnistiei și grațierii pentru infracțiuni de corupție?')
    await expect(page.getByRole('heading', { name: 'Răspunsul' })).toBeVisible()
    await expect(page.getByText(/85,91[\s\u00a0]%/u)).toHaveCount(1)
    await expect(page.getByText(/a primit cele mai multe voturi/u)).toHaveCount(0)
  })

  for (const [name, key] of [['a mayor', MAYOR], ['a county', CHAMBER], ['a president', PRESIDENT]] as const) {
    test(`on a phone the result of ${name} is on the first screens and nothing runs off the side`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 })
      await page.goto(page$(key))
      await waitForPageReady(page)
      const picture = page.getByRole('heading', { name: /^(?:Din 100 de voturi valabile|Rezultatul)$/u })
      expect((await picture.boundingBox())?.y ?? Infinity).toBeLessThan(900)
      // The page clips what runs off, so its scroll width never shows it: every piece of text must end inside the screen.
      const cut = await page.evaluate(() => {
        const root = document.getElementById('rezultate')?.parentElement
        const texts = [...(root?.querySelectorAll('h1, h2, h3, p, li, dt, dd, summary, a, button') ?? [])]
        return texts.filter((element) => element.getClientRects().length > 0 && element.getBoundingClientRect().right > window.innerWidth + 1).map((element) => element.textContent?.slice(0, 40))
      })
      expect(cut).toEqual([])
    })
  }
})
