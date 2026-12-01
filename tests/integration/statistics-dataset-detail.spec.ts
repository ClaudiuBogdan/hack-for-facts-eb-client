/**
 * Integration tests for the dataset detail disclosure ladder.
 *
 * Route: /ins/seturi/$cod
 * Synthetic native contract fixtures; see the fixture README. Tier zero,
 * one complete source page and the related catalog are separate operations.
 */

import { test, expect } from '../utils/integration-base'
import { waitForPageReady } from '../utils/test-helpers'
import type { MockApiFixture } from '../utils/types'
import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { chartFromAddress } from '../utils/chart-address'
const tier0Fixture = JSON.parse(
  readFileSync(
    new URL(
      '../fixtures/statistics-dataset-detail-flow/tier0-pop107d.json',
      import.meta.url,
    ),
    'utf8',
  ),
)

const sourceFixture = JSON.parse(
  readFileSync(
    new URL(
      '../fixtures/statistics-dataset-detail-flow/series-pop107d.json',
      import.meta.url,
    ),
    'utf8',
  ),
)

const ROUTE = '/ins/seturi/POP107D'

async function setupMocks(mockApi: MockApiFixture): Promise<void> {
  await mockApi.mockGraphQL('StatisticsDatasetTier0', 'tier0-catalog-only', {
    variables: { code: 'TUR101C' },
  })
  await mockApi.mockGraphQL('StatisticsDatasetTier0', 'tier0-not-found', {
    variables: { code: 'NUEXISTA' },
  })
  await mockApi.mockGraphQL('StatisticsDatasetTier0', 'tier0-pop107d')
  await mockApi.mockGraphQL('InsDatasetDetails', 'metadata-pop107d')

  // Most specific first: the pinned FEMININ scope, then the default cell.
  await mockApi.mockGraphQL('InsSourceObservations', 'series-pop107d-feminin', {
    variables: {
      filter: {
        unitCodes: ['0'],
        sourcePins: [
          { dimensionIndex: 0, memberCode: '100' },
          { dimensionIndex: 1, memberCode: '107' },
          { dimensionIndex: 2, memberCode: '931' },
          { dimensionIndex: 3, memberCode: '932' },
        ],
      },
    },
  })
  await mockApi.mockGraphQL('InsSourceObservations', 'series-pop107d')

  await mockApi.mockGraphQL('StatisticsRelatedDatasets', 'related-pop107d')

  await mockApi.mockGraphQL('InsDatasetDimensionValues', 'dimension-values-sex')
}

/**
 * The page's GraphQL posts, split: its own reads, and the option lists the
 * selection panel reads ahead in the background, one per axis.
 */
function countGraphQLPosts(page: Page): {
  readonly count: () => number
  readonly optionLists: () => readonly string[]
} {
  let posts = 0
  const optionLists: string[] = []
  page.on('request', (request) => {
    if (!request.url().includes('/graphql') || request.method() !== 'POST') return
    const body = request.postDataJSON() as {
      query?: string
      variables?: { dimensionIndex?: number; offset?: number }
    } | null
    if (String(body?.query).includes('query InsDatasetDimensionValues')) {
      optionLists.push(`${body?.variables?.dimensionIndex}@${body?.variables?.offset}`)
      return
    }
    posts += 1
  })
  return { count: () => posts, optionLists: () => optionLists }
}

/**
 * The tier-0 figure itself.
 *
 * The same number legitimately appears more than once on the page now — as the
 * headline, as an extreme in the facts row beside it, and as the chart's end
 * label — so anything less specific trips Playwright's strict mode.
 */
const heroValue = (page: Page) => page.getByTestId('series-latest-value')

