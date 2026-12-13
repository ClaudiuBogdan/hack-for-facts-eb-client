/**
 * The chart page's address carries its chart compressed under `z`. Written as JSON, a chart opened from
 * /entity-analytics with 100 entities made a 28 KB address, and the server answered 431 (past 16 KiB of request
 * headers) to any reload, shared link or new tab. The server reads `z` with the same codec as the browser.
 */
import { test, expect } from '../utils/api-guard'
import { chartFromAddress, encodeChartState } from '../utils/chart-address'
import { waitForHydration } from '../utils/test-helpers'
import { savedChartIds } from '../utils/saved-charts'

/** A chart of custom series only: it draws without reading the API. Big enough to need compression. */
function bigChart(id: string) {
  const note = 'Cheltuieli pentru învățământ, sănătate și transport, după ordonatorul principal de credite. '.repeat(3)
  return {
    id,
    title: 'Grafic mare din analiza entităților',
    description: note,
    config: { chartType: 'line', color: '#000000', showLegend: true, showTooltip: true, showGridLines: true },
    series: Array.from({ length: 40 }, (_, index) => ({
      id: `s${index}`,
      type: 'custom-series',
      label: `Seria ${index}: ${note}`,
      unit: 'RON',
      enabled: true,
      config: { color: '#0062ff', showDataLabels: false },
      data: Array.from({ length: 10 }, (_, year) => ({ year: 2016 + year, value: 1000 * (index + 1) + year })),
    })),
    annotations: [],
  }
}

test.describe('a chart link with the chart compressed', () => {
  test('opens from the server, with the address it was given', async ({ page }) => {
    const chart = bigChart('c0mpr3ss')
    expect(encodeURIComponent(JSON.stringify(chart)).length).toBeGreaterThan(16 * 1024)
    const address = `/charts/${chart.id}?z=${encodeChartState(chart)}&view=overview`
    expect(address.length).toBeLessThan(8 * 1024)

    const response = await page.goto(address)
    expect(response?.status()).toBe(200)
    // The server may send it once to its canonical address (the schema's defaults written in), still compressed.
    const first = response?.request().redirectedFrom()
    expect(first?.redirectedFrom() ?? null).toBeNull()
    if (first) expect(new URL(response!.url()).searchParams.get('z')).toMatch(/^v1\./)
    await expect(page.getByText('Grafic mare din analiza entităților').first()).toBeVisible({ timeout: 15000 })
    await expect(page.locator('.recharts-line')).toHaveCount(40, { timeout: 15000 })

    expect(page.url().length).toBeLessThan(8 * 1024)
    expect(new URL(page.url()).searchParams.get('chart')).toBeNull()
    expect(chartFromAddress(page.url()).series).toHaveLength(40)
  })

  for (const action of ['history', 'return button'] as const) {
    test(`reopens a chart via ${action} after reloading cookie settings`, async ({ page }) => {
      const chart = { ...bigChart('backlink'), series: bigChart('backlink').series.slice(0, 1) }
      await page.goto(`/charts/${chart.id}?z=${encodeChartState(chart)}&view=overview`)
      await expect(page.locator('.recharts-line')).toHaveCount(1)
      await page.locator('footer a[href="/cookies"]').evaluate((link: HTMLAnchorElement) => link.click())
      const back = page.getByRole('button', { name: /înapoi unde erai|back to where/i })
      await expect(back).toBeVisible()
      await page.reload()
      await waitForHydration(page)
      await expect(back).toBeVisible()
      if (action === 'history') await page.goBack()
      else await back.click()
      await expect(page.locator('.recharts-line')).toHaveCount(1, { timeout: 15000 })
      expect(chartFromAddress(page.url()).id).toBe(chart.id)
    })
  }

  test('still opens a link written before, with the chart as JSON', async ({ page }) => {
    const chart = { ...bigChart('0ldl1nk0'), series: bigChart('0ldl1nk0').series.slice(0, 2) }
    const response = await page.goto(`/charts/${chart.id}?chart=${encodeURIComponent(JSON.stringify(chart))}&view=overview`)
    expect(response?.status()).toBe(200)
    await expect(page.locator('.recharts-line')).toHaveCount(2, { timeout: 15000 })
    expect(chartFromAddress(page.url()).series).toHaveLength(2)
  })

  test('says a cut-off link is damaged, and saves no empty chart under its id', async ({ page }) => {
    const chart = bigChart('d4m4g3d0')
    const token = encodeChartState(chart)
    const response = await page.goto(`/charts/${chart.id}?z=${token.slice(0, 60)}&view=overview`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('alert').filter({ hasText: /damaged|deteriorat/i })).toBeVisible({ timeout: 15000 })
    expect(await savedChartIds(page)).not.toContain('d4m4g3d0')
  })
})

/**
 * What a search engine is told (gsc-duplicates-20261207): the editor and its shared links are no page of the index;
 * the list of charts is. Read from the server's own HTML, before any script runs.
 */
test.describe('chart addresses and the search index', () => {
  const robotsOf = (html: string) => /<meta name="robots" content="([^"]*)"/u.exec(html)?.[1] ?? null

  test('a shared chart link says noindex,follow in its server HTML and names no canonical', async ({ page, request }) => {
    const chart = { ...bigChart('sh4r3d00'), series: bigChart('sh4r3d00').series.slice(0, 1) }
    const response = await request.get(`/charts/${chart.id}?z=${encodeChartState(chart)}&view=overview`)
    expect(response.status()).toBe(200)
    const html = await response.text()
    expect(robotsOf(html)).toBe('noindex,follow')
    expect(html).not.toContain('rel="canonical"')
    // And the reader still gets the chart.
    await page.goto(response.url())
    await expect(page.locator('.recharts-line')).toHaveCount(1, { timeout: 15000 })
  })

  // Whether a chart opened straight from a link is saved is the editor's own matter (unchanged here); nothing is saved
  // under the placeholder either way.
  test('a placeholder link carrying a chart opens it under the chart’s own id, and saves nothing under the placeholder', async ({ page }) => {
    const chart = { ...bigChart('pl4c3h0l'), series: bigChart('pl4c3h0l').series.slice(0, 1) }
    await page.goto(`/charts/%24chartId?z=${encodeChartState(chart)}&view=overview`)
    await page.waitForURL(/\/charts\/pl4c3h0l\?/u, { timeout: 15000 })
    await expect(page.locator('.recharts-line')).toHaveCount(1, { timeout: 15000 })
    expect(await savedChartIds(page)).not.toContain('$chartId')
  })

  test('a placeholder link with nothing to draw goes to the chart list', async ({ page, request }) => {
    const raw = await request.get('/charts/%24chartId?view=overview')
    expect(robotsOf(await raw.text())).toBe('noindex,follow')
    await page.goto('/charts/%24chartId?view=overview')
    await page.waitForURL((url) => url.pathname === '/charts', { timeout: 15000 })
    expect(await savedChartIds(page)).not.toContain('$chartId')
  })

  test('the chart list stays a page of the index, with its canonical', async ({ request }) => {
    const response = await request.get('/charts')
    expect(response.status()).toBe(200)
    const html = await response.text()
    expect(robotsOf(html)).not.toBe('noindex,follow')
    expect(html).toMatch(/<link rel="canonical" href="[^"]*\/charts"/u)
  })
})
