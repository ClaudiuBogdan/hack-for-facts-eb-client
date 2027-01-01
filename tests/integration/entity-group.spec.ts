/**
 * The group page (`/entities/group/<CUIs>`): one address per group, the summed key figures for the report kind, the
 * members, and a head kept out of the index. Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 *
 * Every read is answered here, none by the live API (TEST-001):
 * - The server render's three reads (the identity of the seven CUIs, then the income and expense series of the confirmed
 *   members, here all seven, in 2016–2026, beside the newest whole year, 2025)
 *   come from tests/fixtures/ssr-api, written by hand for this spec (the figures are made up, not recorded):
 *   EntityGroupIdentity-865ecbbe01ee, and GetExecutionLineItemsAnalytics-2bd614f0ef4c (principal report) and
 *   -4af8642e0a40 (detailed). Their 2026 figures (the page's default year since 6 Dec 2026) are `PRINCIPAL` and `DETAILED`
 *   below, the earlier years smaller (2025 between 2024 and 2026, so a page showing 2025 fails); a
 *   recording over them would change what is asserted. Normally the browser reuses the server's answers. When a
 *   server read passes the page's SSR deadline, the route drops it and the browser reads it again (by design); the
 *   harness then answers that read from the same fixture (same variables, same key), so the page shows the same
 *   figures. The server-HTML test is the one that proves the server render itself (title, a member, a key figure).
 * - The browser's own reads (the combined population, the members' amounts, the breakdown rows, the evolution by
 *   category and the transfers) are answered by `answerBrowserReads`, by the report kind each one asks for. The
 *   key-figure series and any read it does not know fall through to the harness: a fixture answers the first, the rest
 *   fail the test by name.
 * - The map's two reads (the localities' values, `grouped-series`, and their population, `MapPopulation`) are answered
 *   by `answerBrowserReads` too, for the six sectors. The GeoJSON is the app's own file. The map itself may not draw
 *   in a headless browser (no WebGL): the spec asserts the section and its off-map line, not the canvas.
 */
import type { Page, Route } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

const CUIS = ['4204038', '4267117', '4316422', '4340730', '4420465', '4433953', '4505359'] as const
const CANONICAL = `/entities/group/${CUIS.join('-')}`
const TITLE = 'Grup de 7 instituții publice'
const YEAR = 2026

/** The default year's (2026) key figures in lei, the same as the server fixtures' last answered year. */
const PRINCIPAL = { income: 9_840_000_000, expense: 9_210_000_000 } as const
const DETAILED = { income: 21_470_000_000, expense: 20_950_000_000 } as const
/** As the compact cards show them: income, expenses, income − expenses. */
const PRINCIPAL_SHOWN = [/9,84\s*mld/u, /9,21\s*mld/u, /630\s*mil/u] as const
const DETAILED_SHOWN = [/21,47\s*mld/u, /20,95\s*mld/u, /520\s*mil/u] as const

/** The members: the city hall and the six sectors (names and figures plausible, not recorded; SIRUTA codes as the identity fixture's). */
const MEMBERS = [
  { cui: '4267117', name: 'MUNICIPIUL BUCUREȘTI', siruta: '179132', population: 1_716_961, share: 0.4 },
  { cui: '4505359', name: 'SECTORUL 1 AL MUNICIPIULUI BUCUREȘTI', siruta: '179141', population: 196_300, share: 0.09 },
  { cui: '4420465', name: 'SECTORUL 2 AL MUNICIPIULUI BUCUREȘTI', siruta: '179150', population: 291_200, share: 0.1 },
  { cui: '4433953', name: 'SECTORUL 3 AL MUNICIPIULUI BUCUREȘTI', siruta: '179169', population: 361_500, share: 0.11 },
  { cui: '4316422', name: 'SECTORUL 4 AL MUNICIPIULUI BUCUREȘTI', siruta: '179178', population: 272_700, share: 0.09 },
  { cui: '4340730', name: 'SECTORUL 5 AL MUNICIPIULUI BUCUREȘTI', siruta: '179187', population: 254_400, share: 0.08 },
  { cui: '4204038', name: 'SECTORUL 6 AL MUNICIPIULUI BUCUREȘTI', siruta: '179196', population: 340_800, share: 0.13 },
] as const
/** The sectors: the City Hall's code has no shape on the UAT map. */
const SECTORS = MEMBERS.slice(1)
/** The group's territory, as the API divides by it (the city once, never the members' rows added up). */
const GROUP_POPULATION = 1_716_961