test.describe('Dataset detail — the disclosure ladder', () => {
  test.beforeEach(async ({ mockApi }) => {
    await setupMocks(mockApi)
  })

  test('tier 0 is useful with ZERO interactions', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    // The latest resolved value, LARGE, with unit and period.
    await expect(heroValue(page)).toBeVisible({ timeout: 15000 })
    await expect(page.getByText('persoane').first()).toBeVisible()

    // Provenance chips: INS Tempo + the matrix code, never in title position.
    await expect(page.getByText('INS Tempo').first()).toBeVisible()
    await expect(page.getByText('POP107D').first()).toBeVisible()

    // The selection panel names every axis's value as it is on screen,
    // whoever chose it: no „implicit" marks, no legend explaining them.
    await expect(page.getByRole('button', { name: /^Sexe: / }).first()).toBeVisible()
    await expect(page.getByText('implicit', { exact: true })).toHaveCount(0)

    // Trend chart under the number.
    await expect(page.locator('.recharts-responsive-container')).toBeVisible()

    // Tiers 2–3 are sections with headings, nothing to open.
    await expect(page.getByRole('heading', { name: 'Tabelul seriei' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Seturi din același domeniu' })).toBeVisible()
    await expect(page.getByText(/Dimensiuni și clasificări/)).toHaveCount(0)
  })

  test('tier 0 stays inside the three-operation single-page budget, with the option lists read once in the background', async ({
    page,
  }) => {
    const posts = countGraphQLPosts(page)
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(heroValue(page)).toBeVisible({ timeout: 15000 })
    await page.waitForTimeout(1500)

    // The page's own reads: the dataset, the series, the related sets.
    expect(posts.count()).toBe(3)
    // Beside them, the panel reads every axis's options once, in the
    // background, so a section opens onto a list already there — no page of
    // an axis twice, though the rail and the phone sheet both hold it.
    const lists = posts.optionLists()
    expect(new Set(lists).size).toBe(lists.length)
    expect(lists.length).toBeGreaterThan(0)
  })

  test('opens the series on the chart page: the icon link carries the same cell and the periods on screen', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    const link = page.getByRole('link', { name: 'Deschide seria în pagina de grafice' })
    await expect(link).toBeVisible({ timeout: 15000 })
    const href = await link.getAttribute('href')
    expect(href).toMatch(/^\/charts\/[^?]+\?.*\bz=v1\./)
    const chart = chartFromAddress(new URL(href ?? '', 'http://localhost').toString())
    expect(chart.series).toHaveLength(1)
    const [series] = chart.series
    expect(series).toMatchObject({ type: 'ins-series', datasetCode: 'POP107D', territoryCodes: ['RO'] })
    // The latest stretch without a gap, ending on the period the page leads with (the table's newest row, 2025).
    expect(series.period).toMatchObject({ type: 'YEAR', selection: { interval: { end: '2025' } } })
    expect(Number(series.period.selection.interval.start)).toBeLessThanOrEqual(2025)
    expect(chart.config.yearRange).toEqual({ start: Number(series.period.selection.interval.start), end: 2025 })
  })

  test('the observations table is on the page, newest period first, as its period and its value', async ({
    page,
  }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(heroValue(page)).toBeVisible({ timeout: 15000 })

    const table = page.getByRole('table')
    await expect(table).toBeVisible()
    await expect(table.getByRole('columnheader')).toHaveText(['An', /^Valoare/])
    await expect(table.getByRole('row').nth(1)).toContainText('2025')
  })

  test('changing a scope segment writes the URL and re-resolves the series', async ({
    page,
  }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(heroValue(page)).toBeVisible({ timeout: 15000 })

    // Every source dimension opens onto the same list, including small ones.
    // Section order follows the dimensions: age first, then sex. The section
    // opens straight onto the options — its trigger already names the axis.
    await page.getByRole('button', { name: /^Sexe: Total/ }).click()
    await page.getByRole('option', { name: /Feminin/i }).click()

    // The URL contract: the pin lands in ?clasificari=.
    await expect
      .poll(
        () =>
          decodeURIComponent(
            new URL(page.url()).searchParams.get('clasificari') ?? '',
          ),
        { timeout: 5000 },
      )
      .toContain('D1:107')

    // The hero re-resolves to the pinned cell. The figure also appears in the facts row and as the chart's end label, so
    // ask the hero itself.
    await expect(heroValue(page)).toHaveText(/11\.136\.500/, { timeout: 15000 })
  })

  test('source picker reads the whole axis in the background and searches it in the browser', async ({
    page,
  }) => {
    const requests: { offset: number; search: string }[] = []
    await page.route('**/graphql', async (route) => {
      const body = route.request().postDataJSON()
      if (
        !String(body.query).includes('query InsDatasetDimensionValues') ||
        body.variables.dimensionIndex !== 0
      ) {
        await route.fallback()
        return
      }
      expect(new URL(route.request().url()).pathname).toBe('/api/v1/graphql')
      expect(route.request().headers()).not.toHaveProperty('authorization')
      const { offset, search } = body.variables
      requests.push({ offset, search })
      // Twenty members in two short pages of unknown total: eighteen, then two.
      const ids = offset === 0 ? Array.from({ length: 18 }, (_, index) => 100 + index) : [118, 119]
      await route.fulfill({
        json: {
          data: {
            descriptor: tier0Fixture.data.dataset,
            insDatasetDimensionValues: {
              nodes: ids.map((id) => ({
                nom_item_id: id,
                dimension_type: 'CLASSIFICATION',
                label_ro: `Synthetic age ${id}`,
                classification_value: { type_code: 'D0', code: String(id) },
              })),
              pageInfo: {
                totalCount: -1,
                hasNextPage: offset === 0,
                hasPreviousPage: offset > 0,
              },
            },
          },
        },
      })
    })
    await page.goto(ROUTE)
    await expect(heroValue(page)).toBeVisible()
    // The panel reads the whole axis as soon as it is on screen — before the
    // section is opened — following the short pages by the rows it holds.
    await expect.poll(() => requests.map((r) => r.offset)).toEqual([0, 18])
    await page.getByRole('button', { name: /^Varste si grupe de varsta: Total/ }).click()
    await expect(page.getByRole('option', { name: 'Synthetic age 100' })).toBeVisible()
    // Past fifteen options the list has a search field, and it searches the
    // list it holds: nothing more is asked of the server.
    await page.getByPlaceholder('Caută…').fill('age 119')
    await expect(page.getByRole('option', { name: 'Synthetic age 119' })).toBeVisible()
    await expect(page.getByRole('option', { name: 'Synthetic age 100' })).toHaveCount(0)
    expect(requests).toEqual([
      { offset: 0, search: '' },
      { offset: 18, search: '' },
    ])
    await page.screenshot({
      path: test.info().outputPath('native-source-picker.png'),
      fullPage: true,
    })
  })

  test('CSV download round-trips original source identity, decimal and publication', async ({
    page,
  }) => {
    await page.goto(ROUTE)
    await expect(heroValue(page)).toBeVisible()
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descarcă CSV' }).click()
    const download = await downloadPromise
    const path = await download.path()
    expect(path).not.toBeNull()
    const parsed = Papa.parse<Record<string, string>>(
      readFileSync(path!, 'utf8'),
      { header: true, skipEmptyLines: true },
    )
    expect(parsed.errors).toEqual([])
    expect(parsed.data).toHaveLength(
      sourceFixture.data.insObservations.nodes.length,
    )
    const exported = parsed.data.map((row) => JSON.parse(row.source_row_json))
    expect(exported).toEqual(
      expect.arrayContaining(sourceFixture.data.insObservations.nodes),
    )
    for (const row of parsed.data) {
      const original = JSON.parse(row.source_row_json)
      expect(JSON.parse(row.value_decimal_json)).toBe(original.value)
      expect(JSON.parse(row.D2_member_code_json)).toBe('931')
      expect(JSON.parse(row.D3_member_code_json)).toBe('932')
      expect(JSON.parse(row.publication_json)).toEqual(
        sourceFixture.data.descriptor.metadata,
      )
    }
  })

  test('invalid source URL selection never falls back to national observations', async ({
    page,
  }) => {
    let observationRequests = 0
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().includes('/graphql') &&
        String(request.postDataJSON()?.query).includes(
          'query InsSourceObservations',
        )
      )
        observationRequests += 1
    })
    await page.goto(
      `${ROUTE}?clasificari=${encodeURIComponent(JSON.stringify(['D9:107']))}`,
    )
    await expect(
      page.getByText('Selecția din adresă nu poate fi aplicată'),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Șterge clasificările invalide' }),
    ).toBeVisible()
    await expect(page.locator('.recharts-responsive-container')).toHaveCount(0)
    expect(observationRequests).toBe(0)
    await page.reload()
    await expect(
      page.getByText('Selecția din adresă nu poate fi aplicată'),
    ).toBeVisible()
    expect(observationRequests).toBe(0)
  })

  test('a partial selection completes itself and fetches that cell in full', async ({
    page,
  }) => {
    const requested: { limit: number; offset: number; filter: unknown }[] = []
    await page.route('**/graphql', async (route) => {
      const body = route.request().postDataJSON()
      if (!String(body.query).includes('query InsSourceObservations'))
        return route.fallback()
      requested.push(body.variables)
      const fixture = structuredClone(sourceFixture)
      fixture.data.insObservations.nodes =
        fixture.data.insObservations.nodes.slice(0, 2)
      // The bounded inspection reports an unknown, still-open page — that is
      // what makes it an inspection. Once the selection names a single cell
      // (every axis pinned), the read is complete and ends, exactly as the
      // server behaves; a mock that claims `hasNextPage` forever would page
      // until the row cap.
      const complete =
        (body.variables?.filter?.sourcePins?.length ?? 0) === 4
      fixture.data.insObservations.pageInfo = complete
        ? { totalCount: 2, hasNextPage: false, hasPreviousPage: false }
        : { totalCount: -1, hasNextPage: true, hasPreviousPage: false }
      await route.fulfill({ json: fixture })
    })
    await page.goto(
      `${ROUTE}?clasificari=${encodeURIComponent(JSON.stringify(['D2:931', 'D3:932']))}&unitate=0`,
    )
    // The first read is the bounded inspection, asking only for the axes the
    // URL pinned — it must never guess the rest server-side.
    await expect.poll(() => requested.length).toBeGreaterThan(0)
    expect(requested[0]).toEqual({
      datasetCode: 'POP107D',
      filter: {
        unitCodes: ['0'],
        sourcePins: [
          { dimensionIndex: 2, memberCode: '931' },
          { dimensionIndex: 3, memberCode: '932' },
        ],
      },
      offset: 0,
      limit: 50,
    })

    // The page then completes the selection from what that page returned and
    // asks for that one cell in full, so a partial URL still draws a series.
    await expect(page.locator('.recharts-responsive-container')).toBeVisible()
    // The chosen cell is named on the rail, where it can be changed — not
    // by a badge beside the figure.
    await expect(page.getByText('selecție reprezentativă')).toHaveCount(0)
    await expect.poll(() => requested.length).toBeGreaterThan(1)
    expect(requested.at(-1)).toMatchObject({
      filter: {
        sourcePins: [
          { dimensionIndex: 0, memberCode: '100' },
          { dimensionIndex: 1, memberCode: '105' },
          { dimensionIndex: 2, memberCode: '931' },
          { dimensionIndex: 3, memberCode: '932' },
        ],
      },
    })
    // One series again: the table is its period and its value, with no
    // column for an axis every row shares.
    await expect(page.getByRole('table')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Judete' })).toHaveCount(0)
  })

  test('a window past the series shows the whole span, says so, and is cleared from the note', async ({
    page,
  }) => {
    await page.goto(`${ROUTE}?din=2030&pana=2035`)
    await expect(heroValue(page)).toBeVisible({ timeout: 15000 })
    await expect(page.locator('.recharts-responsive-container')).toBeVisible()
    const note = page.getByRole('status').filter({ hasText: /Anii 2030–2035 din adresă sunt în afara seriei/ })
    await expect(note).toBeVisible()
    await expect(page.getByRole('button', { name: /^Interval de ani: \d{4}–\d{4}$/ })).toBeVisible()
    await note.getByRole('button', { name: 'Șterge anii din adresă' }).click()
    await expect.poll(() => new URL(page.url()).searchParams.has('din')).toBe(false)
    await expect(note).toHaveCount(0)
  })

  test('a territory the matrix does not publish gets an empty state with its own way out', async ({
    page,
  }) => {
    // A region into a county series: the read succeeds with no row.
    await page.route('**/graphql', async (route) => {
      const body = route.request().postDataJSON()
      if (
        !String(body.query).includes('query InsSourceObservations') ||
        !(body.variables?.filter?.territoryCodes ?? []).includes('RO11')
      )
        return route.fallback()
      const fixture = structuredClone(sourceFixture)
      fixture.data.insObservations.nodes = []
      fixture.data.insObservations.pageInfo = { totalCount: 0, hasNextPage: false, hasPreviousPage: false }
      await route.fulfill({ json: fixture })
    })
    await page.goto(`${ROUTE}?teritoriu=${encodeURIComponent('cod:RO11')}`)
    await expect(
      page.getByText('INS nu publică această serie pentru teritoriul din adresă.'),
    ).toBeVisible({ timeout: 15000 })
    await expect(page.getByText('Alege ce vrei să vezi')).toHaveCount(0)
    await page.getByRole('button', { name: 'Șterge filtrul teritorial' }).click()
    await expect.poll(() => new URL(page.url()).searchParams.has('teritoriu')).toBe(false)
    await expect(heroValue(page)).toBeVisible({ timeout: 15000 })
  })

  test('an unknown code renders not-found, not an error page', async ({
    page,
  }) => {
    await page.goto('/ins/seturi/NUEXISTA')
    await waitForPageReady(page)

    await expect(page.getByText('Set de date negăsit')).toBeVisible({
      timeout: 15000,
    })
  })
})

