import { readFile } from 'node:fs/promises'
import Papa from 'papaparse'
import { expect, test } from '../utils/ssr-api/test'
import { errors } from '@playwright/test'
import { waitForHydration } from '../utils/test-helpers'

const route = '/national-budget/2027/proiect'
const proposalAsset =
  /\/(?:national-budget\.2027\.proiect(?:\.lazy)?[-.]|proposal(?:\.[\w-]+)?[-.]|budget-proposal\.|budget\.json$|filing-2027[-.]|verify-totals[-.]|(?:Besley|SofiaSans\w*)[-.])/u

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
  await expect(page.locator('article[data-budget] h1')).toHaveText('Bugetul României pe 2027')
  await expect(page.locator('article[data-budget] h1')).toHaveCSS('font-weight', '680')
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
  await expect(article.locator('h1')).toHaveText('Romania’s budget for 2027')
  await article.locator('.budget-stories a[href*="linie=d65"]').click()
  await expect(article.locator('h1')).toHaveText('Education')
  await expect(page).toHaveURL(/[?&]lang=en(?:&|$)/u)
  expect(files.some((path) => path.includes('/catalog-core'))).toBe(true)
  expect(files.some((path) => /\/proposal(?:[.]po|-[^/]+\.js)$/u.test(path))).toBe(true)
  expect(files.filter((path) => /\/messages[.-]/u.test(path))).toEqual([])
})

test('wide screens keep the headline, chart and table aligned in one centered column', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(route + '?vedere=cine')
  await waitForHydration(page)
  const poster = page.locator('#flux')
  await expect(poster.locator('.thread-stage[data-ready]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const geometry = await page.locator('article[data-budget]').evaluate((article) => {
    const title = article.querySelector('h1')!
    const chart = article.querySelector('.thread-stage')!.getBoundingClientRect()
    const table = article.querySelector('#tabel h2')!.getBoundingClientRect()
    const bounds = article.closest('main')!.getBoundingClientRect()
    const header = title.getBoundingClientRect()
    const styles = getComputedStyle(title)
    return {
      width: chart.width,
      centerOffset: Math.abs(chart.left + chart.width / 2 - (bounds.left + bounds.width / 2)),
      gutter: header.left - chart.left,
      alignment: Math.abs(header.left - table.left),
      font: Number.parseFloat(styles.fontSize),
      lines: Math.round(header.height / Number.parseFloat(styles.lineHeight)),
    }
  })
  expect(geometry.width).toBeLessThanOrEqual(1280)
  expect(geometry.centerOffset).toBeLessThanOrEqual(1)
  expect(geometry.gutter).toBeGreaterThanOrEqual(40)
  expect(geometry.alignment).toBeLessThanOrEqual(1)
  expect(geometry.font).toBeGreaterThanOrEqual(56)
  expect(geometry.lines).toBe(1)
})