// ───────────────────────────────────────────────────────── browser reads ──

type Filter = { readonly report_type?: string; readonly account_category?: string; readonly normalization?: string; readonly report_period?: unknown }
type GraphQLVariables = { readonly inputs?: readonly { seriesId: string; filter: Filter }[]; readonly filter?: Filter; readonly year?: number }
type GraphQLBody = { readonly query?: string; readonly operationName?: string; readonly variables?: GraphQLVariables }

const isDetailed = (filter: Filter | undefined) => /DETAILED|detaliat/iu.test(filter?.report_type ?? '')
/** The principal report, in its short (wire) or long (map filter) form; no report kind at all is neither. */
const isPrincipal = (reportType: string) => /PRINCIPAL_AGGREGATED|ordonator principal/iu.test(reportType)
const figuresOf = (filter: Filter | undefined) => (isDetailed(filter) ? DETAILED : PRINCIPAL)

/** The years a YEAR period names (`2016`–`2026` for a trend, `2026` for the report period). */
function yearsOf(period: unknown): readonly number[] {
  const interval = (period as { selection?: { interval?: { start?: string; end?: string } } } | undefined)?.selection?.interval
  const start = Number(interval?.start ?? YEAR)
  const end = Number(interval?.end ?? start)
  return Array.from({ length: Math.max(1, Math.min(end, YEAR) - start + 1) }, (_, index) => start + index)
}

const analyticsSeries = (seriesId: string, unit: string, points: readonly { x: string; y: number }[]) => ({
  seriesId,
  missingPeriods: [],
  xAxis: { name: 'Year', type: 'INTEGER', unit: 'year' },
  yAxis: { name: 'Amount', type: 'FLOAT', unit },
  data: points,
})

/** One series per input: the population pair (total and per inhabitant), else a category's years at a small share. */
function executionAnalytics(inputs: readonly { seriesId: string; filter: Filter }[]) {
  return inputs.map(({ seriesId, filter }) => {
    const { expense } = figuresOf(filter)
    const years = yearsOf(filter.report_period)
    if (seriesId === 'total') return analyticsSeries(seriesId, 'RON', years.map((year) => ({ x: String(year), y: expense })))
    // Unrounded, so the page's division gives back the territory's population exactly.
    if (seriesId === 'per-capita') return analyticsSeries(seriesId, 'RON/capita', years.map((year) => ({ x: String(year), y: expense / GROUP_POPULATION })))
    // A chapter of the evolution by category: a tenth of the year's expenses, growing.
    return analyticsSeries(seriesId, 'RON', years.map((year, index) => ({ x: String(year), y: Math.round((expense / 10) * (0.6 + index * 0.04)) })))
  })
}

/** The transfers read's five series (`useEntityTransferFigures`): a tenth of the expenses on 51.01, as the breakdown rows. */
function transferSeries(inputs: readonly { seriesId: string; filter: Filter }[]) {
  return inputs.map(({ seriesId, filter }) => {
    const { income, expense } = figuresOf(filter)
    const value: Readonly<Record<string, number>> = { expenses: expense, currentTransfers: Math.round(expense * 0.1), income }
    const y = value[seriesId]
    // No rows on 51.02, nor on the income transfer codes: the API answers no point.
    return analyticsSeries(seriesId, 'RON', y === undefined ? [] : yearsOf(filter.report_period).map((year) => ({ x: String(year), y })))
  })
}

/** The breakdown rows: a few chapters, one of them on a transfer code (51.01), totalling the year's figure. */
function aggregatedLineItems(filter: Filter | undefined) {
  const { income, expense } = figuresOf(filter)
  const nodes =
    filter?.account_category === 'vn'
      ? [
          { fn_c: '03.02', fn_n: 'Impozit pe venit', ec_c: '', ec_n: '', amount: Math.round(income * 0.45), count: 7 },
          { fn_c: '07.02', fn_n: 'Impozite și taxe pe proprietate', ec_c: '', ec_n: '', amount: Math.round(income * 0.2), count: 7 },
          { fn_c: '42.02', fn_n: 'Subvenții de la alte administrații', ec_c: '', ec_n: '', amount: Math.round(income * 0.35), count: 7 },
        ]
      : [
          { fn_c: '65.02', fn_n: 'Învățământ', ec_c: '10.01', ec_n: 'Cheltuieli salariale în bani', amount: Math.round(expense * 0.3), count: 7 },
          { fn_c: '84.02', fn_n: 'Transporturi', ec_c: '20.01', ec_n: 'Bunuri și servicii', amount: Math.round(expense * 0.25), count: 4 },
          { fn_c: '68.02', fn_n: 'Asigurări și asistență socială', ec_c: '57.02', ec_n: 'Ajutoare sociale', amount: Math.round(expense * 0.2), count: 7 },
          { fn_c: '70.02', fn_n: 'Locuințe, servicii și dezvoltare publică', ec_c: '71.01', ec_n: 'Active fixe', amount: Math.round(expense * 0.15), count: 6 },
          { fn_c: '84.02', fn_n: 'Transporturi', ec_c: '51.01.01', ec_n: 'Transferuri către instituții publice', amount: Math.round(expense * 0.1), count: 1 },
        ]
  return { nodes, pageInfo: { totalCount: nodes.length, hasNextPage: false, hasPreviousPage: false } }
}

