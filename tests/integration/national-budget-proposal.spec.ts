import { readFile } from 'node:fs/promises'
import Papa from 'papaparse'
import { expect, test } from '../utils/ssr-api/test'
import { errors } from '@playwright/test'
import { waitForHydration } from '../utils/test-helpers'

const route = '/national-budget/2027/proiect'
const proposalAsset = /\/(?:national-budget\.2027\.proiect(?:\.lazy)?[-.]|proposal(?:\.[\w-]+)?[-.]|budget-proposal\.|budget\.json$)/u

test('the landing page requests no proposal data, chart, translations or stylesheet', async ({ page }) => {
  const proposalFiles: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (proposalAsset.test(path)) {
      proposalFiles.push(path)
    }
  })
  await page.goto('/')
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  expect(proposalFiles).toEqual([])
})

test('the national budget shortcut loads the proposal on activation only', async ({ page }) => {
  const missingTranslations: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('Uncompiled message')) missingTranslations.push(message.text())
  })
  const transfers: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (proposalAsset.test(path)) transfers.push(path)
  })
  await page.goto('/national-budget?an=2019')
  await waitForHydration(page)
  const shortcut = page.getByRole('link', { name: 'Proiectul bugetului pe 2027', exact: true })
  await expect(shortcut).toHaveAttribute('href', route)
  await shortcut.focus()
  await shortcut.hover()
  // The router normally preloads on focus or hover. Give its intent timer time to fire.
  await page
    .waitForRequest((request) => proposalAsset.test(new URL(request.url()).pathname), { timeout: 500 })
    .catch((error: unknown) => {
      if (!(error instanceof errors.TimeoutError)) throw error
    })
  expect(transfers).toEqual([])
  await shortcut.press('Enter')
  await expect(page.locator('article[data-budget] h1')).toHaveText('Bugetul de stat pe 2027')
  await expect(page.locator('article[data-budget] h1')).toHaveCSS('font-weight', '650')
  expect(transfers.length).toBeGreaterThan(0)
  await page.goBack()
  await expect(page).toHaveURL(/national-budget\?an=2019$/)
  await expect(shortcut).toBeVisible()
  expect(missingTranslations).toEqual([])
})

test('a direct English visit loads the small catalogues and keeps the language when opening a purpose', async ({ page }) => {
  const files: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/\/(catalog-core|messages|proposal)[.-]/u.test(path)) files.push(path)
  })
  await page.goto(`${route}?lang=en`)
  await waitForHydration(page)
  const article = page.locator('article[data-budget]')
  await expect(article.locator('h1')).toHaveText('The 2027 state budget')
  await article.locator('header').getByRole('link', { name: 'Education', exact: true }).click()
  await expect(article.locator('h1')).toHaveText('Education')
  await expect(page).toHaveURL(/[?&]lang=en(?:&|$)/u)
  expect(files.some((path) => path.includes('/catalog-core'))).toBe(true)
  expect(files.some((path) => /\/proposal(?:[.]po|-[^/]+\.js)$/u.test(path))).toBe(true)
  expect(files.filter((path) => /\/messages[.-]/u.test(path))).toEqual([])
})

test('highlighting a purpose shows only its share of each ministry, from either end of the diagram', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 })
  await page.goto(route)
  await waitForHydration(page)
  const flow = page.locator('#flux')
  const school = flow.getByRole('link', { name: /Învățământ/ }).first()
  const ministry = flow.getByRole('link', { name: /Ministerul Educației/ }).first()
  await expect(ministry).toContainText('51,06')
  await school.hover()
  await expect(ministry).toContainText('49,19')
  await expect(ministry).toContainText('din 51,06')
  await ministry.focus()
  await expect(school).toContainText('49,19')
  await expect(school).toContainText('din 51,32')
  await ministry.press('Enter')
  await expect(page).toHaveURL(/linie=i25/)
})

test('a shared link positions the requested section below the navigation after hydration', async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 940 })
  await page.goto(route + '?lista=institutii&ordine=diferenta&baza=initial#tabel')
  await waitForHydration(page)
  const table = page.locator('#tabel')
  await expect(table.getByRole('searchbox')).toBeVisible()
  await expect(table.getByRole('heading', { level: 2 })).toBeInViewport()
  await expect.poll(() => table.evaluate((node) => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0)
})

