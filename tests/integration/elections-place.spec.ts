/**
 * Integration tests for the elections place page (`/alegeri/loc/<SIRUTA>`). The page renders on the server from the
 * recorded answers (tests/fixtures/ssr-api; record with SSR_API_MODE=record): the place's identity and its turnout,
 * name-free. The candidates' rows are the browser's read. The tests hold the page to its rules: each place is its
 * own page, no person's name in the server's HTML, an unknown place is a 404, and the search's CUI lands on it.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'

/** The surnames on the 2025, 2024 and 2019 ballots, and Cluj-Napoca's mayors: none may reach the server's HTML. */
const NAMES = /nicu[sș]or|simion|ponta|lasconi|antonescu|georgescu|iohannis|dăncilă|boc\b|s[aă]rma[sș]/iu

test.describe('Elections place page', () => {
  test('each place is its own page, rendered by the server with no candidate’s name', async ({ page }) => {
    const cluj = await page.request.get('/alegeri/loc/54975')
    expect(cluj.status()).toBe(200)
    const clujHtml = await cluj.text()
    expect(clujHtml).toContain('Municipiul Cluj-Napoca')
    expect(clujHtml).toContain('Au votat la alegerile locale')
    expect(clujHtml).not.toMatch(NAMES)
    // No vote row in any form: the recorder's own mark for an independent's name, or a competitor, would show one.
    expect(clujHtml).not.toContain('~independent')
    expect(clujHtml).not.toContain('competitor')
    expect(clujHtml.match(/<link rel="canonical" href="[^"]*"/gu) ?? []).toEqual([expect.stringMatching(/\/alegeri\/loc\/54975"$/u)])

    const sanger = await (await page.request.get('/alegeri/loc/119386')).text()
    expect(sanger).toContain('Sânger')
    expect(sanger).not.toMatch(NAMES)
    expect(sanger).not.toContain('Municipiul Cluj-Napoca')
    // Indexed, titled with its county (many communes share a name), its breadcrumb in JSON-LD.
    expect(sanger).toMatch(/<title>Sânger \(Mureș\) — Alegeri — Transparenta\.eu<\/title>/u)
    expect(sanger).toContain('content="index,follow"')
    expect(sanger).toContain('"BreadcrumbList"')
  })

  test('an address that is no place answers 404', async ({ page }) => {
    expect((await page.request.get('/alegeri/loc/9999999')).status()).toBe(404)
    expect((await page.request.get('/alegeri/loc/abc')).status()).toBe(404)
  })

  test('the candidates’ rows are read in the browser, each race linked to its page', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'POST' || !request.url().includes('graphql')) return
      const name = /\bquery\s+(\w+)/u.exec((request.postDataJSON() as { query?: string } | null)?.query ?? '')?.[1]
      if (name) asked.push(name)
    })
    await page.goto('/alegeri/loc/54975')
    await waitForPageReady(page)
    await expect.poll(() => asked).toContain('ElectionsPlacePageBallots')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Municipiul Cluj-Napoca')
    await expect(page.getByRole('navigation', { name: 'Secțiunile paginii' }).getByRole('link')).toHaveText(['Primăria', 'Consiliile', 'Parlament', 'Președinte', 'Europarlamentare', 'Referendumuri', 'Prezența'])
    const mayors = page.getByTestId('loc-primaria')
    await expect(mayors.getByRole('region', { name: 'Primar, 2024' }).getByRole('listitem').first()).toBeVisible()
    await expect(mayors.getByRole('link', { name: 'Toate voturile, pe pagina cursei' }).first()).toHaveAttribute('href', /^\/alegeri\/contest\/ro%3Alocal%3A2024/u)
    await expect(mayors.getByRole('region', { name: 'Primar, 2024' })).toContainText('Candidat Exemplu')
    const question = page.getByRole('region', { name: 'Referendum național · 26 mai 2019 · întrebarea 2' })
    await expect(question).toContainText('Întrebarea exemplu?')
    await expect(question).toContainText('0 voturi')
    expect(asked.filter(name => name === 'ElectionsPlacePageBallotsReferendums')).toHaveLength(1)
    await expect(page.getByTestId('loc-prezenta').getByRole('row')).not.toHaveCount(0)
  })

  test('on a phone a share’s bar takes the width of the page, under a name that is not cut; on a desktop it stands between the name and the share', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/alegeri/loc/54975')
    await waitForPageReady(page)
    const row = page.getByTestId('loc-primaria').getByRole('region', { name: 'Primar, 2024' }).getByRole('listitem').first()
    await expect(row).toBeVisible()
    const boxes = async () => {
      const [name, track, share] = await Promise.all([0, 1, 2].map((index) => row.locator(':scope > span').nth(index).boundingBox()))
      if (!name || !track || !share) throw new Error('A share row draws a name, a bar and a share')
      return { name, track, share }
    }
    const phone = await boxes()
    expect(phone.track.width).toBeGreaterThan(280)
    expect(phone.track.y).toBeGreaterThanOrEqual(phone.name.y + phone.name.height)
    expect(phone.share.x).toBeGreaterThan(phone.name.x)
    expect(await row.locator('[title]').first().evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(false)

    await page.setViewportSize({ width: 1440, height: 900 })
    const desktop = await boxes()
    expect(desktop.track.x).toBeGreaterThanOrEqual(desktop.name.x + desktop.name.width)
    expect(desktop.share.x).toBeGreaterThanOrEqual(desktop.track.x + desktop.track.width)
  })

  test('the places search’s CUI lands on the place page', async ({ page }) => {
    await page.goto('/alegeri/loc?cui=4305857')
    await waitForPageReady(page)
    expect(new URL(page.url()).pathname).toBe('/alegeri/loc/54975')
  })
})
