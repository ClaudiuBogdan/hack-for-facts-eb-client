/**
 * The redesigned chart pages: the chart page (the chart as a document, a bar, the series and annotations as tables)
 * and the chart list (a table, one row per chart). Charts of own-data series only, so nothing is read from the API.
 */
import type { Page } from '@playwright/test'
import { test, expect } from '../utils/api-guard'
import { chartFromAddress, encodeChartState } from '../utils/chart-address'
import { readSavedCharts } from '../utils/saved-charts'

const STYLE = { color: '#0062ff', showDataLabels: false }

function ownSeries(id: string, label: string, base: number, color: string) {
  return {
    id,
    type: 'custom-series',
    label,
    unit: 'RON',
    enabled: true,
    config: { ...STYLE, color },
    data: Array.from({ length: 10 }, (_, index) => ({ year: 2016 + index, value: base + index * 10 })),
  }
}

function sampleChart(id: string, title: string) {
  return {
    id,
    title,
    description: 'Date introduse de mână, pentru test.',
    config: { chartType: 'line', color: '#000000', showLegend: true, showTooltip: true, showGridLines: true, showAnnotations: true, editAnnotations: true },
    series: [ownSeries('venituri', 'Venituri', 100, '#10b981'), ownSeries('cheltuieli', 'Cheltuieli', 90, '#ef4444'), ownSeries('sold', 'Sold', 10, '#f97316')],
    annotations: [
      { id: 'pandemia', type: 'annotation', enabled: true, locked: false, title: 'Pandemia', subtitle: '2020', color: '#2563eb', connector: true, subject: true, label: true, pX: 0.45, pY: 0.5, pXDelta: 0.1, pYDelta: 0.1 },
    ],
  }
}

const chartAddress = (id: string, title: string) => `/charts/${id}?z=${encodeChartState(sampleChart(id, title))}&view=overview`

async function openChart(page: Page) {
  const response = await page.goto(chartAddress('d3s1gn01', 'Grafic de test'))
  expect(response?.status()).toBe(200)
  await expect(page.locator('#chart-display-area .recharts-line-curve')).toHaveCount(3, { timeout: 15000 })
}

test.describe('the chart page', () => {
  test('shows the chart as a document: one title, the way home, the figure with its source', async ({ page }) => {
    await openChart(page)
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('h1')).toHaveText('Grafic de test')
    const wayHome = page.getByRole('navigation', { name: /Ești aici|You are here/ })
    await expect(wayHome.getByRole('link')).toHaveCount(2)
    await expect(page.locator('#chart-display-area #chart-footer-link')).toBeVisible()
  })

  test('lists the series as a table; the eye hides a series from the chart and the address, and undo brings it back', async ({ page }) => {
    await openChart(page)
    await expect(page.locator('[data-series-id]')).toHaveCount(3)
    await page.getByRole('switch', { name: /Afișează seria Sold|Show series Sold/ }).click()
    await expect(page.locator('#chart-display-area .recharts-line-curve')).toHaveCount(2)
    expect(chartFromAddress(page.url()).series.find((series: { id: string }) => series.id === 'sold').enabled).toBe(false)
    await page.getByRole('button', { name: /^(Anulează|Undo)$/ }).click()
    await expect(page.locator('#chart-display-area .recharts-line-curve')).toHaveCount(3)
  })

  test('keeps every display switch: five in the display menu, two with the annotations', async ({ page }) => {
    await openChart(page)
    await page.getByRole('button', { name: /Afișare|Display/ }).click()
    for (const id of ['show-data-labels', 'show-legend', 'show-relative-values', 'show-tooltip', 'enable-diff-control']) {
      await expect(page.locator(`#${id}`)).toBeVisible()
    }
    await page.keyboard.press('Escape')
    for (const id of ['show-annotations', 'edit-annotations']) await expect(page.locator(`#${id}`)).toBeVisible()
  })

  test('shares the chart: the copied link carries it compressed; PNG and SVG are offered', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openChart(page)
    await page.getByRole('button', { name: /Distribuie|Share/ }).click()
    await expect(page.getByRole('menuitem', { name: /PNG/ })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: /SVG/ })).toBeVisible()
    await page.getByRole('menuitem', { name: /Copiază linkul|Copy the link/ }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/charts\/d3s1gn01\?.*\bz=v1\./)
  })

  test('draws the annotation above the lines', async ({ page }) => {
    await openChart(page)
    const order = await page.evaluate(() => {
      const svg = document.querySelector('#chart-display-area .recharts-wrapper > svg')
      const all = [...(svg?.querySelectorAll('*') ?? [])]
      return { annotation: all.findIndex((node) => String(node.getAttribute('class')).includes('visx-annotation')), line: all.findIndex((node) => String(node.getAttribute('class')).includes('recharts-line-curve')) }
    })
    expect(order.annotation).toBeGreaterThan(order.line)
  })
})

