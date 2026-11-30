/**
 * The chart page's address carries its chart compressed under `z`. Written as JSON, a chart opened from
 * /entity-analytics with 100 entities made a 28 KB address, and the server answered 431 (past 16 KiB of request
 * headers) to any reload, shared link or new tab. The server reads `z` with the same codec as the browser.
 */
import { test, expect } from '../utils/api-guard'
import { chartFromAddress, encodeChartState } from '../utils/chart-address'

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
    const saved = await page.evaluate(() => localStorage.getItem('saved-charts') ?? '')
    expect(saved).not.toContain('d4m4g3d0')
  })
})