/** The members' expenses for the period, their shares of the group's year. */
function entityAnalytics(filter: Filter | undefined) {
  const { expense } = figuresOf(filter)
  const nodes = MEMBERS.map((member) => {
    const total = Math.round(expense * member.share)
    return {
      entity_cui: member.cui,
      entity_name: member.name,
      entity_type: 'admin_city_hall',
      uat_id: null,
      county_code: 'B',
      county_name: 'București',
      population: member.population,
      amount: filter?.normalization === 'per_capita' ? Math.round((total / member.population) * 100) / 100 : total,
      total_amount: total,
      per_capita_amount: Math.round((total / member.population) * 100) / 100,
    }
  })
  return { nodes, pageInfo: { totalCount: nodes.length, hasNextPage: false, hasPreviousPage: false } }
}

type GroupedSeriesBody = { readonly granularity?: string; readonly series?: readonly { readonly id: string; readonly type?: string; readonly filter?: Filter }[] }

/** The map's values (`grouped-series`, a CSV of SIRUTA code × series): each sector its share of the year's expenses. */
function groupedSeries(body: GroupedSeriesBody) {
  const series = body.series ?? []
  const rows = SECTORS.map((sector) => [sector.siruta, ...series.map((item) => String(Math.round(figuresOf(item.filter).expense * sector.share)))].join(','))
  return {
    ok: true,
    data: {
      manifest: {
        generated_at: '2026-12-05T00:00:00Z',
        format: 'wide_matrix_v1',
        granularity: body.granularity,
        series: series.map((item) => ({ series_id: item.id, unit: 'RON', defined_value_count: SECTORS.length })),
      },
      payload: { mime: 'text/csv', compression: 'none', data: [['siruta_code', ...series.map((item) => item.id)].join(','), ...rows].join('\n') },
      warnings: [],
    },
  }
}

/** The map's population (`MapPopulation`): the sectors' own, for the year asked. */
const mapPopulation = (year: number) =>
  SECTORS.map((sector, index) => ({
    territoryCode: sector.siruta,
    territoryId: 9000 + index,
    year,
    population: String(sector.population),
    metadata: { sourceYearMin: year, sourceYearMax: year, maxCarryAge: 0, carriedCount: 0, provisionalCount: 0, sourceUrl: null },
  }))

/**
 * Answers the browser's reads of the group page and keeps the report kind each money read asked for. Registered after
 * the harness's route, so it runs first. The key-figure series falls back to the harness (its fixture answers it);
 * so does anything else, which fails the test naming it.
 */