/** Charts saved in this browser before the database: the list reads them once they are copied over (the migration). */
async function seedList(page: Page) {
  const charts = Array.from({ length: 4 }, (_, index) => ({
    ...sampleChart(`l1st000${index}`, ['Venituri Cluj', 'Populația județului', 'Sold bugetar', 'Cheltuieli de personal'][index]),
    favorite: index === 0,
    categories: index < 2 ? ['cat-local'] : [],
    createdAt: new Date(Date.now() - (index + 1) * 3600_000).toISOString(),
    updatedAt: new Date(Date.now() - (index + 1) * 3600_000).toISOString(),
  }))
  const categories = [{ id: 'cat-local', name: 'Bugete locale', createdAt: '2026-11-30T00:00:00.000Z', updatedAt: '2026-11-30T00:00:00.000Z' }]
  await page.addInitScript(
    ({ charts, categories }) => {
      if (sessionStorage.getItem('seeded')) return
      localStorage.setItem('saved-charts', JSON.stringify(charts))
      localStorage.setItem('chart-categories', JSON.stringify(categories))
      sessionStorage.setItem('seeded', '1')
    },
    { charts, categories },
  )
}

const rowTitles = (page: Page) => page.locator('[data-charts-page="list"] li h2 a').allTextContents()

test.describe('the chart list', () => {
  test.beforeEach(async ({ page }) => {
    await seedList(page)
    await page.goto('/charts')
    await expect(page.locator('[data-charts-page="list"] li h2 a').first()).toBeVisible({ timeout: 15000 })
  })

  test('lists the charts as a table with their count', async ({ page }) => {
    expect(await rowTitles(page)).toHaveLength(4)
    await expect(page.getByText(/4 (grafice salvate|charts saved)/)).toBeVisible()
  })

  test('searches by title and by #category, and opens the favourites tab', async ({ page }) => {
    const search = page.getByRole('textbox', { name: /Caută grafice|Search charts/ })
    await search.fill('sold')
    await expect.poll(() => rowTitles(page)).toEqual(['Sold bugetar'])
    await search.fill('#bugete')
    await expect.poll(async () => (await rowTitles(page)).length).toBe(2)
    await search.fill('')
    await page.getByRole('tab', { name: /Favorite|Favorites/ }).click()
    await expect.poll(() => rowTitles(page)).toEqual(['Venituri Cluj'])
  })

  test('stars a chart, and deletes one only after the second step', async ({ page }) => {
    await page.getByRole('button', { name: /Adaugă „Sold bugetar” la favorite|Add “Sold bugetar” to favourites/ }).click()
    await expect
      .poll(async () => (await readSavedCharts(page)).find((chart) => chart.title === 'Sold bugetar')?.favorite)
      .toBe(true)
    await page.getByRole('button', { name: /Acțiuni pentru „Cheltuieli de personal”|Actions for “Cheltuieli de personal”/ }).click()
    for (const entry of [/Deschide|Open/, /Configurează|Configure/, /Categorii|Categories/, /Șterge|Delete/]) await expect(page.getByRole('menuitem', { name: entry })).toBeVisible()
    await page.getByRole('menuitem', { name: /Șterge|Delete/ }).click()
    await page.getByRole('menuitem', { name: /Confirmă|Confirm/ }).click()
    await expect.poll(() => rowTitles(page)).not.toContain('Cheltuieli de personal')
  })

  test('opens a chart from its title, with the chart compressed in the address', async ({ page }) => {
    const title = page.locator('[data-charts-page="list"] li h2 a').first()
    const href = await title.getAttribute('href')
    expect(href).toMatch(/[?&]z=v1\./)
    expect(href).not.toMatch(/[?&]chart=/)
    const name = (await title.textContent())?.trim() ?? ''
    await title.click()
    await expect(page.locator('h1')).toHaveText(name, { timeout: 15000 })
    expect(chartFromAddress(page.url()).title).toBe(name)
  })

  test('keeps backup and restore, in the menu by the create button', async ({ page }) => {
    await page.getByRole('button', { name: /Copie de rezervă|Backup/ }).click()
    await expect(page.getByRole('menuitem')).toHaveCount(2)
  })
})