test('the woven poster reverses both axes and preserves the selected view and baseline', async ({ page }) => {
  await page.setViewportSize({ width: 1550, height: 950 })
  await page.goto(route + '?vedere=cine&baza=initial')
  await waitForHydration(page)
  const poster = page.locator('#flux')
  const ministry = poster.locator('[data-key="i25"]')
  const education = poster.locator('[data-key="d65"]')
  await expect(poster.locator('h1')).toHaveCSS('font-family', /BudgetBesley/)
  await expect(poster.locator('.thread-stage[data-ready]')).toBeVisible()
  await expect(poster.locator('.thread-unit')).toContainText('1 fir = 1 miliard de lei')
  expect(
    await poster.locator('canvas.thread-art').evaluate((node: HTMLCanvasElement) => {
      const ctx = node.getContext('2d')!
      const totals = new Set<number>()
      for (let i = 1; i < 30; i++)
        totals.add(ctx.getImageData(Math.floor((node.width * i) / 30), Math.floor(node.height * 0.45), 1, 1).data[3])
      return totals.size
    }),
  ).toBeGreaterThan(2)
  await expect(ministry).toHaveAttribute('data-side', 'left')
  await expect(education).toHaveAttribute('data-side', 'right')
  await poster.locator('.paper-guide').getByRole('link', { name: 'Pentru ce sunt banii' }).click()
  await expect(page).toHaveURL(/vedere=ce/)
  await expect(page).toHaveURL(/baza=initial/)
  await expect(ministry).toHaveAttribute('data-side', 'right')
  await expect(education).toHaveAttribute('data-side', 'left')
  await education.focus()
  await education.press('ArrowRight')
  await expect(poster.locator('[data-side=right]:focus')).toHaveCount(1)
  await education.press('Enter')
  await expect(page.locator('#flux h1')).toHaveText('Învățământ')
  await expect(page).toHaveURL(/vedere=ce/)
  await page.goBack()
  await expect(education).toHaveAttribute('data-side', 'left')
  await page.goBack()
  await expect(education).toHaveAttribute('data-side', 'right')
  await poster.locator('[data-key="rest"]').click()
  await expect(page).toHaveURL(/#tabel$/)
  await expect(page.locator('#tabel tbody tr')).toHaveCount(46)
  await page.locator('#tabel').getByRole('link', { name: 'Toate cele 55 de instituții' }).click()
  await expect(page.locator('#tabel tbody tr')).toHaveCount(55)
})

test('highlighting a purpose shows only its share of each ministry, from either end of the diagram', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 })
  await page.goto(route)
  await waitForHydration(page)
  const flow = page.locator('#flux')
  const school = flow.getByRole('link', { name: /Învățământ/ }).first()
  const ministry = flow.getByRole('link', { name: /Ministerul Educației/ }).first()
  await expect(ministry).toContainText('51,18')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const geometry = () =>
    flow.locator('.thread-end').evaluateAll((ends) =>
      ends.map((end) => {
        const stage = end.closest('.thread-stage')!.getBoundingClientRect()
        const box = end.getBoundingClientRect()
        return [box.x - stage.x, box.y - stage.y, box.width, box.height]
      }),
    )
  const resting = await geometry()
  await school.hover()
  await expect(ministry).toContainText('49,19')
  // Showing a partial amount must not move either hover target under a stationary pointer.
  expect(await geometry()).toEqual(resting)
  const incoming = flow.locator('.thread-contrast[data-on]')
  const outgoing = flow.locator('.thread-contrast:not([data-on])')
  const duration = (el: Element) => parseFloat(getComputedStyle(el).transitionDuration)
  await expect(incoming).toHaveCount(1)
  expect(await incoming.evaluate(duration)).toBeGreaterThan(0)
  expect(await incoming.evaluate(duration)).toBeLessThan(await outgoing.evaluate(duration))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(incoming).toHaveCSS('transition-duration', '0s')
  await expect(outgoing).toHaveCSS('transition-duration', '0s')
  await expect(ministry).toContainText('din 51,18')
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
  await expect(budget.getByRole('heading', { level: 1 })).toHaveText('Bugetul României pe 2027')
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
  await expect(budget.locator('#flux .paper-under')).toContainText('−7,04%')
  const allocation = budget.locator('#alocari')
  await expect(allocation).toContainText('49.193.626.000 lei')
  await expect(allocation.locator('a[href*="cdep.ro"]').first()).toHaveAttribute('href', /\.pdf#page=14$/)
  await allocation
    .getByRole('link', { name: /Ministerul Educației/ })
    .first()
    .click()
  await expect(page).toHaveURL(/linie=i25/)
  await expect(budget.locator('header')).toContainText('51,18')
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
  await table.getByRole('combobox', { name: 'Compară cu' }).click()
  await page.getByRole('option', { name: 'Bugetul inițial pe 2026' }).click()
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
  expect(exported.data[0]).toMatchObject({
    cod: '35',
    reper: 'initial26',
    variatie_procente: '-34.20',
    proiect_2027_lei: '2419346000',
  })
})

test('the narrow view names the two sides without a cropped diagram', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(route)
  await waitForHydration(page)
  const overview = page.locator('#flux')
  await expect(overview.locator('[data-ready]')).toBeVisible()
  await overview.getByRole('link', { name: 'Pentru ce', exact: true }).click()
  const ranking = overview.locator('.paper-ranking')
  await expect(ranking.getByRole('link', { name: /Asistență și asigurări sociale.*78,96/ })).toBeVisible()
  await expect(ranking.getByRole('link', { name: /Sănătate.*18,82/ })).toBeVisible()
  await overview.getByRole('link', { name: 'Cine', exact: true }).click()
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
  test('the amended proposal and its annexes can be read without JavaScript', async ({ page }) => {
    const response = await page.goto(route)
    expect(response?.status()).toBe(200)
    expect(response?.headers()['cache-control']).toContain('no-store')
    const budget = page.locator('article[data-budget]')
    await expect(budget.getByRole('heading', { level: 1 })).toHaveCSS('font-weight', '680')
    await expect(budget.locator('header')).toContainText('507,26')
    await expect(budget.locator('header')).toContainText('23 decembrie 2026')
    await expect(budget.locator('#surse')).toContainText('639,253 milioane')
    await expect(budget.locator('#total')).toContainText('Raportul inițial')
    await expect(budget.locator('#total')).toContainText('859,24')
    await expect(budget.locator('#tabel tbody tr')).toHaveCount(21)
    await budget.locator('#tabel').getByRole('link', { name: 'Învățământ', exact: true }).click()
    await expect(budget.locator('#alocari')).toContainText('49.193.626.000 lei')
  })
})