for (const language of ['en', 'ro'] as const) {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    test.describe(`${language} ${viewport.width} source detail`, () => {
      test.use({ viewport })
      test('retains the latest null period and its status, in the figure and in the table', async ({
        page,
        context,
        baseURL,
        mockApi,
      }) => {
        await setupMocks(mockApi)
        await context.addCookies([
          { name: 'user-locale', value: language, url: baseURL! },
        ])
        await page.addInitScript(
          (locale) => localStorage.setItem('user-locale', locale),
          language,
        )
        await page.route('**/graphql', async (route) => {
          if (
            !String(route.request().postDataJSON().query).includes(
              'query InsSourceObservations',
            )
          )
            return route.fallback()
          const fixture = structuredClone(sourceFixture)
          fixture.data.insObservations.nodes[0].value = null
          fixture.data.insObservations.nodes[0].value_status = 'c'
          await route.fulfill({ json: fixture })
        })
        await page.goto(ROUTE)
        const unavailable =
          language === 'ro'
            ? 'Fără o valoare recentă pentru selecția curentă.'
            : 'No recent value for the current selection.'
        await expect(page.getByText(unavailable)).toBeVisible()
        // The flag is spelled out in the reader's language.
        const flag = language === 'ro' ? /date confidențiale/ : /confidential data/
        await expect(
          page.getByTestId('series-summary').getByText(flag),
        ).toBeVisible()
        await expect(heroValue(page)).toHaveCount(0)
        // The table keeps the null cell as a gap with its flag, and the
        // legend under it names the flag once.
        const table = page.getByRole('table')
        const latest = table.getByRole('row').nth(1)
        await expect(latest).toContainText('2025')
        await expect(latest).toContainText('—')
        await expect(latest.locator('sup')).toHaveText(/^c/)
        await expect(
          page.getByText(language === 'ro' ? 'Marcaje de calitate INS' : 'INS quality flags'),
        ).toBeVisible()
        await expect(
          page.getByRole('button', {
            name: language === 'ro' ? 'Descarcă CSV' : 'Download CSV',
          }),
        ).toBeEnabled()
        await page.screenshot({
          path: test
            .info()
            .outputPath(`ins-detail-${language}-${viewport.width}.png`),
          fullPage: true,
        })
      })
    })
  }
}