test('searching for schools distinguishes a spending purpose from its ministry and cites their overlap', async ({ page }) => {
  await page.goto(route)
  await waitForHydration(page)
  const budget = page.locator('article[data-budget]')
  await expect(budget.getByRole('heading', { level: 1 })).toHaveText('Bugetul de stat pe 2027')
  await page.keyboard.press('/')
  const field = budget.getByRole('combobox', { name: /Caută un domeniu/ })
  await expect(field).toBeFocused()
  await field.fill('scoli')
  await expect(budget.getByRole('option', { name: /Domeniu.*Învățământ/ })).toBeVisible()
  await expect(budget.getByRole('option', { name: /Instituție.*Ministerul Educației/ })).toBeVisible()
  await expect(budget.locator('header').getByRole('status')).toContainText('49,19 mld. lei apar în ambele rezultate.')
  await field.press('Enter')
  await expect(page).toHaveURL(/linie=d65/)
  await expect(budget.locator('header')).toContainText('51,32')
  await expect(budget.locator('header')).toContainText('−7,04%')
  const allocation = budget.locator('#alocari')
  await expect(allocation).toContainText('49.193.626.000 lei')
  await expect(allocation.locator('a[href*="cdep.ro"]').first()).toHaveAttribute('href', /\.pdf#page=12$/)
  await allocation
    .getByRole('link', { name: /Ministerul Educației/ })
    .first()
    .click()
  await expect(page).toHaveURL(/linie=i25/)
  await expect(budget.locator('header')).toContainText('51,06')
  await page.goBack()
  await expect(budget.getByRole('heading', { level: 1 })).toHaveText('Învățământ')
})

test('the 2026 baseline is explicit and the CSV matches the filtered list', async ({ page }) => {
  await page.goto(route + '?lista=institutii&sens=schimbat#tabel')
  await waitForHydration(page)
  const table = page.locator('#tabel')
  await expect(table.locator('tbody tr')).toHaveCount(6)
  await table.getByRole('searchbox').fill('economiei')
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await expect(table.locator('tbody')).toContainText('+30,41%')
  await table.locator('select').selectOption('initial26')
  await expect(page).toHaveURL(/baza=initial/)
  await expect(table.locator('tbody')).toContainText('−34,20%')
  const promise = page.waitForEvent('download')
  await table.getByRole('button', { name: /CSV/ }).click()
  const file = await promise
  const exported = Papa.parse<Record<string, string>>(await readFile(await file.path(), 'utf8'), {
    delimiter: ';',
    header: true,
    skipEmptyLines: true,
  })
  expect(exported.errors).toEqual([])
  expect(exported.data).toHaveLength(1)
  expect(exported.data[0]).toMatchObject({ cod: '35', reper: 'initial26', variatie_procente: '-34.20', proiect_2027_lei: '2419346000' })
})

test('the narrow view names the two sides without a cropped diagram', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(route)
  await waitForHydration(page)
  const ranking = page.locator('#flux')
  await expect(ranking.getByRole('link', { name: /Asistență și asigurări sociale.*78,96/ })).toBeVisible()
  await expect(ranking.getByRole('link', { name: /Sănătate.*18,81/ })).toBeVisible()
  await ranking.getByRole('link', { name: 'Cine îi administrează?', exact: true }).click()
  await ranking.getByRole('link', { name: /Ministerul Apărării.*40,53/ }).click()
  await expect(page).toHaveURL(/linie=i18/)
  await expect(page.locator('#alocari')).toContainText('29,99')
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBe(true)
})

test('the phone table keeps the results and both 2026 comparisons in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 710 })
  await page.goto(route + '?lista=institutii&sens=schimbat#tabel')
  await waitForHydration(page)
  const table = page.locator('#tabel')
  await expect(table.locator('tbody tr')).toHaveCount(6)
  const first = table.locator('tbody tr').first()
  await expect(first).toBeInViewport()
  await expect(first.getByText('Estimare 2026', { exact: true })).toBeVisible()
  await expect(first.getByText('Buget inițial 2026', { exact: true })).toBeVisible()
  await expect(first).toContainText('+1,74%')
  await expect(first).toContainText('−0,63%')
  await expect(table.locator('table')).toHaveJSProperty('scrollLeft', 0)
  expect(await table.locator('table').evaluate((el) => el.clientWidth <= el.parentElement!.clientWidth + 1)).toBe(true)
  await table.getByRole('button', { name: 'Opțiuni' }).click()
  await expect(table.getByRole('button', { name: /CSV/ })).toBeVisible()
  await table.getByRole('link', { name: /Elimină filtrul/ }).click()
  await expect(table.locator('tbody tr')).toHaveCount(55)
})

test.describe('server rendering', () => {
  test.use({ javaScriptEnabled: false })
  test('the original proposal and its annexes can be read without JavaScript', async ({ page }) => {
    const response = await page.goto(route)
    expect(response?.status()).toBe(200)
    expect(response?.headers()['cache-control']).toContain('no-store')
    const budget = page.locator('article[data-budget]')
    await expect(budget.getByRole('heading', { level: 1 })).toHaveCSS('font-weight', '650')
    await expect(budget.locator('header')).toContainText('507,67')
    await expect(budget.locator('#total')).toContainText('859,24')
    await expect(budget.locator('#tabel tbody tr')).toHaveCount(21)
    await budget.locator('header').getByRole('link', { name: 'Învățământ', exact: true }).click()
    await expect(budget.locator('#alocari')).toContainText('49.193.626.000 lei')
  })
})