async function answerBrowserReads(page: Page): Promise<{ readonly reportTypes: string[] }> {
  const reportTypes: string[] = []
  await page.route('**/api/v1/advanced-map-analytics/grouped-series', async (route: Route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = (route.request().postDataJSON() ?? {}) as GroupedSeriesBody
    // A line-item series must name its report kind: one without it is recorded as such, and fails the report-kind check.
    for (const item of body.series ?? []) {
      if (item.type === 'line-items-aggregated-yearly') reportTypes.push(item.filter?.report_type ?? `no report_type: ${item.id}`)
    }
    return route.fulfill({ json: groupedSeries(body) })
  })
  await page.route('**/graphql', async (route: Route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    const body = (request.postDataJSON() ?? {}) as GraphQLBody
    const operation = body.operationName ?? /\b(?:query|mutation)\s+(\w+)/u.exec(body.query ?? '')?.[1]
    const variables = body.variables ?? {}
    const answer = (data: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
    if (operation === 'GetExecutionLineItemsAnalytics' && variables.inputs) {
      for (const input of variables.inputs) reportTypes.push(input.filter.report_type ?? '')
      // The transfers read carries an `income` series too: told apart by its transfer series first.
      if (variables.inputs.some(({ seriesId }) => seriesId === 'currentTransfers')) return answer({ executionAnalytics: transferSeries(variables.inputs) })
      // The key-figure series (a re-read after a server deadline pass): the harness answers it from the server's fixture.
      if (variables.inputs.some(({ seriesId }) => seriesId === 'income' || seriesId === 'expense')) return route.fallback()
      return answer({ executionAnalytics: executionAnalytics(variables.inputs) })
    }
    if (operation === 'AggregatedLineItems') {
      reportTypes.push(variables.filter?.report_type ?? '')
      return answer({ aggregatedLineItems: aggregatedLineItems(variables.filter) })
    }
    if (operation === 'MapPopulation') {
      return answer({ mapAnnualPopulation: mapPopulation(variables.year ?? YEAR) })
    }
    if (operation === 'EntityAnalytics') {
      reportTypes.push(variables.filter?.report_type ?? '')
      return answer({ entityAnalytics: entityAnalytics(variables.filter) })
    }
    return route.fallback()
  })
  return { reportTypes }
}

// ──────────────────────────────────────────────────────────────── helpers ──

/** The three key-figure cards, in order: income, expenses, income − expenses. */
const keyFigureCards = (page: Page) => page.locator('section').filter({ has: page.getByText('Venituri - Cheltuieli', { exact: true }) }).first()

/** The members' list, once their amounts and shares have come. */
async function membersReady(page: Page) {
  const members = page.getByTestId('entity-group-members')
  await expect(members.getByRole('listitem')).toHaveCount(MEMBERS.length)
  await expect(members.getByRole('listitem').first()).toContainText('%')
  return members
}

async function expectKeyFigures(page: Page, shown: readonly RegExp[]) {
  const cards = keyFigureCards(page)
  await expect(cards).toBeVisible()
  await expect(cards.getByText(/^Venituri$/u)).toBeVisible()
  await expect(cards.getByText(/^Cheltuieli$/u)).toBeVisible()
  const values = cards.locator('p.font-bold')
  await expect(values).toHaveCount(3)
  for (const [index, pattern] of shown.entries()) await expect(values.nth(index)).toHaveText(pattern)
}

/** Where a 301 points, as a path: the server answers it before any read. */
async function redirectOf(page: Page, path: string): Promise<{ readonly status: number; readonly to: string | null }> {
  const response = await page.request.get(path, { maxRedirects: 0 })
  const location = response.headers()['location']
  return { status: response.status(), to: location ? new URL(location, 'http://localhost').pathname + new URL(location, 'http://localhost').search : null }
}

// ────────────────────────────────────────────────────────────────── tests ──

test.describe('Entity group page', () => {
  test('the canonical address renders the title, the three key figures and the seven members, with no console error', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(`page error: ${error.message}`))
    const { reportTypes } = await answerBrowserReads(page)
    const borders: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/geojson/')) borders.push(request.url())
    })

    const response = await page.goto(CANONICAL)
    expect(response?.status()).toBe(200)
    await waitForHydration(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE)
    await expectKeyFigures(page, PRINCIPAL_SHOWN)
    const members = await membersReady(page)
    for (const member of MEMBERS) await expect(members.getByRole('link', { name: new RegExp(member.name.replace(/\s+/gu, '\\s+'), 'iu') })).toBeVisible()
    // The combined population is the API's division, never the members' rows added up.
    await expect(page.locator('section', { has: page.getByRole('heading', { level: 1 }) })).toContainText(/1\.716\.961\s+locuitori/u)

    // The evolution's data table once, inside its card.
    await expect(page.getByText('Vezi datele graficului', { exact: true })).toHaveCount(1)

    // The map: the six sectors in the outline, the City Hall (no shape on the UAT map) named under it.
    // It starts when the reader comes near it: until then its place is there and no borders are asked for.
    const map = page.getByTestId('entity-group-map')
    await expect(map).toBeVisible()
    expect(borders).toEqual([])
    await map.scrollIntoViewIfNeeded()
    // Unseen until the borders are here: its place is held.
    await expect(page.getByTestId('entity-group-map-off')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('entity-group-map-off')).toHaveText('1 din 7 instituții nu are un teritoriu pe hartă: Municipiul București', { timeout: 15_000 })
    expect((await map.getAttribute('data-map-members'))?.split(',').sort()).toEqual(SECTORS.map((sector) => sector.siruta).sort())

    // Every money read asked for the principal report: none for the detailed one, none without a kind.
    expect(reportTypes.length).toBeGreaterThan(0)
    expect(reportTypes.filter((type) => !isPrincipal(type))).toEqual([])
    expect(errors).toEqual([])
  })

  test('a non-canonical spelling (unsorted, with a duplicate) ends on the canonical address', async ({ page }) => {
    await answerBrowserReads(page)
    const spelled = `/entities/group/${['4505359', '4267117', '4204038', '4267117', '4316422', '4340730', '4420465', '4433953'].join('-')}`
    expect(await redirectOf(page, spelled)).toEqual({ status: 301, to: CANONICAL })

    await page.goto(spelled)
    expect(new URL(page.url()).pathname).toBe(CANONICAL)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE)
  })

  test('a single CUI ends on its entity page', async ({ page }) => {
    // Asserted on the server's answer: following it would render the entity page, which this spec does not serve.
    expect(await redirectOf(page, '/entities/group/4267117')).toEqual({ status: 301, to: '/entities/4267117' })
  })

  test('?report_type=DETAILED shows the detailed key figures, and every money read asks for the detailed report', async ({ page }) => {
    const { reportTypes } = await answerBrowserReads(page)
    await page.goto(`${CANONICAL}?report_type=DETAILED`)
    await waitForHydration(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE)
    await expectKeyFigures(page, DETAILED_SHOWN)
    await membersReady(page)

    expect(reportTypes.length).toBeGreaterThan(0)
    expect(reportTypes.filter((type) => !isDetailed({ report_type: type }))).toEqual([])
  })

  test('the server HTML is kept out of the index and names one canonical, its own address', async ({ page }) => {
    // The server's document, never the live DOM: without VITE_SITE_URL (CI) the browser's head adds a second canonical.
    const html = await (await page.request.get(CANONICAL)).text()
    expect(html).toMatch(/<meta[^>]*name="robots"[^>]*content="noindex,follow"/u)
    const canonicals = html.match(/<link[^>]*rel="canonical"[^>]*>/gu) ?? []
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0]).toMatch(new RegExp(`href="[^"]*${CANONICAL}"`, 'u'))
    // The server render read the fixtures: the title, a member's name and the income card's figure are in the document.
    expect(html).toContain(TITLE)
    expect(html).toContain(MEMBERS[1].name)
    expect(html).toMatch(/>9,84\s*mld\.?</u)
    // The newest whole year is the API's (2025, `BudgetAsOf`), so 2026 is marked, whatever the server's date.
    expect(html).toContain('2026 (parțial)')
  })

  test('leaving transfers out lowers the expenses card and keeps the balance whole, and the address says so', async ({ page }) => {
    await answerBrowserReads(page)
    await page.goto(CANONICAL)
    await waitForHydration(page)
    await expectKeyFigures(page, PRINCIPAL_SHOWN)

    // 921 mil. of 9,21 mld. on 51.01: a tenth of the expenses.
    const line = page.getByTestId('explainer-transfers-line')
    await expect(line).toContainText(/Cheltuielile includ 921\s*mil\.\s*RON transferuri către alte bugete \(10%\)\./u)
    await line.getByRole('button', { name: 'Exclude transferurile' }).click()

    await expect(page).toHaveURL(/[?&]transferFilter=no-transfers/u)
    await expect(line).toContainText('Soldul rămâne pe cifrele întregi.')
    // 9,21 mld. − 921 mil. = 8,289 mld.; income and income − expenses unchanged.
    await expectKeyFigures(page, [PRINCIPAL_SHOWN[0], /8,29\s*mld/u, PRINCIPAL_SHOWN[2]])
    await expect(keyFigureCards(page)).toContainText('fără transferuri')
    await expect(keyFigureCards(page)).toContainText('cu transferuri')

    await line.getByRole('button', { name: 'Include transferurile' }).click()
    await expect(page).not.toHaveURL(/transferFilter/u)
    await expectKeyFigures(page, PRINCIPAL_SHOWN)
  })

  test('at 360 px the page does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await answerBrowserReads(page)
    await page.goto(CANONICAL)
    await waitForHydration(page)
    await expectKeyFigures(page, PRINCIPAL_SHOWN)
    await membersReady(page)
    await expect(page.getByTestId('entity-group-breakdown').locator('[aria-busy="true"]')).toHaveCount(0)

    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth)
  })
})