test('a grouped reduction opens the cuts first and uses the selected baseline', async ({ page }) => {
  await page.goto(route + '?lista=domenii')
  await waitForHydration(page)
  const article = page.locator('article[data-budget]')
  await article.locator('.change-half:not([data-up]) .change-strip').last().click()
  await expect(page).toHaveURL(/sens=scadere/)
  const table = article.locator('#tabel')
  await expect(table.locator('tbody tr')).toHaveCount(12)
  await expect(table.locator('tbody tr').first()).toContainText('Transporturi')
  await expect(table.getByRole('status')).toContainText('−50,22')
  await table.getByRole('combobox', { name: 'Ordonează după' }).click()
  await page.getByRole('option', { name: 'Variația în %' }).click()
  await expect(page).toHaveURL(/ordine=procent/)
  const first = await table.locator('tbody tr').first().innerText()
  await page.reload()
  await waitForHydration(page)
  await expect(table.locator('tbody tr')).toHaveCount(12)
  expect(await table.locator('tbody tr').first().innerText()).toBe(first)
  await table.getByRole('link', { name: /Șterge filtrele/ }).click()
  await expect(table.locator('tbody tr')).toHaveCount(21)
})

test('whole acronyms come before substrings, and the breakdown exports the same pair', async ({ page }) => {
  await page.goto(route)
  await waitForHydration(page)
  const field = page.locator('article[data-budget] header').getByRole('combobox')
  for (const [term, id] of [
    ['SIE', 'i32'],
    ['ANI', 'i30'],
    ['MAI', 'i19'],
    ['scoli', 'd65'],
  ]) {
    await field.fill(term)
    await expect(page.locator('[role="option"]').first()).toHaveAttribute('href', new RegExp('linie=' + id))
  }
  await field.press('Enter')
  await expect(page).toHaveURL(/linie=d65/)
  const detail = page.locator('#alocari')
  await detail.getByRole('combobox', { name: 'Compară cu' }).click()
  await page.getByRole('option', { name: 'Bugetul inițial pe 2026' }).click()
  await expect(page).toHaveURL(/baza=initial/)
  const promise = page.waitForEvent('download')
  await detail.getByRole('button', { name: /CSV/ }).click()
  const file = await promise
  const rows = Papa.parse<Record<string, string>>(await readFile(await file.path(), 'utf8'), {
    delimiter: ';',
    header: true,
    skipEmptyLines: true,
  })
  expect(rows.errors).toEqual([])
  expect(rows.data.find((row) => row.cod_institutie === '25')).toMatchObject({
    cod_domeniu: '65',
    reper: 'initial26',
    proiect_2027_lei: '49193626000',
  })
})

test('the 2026 estimate links to its original page, without checking the API on load', async ({ page }) => {
  const totals: string[] = []
  page.on('request', (request) => {
    if (request.postData()?.includes('budgetApprovedTotals') || request.url().includes('verify-totals-')) totals.push(request.url())
  })
  await page.goto(route + '?linie=i25#comparatii')
  await waitForHydration(page)
  const section = page.locator('#comparatii')
  await expect(section).toContainText('51.064.859.000 lei')
  await expect(section).toContainText('+110.300.000 lei')
  await expect(section.getByRole('link', { name: 'Proiectul din 21 decembrie' })).toHaveAttribute('href', /2027\/anexa3\/.*#page=\d+$/u)
  await expect(section.getByRole('link', { name: /Anexa 3/ })).toHaveAttribute('href', /2027\/raport\/anexa3\/.*#page=\d+$/u)
  expect(totals).toEqual([])
})
