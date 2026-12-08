/**
 * Integration tests for the elections front door (`/alegeri`). The page renders on the server from the recorded
 * answers (tests/fixtures/ssr-api; record with SSR_API_MODE=record): every event, the local mandates and the six
 * national party results. The tests hold the page to its shape (the hub head, the bar, the bands, the address it
 * answers) and to its rules: no person's name in the server's HTML, an old list link lands on the bare page, and
 * the bands read near view read only once the reader reaches them.
 */

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { localMandatesResponseSchema } from '../../src/schemas/elections-results'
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

const mapOf = (page: Page) => page.getByTestId('alegeri-harta')

function countCountiesWithMayorMandates() {
  const file = new URL('../fixtures/ssr-api/ElectionsLocalMandates-80986ecc16c6.json.gz', import.meta.url)
  const fixture = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
  const { mayorCounties } = localMandatesResponseSchema.parse(fixture.response.data)
  return mayorCounties.items.filter(({ tallies }) => tallies.some((row) => row.measure === 'mandates' && row.allocationPhase === 'final')).length
}

async function expectClujMayoraltyMap(page: Page) {
  await expect(page).toHaveURL((url) => url.pathname === '/alegeri/analize' && url.searchParams.get('judet') === 'CJ')
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ tip: 'harta', dupa: 'primarii', nivel: 'localitati', judet: 'CJ', pereche: '2020-2024' })
  const panel = page.locator('#harta-primarii')
  await expect(panel.getByRole('combobox', { name: 'Alegerile comparate' })).toHaveValue('2020-2024')
  await expect(panel.locator('[data-uat-map]')).toHaveAttribute('aria-label', 'Primăriile din Cluj, 2020 → 2024')
  await panel.getByRole('searchbox').fill('54975')
  await expect(panel.getByRole('table').getByRole('button')).toHaveCount(1)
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
    const geometry: string[] = []
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (/\/(?:county-shapes|uat-map-geometry)(?:\.json)?(?:-[^/]+\.js)?$|\/geojson\//u.test(path)) geometry.push(path)
    })
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.getByTestId('alegeri-ultimele')).toBeVisible()
    expect(operations).not.toContain('ElectionsPresident')
    expect(geometry).toEqual([])
    await expect(mapOf(page).locator('[data-county-map]')).toHaveCount(0)

    await page.locator('#presedinte').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('alegeri-presedinte').getByRole('region')).toHaveCount(2)
    expect(operations).toContain('ElectionsPresident')

    await page.locator('#harta').scrollIntoViewIfNeeded()
    const map = mapOf(page)
    await expect(map.locator('[data-county-map] a')).toHaveCount(countCountiesWithMayorMandates())
    await expect(map.getByRole('img', { name: 'București: nu e în date' })).toBeVisible()
    expect(await map.locator('a path[class*="fill-["]').count()).toBeGreaterThan(30)
    expect(geometry).toHaveLength(1)
    expect(geometry[0]).toContain('/county-shapes')
    expect(operations).not.toContain('ElectionsScopeCounties')

    const cluj = map.getByRole('link', { name: /^Cluj:/u })
    await page.waitForLoadState('networkidle')
    const beforeHover = [...operations]
    await cluj.hover()
    await expect(map.locator('[data-county-tooltip]')).toHaveText(await cluj.getAttribute('aria-label') ?? '')
    await expect(map.locator('[data-county-tooltip] a')).toHaveCount(0)
    expect(operations).toEqual(beforeHover)
    await cluj.click()
    await expectClujMayoraltyMap(page)
  })

  test('Enter on a focused county follows its canonical Primării link', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await page.locator('#harta').scrollIntoViewIfNeeded()
    const map = mapOf(page)
    const cluj = map.getByRole('link', { name: /^Cluj:/u })
    await cluj.focus()
    await expect(map.locator('[data-county-tooltip]')).toHaveText(await cluj.getAttribute('aria-label') ?? '')
    const direct = await page.request.get((await cluj.getAttribute('href'))!, { maxRedirects: 0 })
    expect(direct.status()).toBe(200)
    await cluj.press('Enter')
    await expectClujMayoraltyMap(page)
  })

  test('turnout counties show their reading and stay on the front door on click', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await page.locator('#harta').getByRole('radio', { name: 'Prezența' }).click()
    const map = mapOf(page)
    const cluj = map.getByRole('img', { name: /^Cluj:.*%/u })
    await cluj.click()
    await expect(map.locator('[data-county-tooltip]')).toHaveText(await cluj.getAttribute('aria-label') ?? '')
    await expect(map.getByRole('link')).toHaveCount(0)
    await expect(page).toHaveURL((url) => url.pathname === ROUTE)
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

test.describe('Elections front door on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })

  test('a tap pins the reading and its link opens the county’s localities', async ({ page }) => {
    const operations = operationsOf(page)
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await page.locator('#harta').scrollIntoViewIfNeeded()
    const map = mapOf(page)
    const county = map.getByRole('link', { name: /^Cluj:/u })
    await county.scrollIntoViewIfNeeded()
    await page.waitForLoadState('networkidle')
    const beforeTap = [...operations]
    await county.tap()
    const tooltip = map.locator('[data-county-tooltip="pinned"]')
    await expect(tooltip.locator('p')).toHaveText(await county.getAttribute('aria-label') ?? '')
    const open = tooltip.getByRole('link', { name: /Deschide localitățile pe hartă/u })
    await expect(open).toHaveAttribute('href', await county.getAttribute('href') ?? '')
    await open.focus()
    await expect(open).toBeFocused()
    await expect(page).toHaveURL((url) => url.pathname === ROUTE)
    expect(operations).toEqual(beforeTap)
    await open.tap()
    await expectClujMayoraltyMap(page)
  })
})
