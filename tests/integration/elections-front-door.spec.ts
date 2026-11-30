/**
 * Integration tests for the elections front door (`/alegeri`). The page renders on the server from the recorded
 * answers (tests/fixtures/ssr-api; record with SSR_API_MODE=record): every event, the local mandates and the six
 * national party results. The tests hold the page to its shape (the hub head, the bar, the bands, the address it
 * answers) and to its rules: no person's name in the server's HTML, an old list link lands on the bare page, and
 * the bands read near view read only once the reader reaches them.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'
import type { Page } from '@playwright/test'

const ROUTE = '/alegeri'

/** The canonical links of the server's document (see elections-analytics.spec.ts: CI sets no VITE_SITE_URL). */
const serverCanonicals = async (page: Page) => (await (await page.request.get(ROUTE)).text()).match(/<link rel="canonical" href="[^"]*"/gu) ?? []

/** The 2025 candidates' and 2024's surnames: none may reach the server's HTML (the recorder redacts independents too). */
const NAMES = /nicu[sș]or|simion|ponta|lasconi|antonescu|georgescu|kelemen|diaconescu/iu

/** The GraphQL operations the page has asked for so far, by the name in each query (the client sends no operationName). */
function operationsOf(page: Page): string[] {
  const seen: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().includes('graphql')) return
    const body = request.postDataJSON() as { query?: string } | null
    const name = /\bquery\s+(\w+)/u.exec(body?.query ?? '')?.[1]
    if (name) seen.push(name)
  })
  return seen
}

test.describe('Elections front door', () => {
  test('the server renders the hub head, the figures and the Parliament, with no candidate’s name', async ({ page }) => {
    const html = await (await page.request.get(ROUTE)).text()
    expect(html).toContain('Cum a votat')
    expect(html).toContain('Zile de vot publicate')
    expect(html).toContain('Camera Deputaților')
    // The president's band is the one with ballot names, read in the browser alone.
    expect(html).not.toMatch(NAMES)
    const canonicals = await serverCanonicals(page)
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0]).toMatch(/\/alegeri"$/u)

    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Cum a votat\s*România/u)
    await expect(page.getByRole('navigation', { name: 'Ești aici' })).toHaveText(/Acasă\s*\/\s*Alegeri/u)
    await expect(page.getByRole('navigation', { name: 'Secțiunile paginii' }).getByRole('link')).toHaveText(['Parlament', 'Primării', 'Președinte', 'Harta', 'Prezența', 'Toate alegerile'])
    await expect(page.getByTestId('alegeri-surse-cap')).toHaveText(/Surse:\s*Autoritatea Electorală Permanentă,\s*Biroul Electoral Central/u)
    await expect(page.getByTestId('alegeri-ultimele').getByRole('link')).toHaveCount(4)
  })

  test('an old link to a page of the list lands on the bare address', async ({ page }) => {
    await page.goto(`${ROUTE}?pagina=2`)
    await waitForPageReady(page)
    expect(new URL(page.url()).search).toBe('')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Cum a votat\s*România/u)
  })

  test('the president’s band and the map read only when the reader reaches them', async ({ page }) => {
    const operations = operationsOf(page)
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.getByTestId('alegeri-ultimele')).toBeVisible()
    expect(operations).not.toContain('ElectionsPresident')

    await page.locator('#presedinte').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('alegeri-presedinte').getByRole('region')).toHaveCount(2)
    expect(operations).toContain('ElectionsPresident')

    await page.locator('#harta').scrollIntoViewIfNeeded()
    const counties = page.locator('#harta svg path[data-county]')
    await expect(counties).toHaveCount(42)
    // Coloured by a party, not a map of dashed outlines.
    expect(await page.locator('#harta svg path[data-county][class*="fill-["]').count()).toBeGreaterThan(30)
  })

  test('every start card and band link writes the analytics page’s address and section', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    const hrefs = await page.getByTestId('alegeri-start').getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    expect(hrefs).toEqual([
      '/alegeri/analize?tip=curse&dupa=stranse',
      '/alegeri/analize?tip=partide&dupa=timp',
      '/alegeri/analize?tip=partide&dupa=castiguri',
      '/alegeri/analize?tip=mandate&dupa=judete',
      '/alegeri/analize?tip=prezenta&dupa=judete',
      '/alegeri/analize?tip=prezenta&dupa=strainatate',
    ])
    await expect(page.locator('#primarii').getByRole('link', { name: /Mandatele, pe județe/u })).toHaveAttribute('href', '/alegeri/analize?tip=mandate&dupa=primarii')
    await expect(page.getByTestId('alegeri-toate').locator('a[href*="european"][href*="2024"]').first()).toBeVisible()
  })
})
