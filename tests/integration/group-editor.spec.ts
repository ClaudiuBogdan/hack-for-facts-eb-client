/**
 * The group editor: `/entities/group` (a new group, its draft in the address), „Modifică grupul" on a group's page, and the
 * link to it from `/public-institutions`. Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 *
 * The rule tested here and nowhere else: every sum of a group's page asks for exactly the institutions listed on the screen
 * (`expectSumsOfTheRows`), with a code that is no institution pasted before.
 *
 * Every read is answered here or from tests/fixtures/ssr-api, none by the live API (TEST-001):
 * - `answerReads` answers the browser. The figures are made up, one pair for each code, and an answer is the sum of the codes the
 *   read asked for: one code too many or too few changes the figure on the page too. A read it does not know falls through to
 *   the harness, which fails the test by name.
 * - `/entities/group` reads nothing on the server. The other pages asked of the server have recorded answers:
 *   `/public-institutions`, `/entities/4305857?year=2025` and the group of seven of `entity-group.spec.ts`. Any other group is
 *   reached by a click, so the browser reads it.
 */
import type { Locator, Page, Route } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForElementHydration, waitForHydration } from '../utils/test-helpers'

/** Income and expenses in 2026, in millions of lei. */
type Institution = { readonly name: string; readonly siruta: string | null; readonly income: number; readonly expense: number }

const CITY = '4267117'
const SECTOR_1 = '4505359'
const SECTOR_2 = '4420465'
const SECTOR_3 = '4433953'
const SECTOR_4 = '4316422'
const SECTOR_5 = '4340730'
const SECTOR_6 = '4204038'
/** On no public list, but with figures: the API adds up a code that reports even when the list does not have it. */
const UNKNOWN = '999999991'
const UNKNOWN_FIGURES = { income: 77_000, expense: 66_000 } as const

/** Names and SIRUTA codes as in `entity-group.spec.ts`. */
const BUCHAREST: Readonly<Record<string, Institution>> = {
  [CITY]: { name: 'MUNICIPIUL BUCUREȘTI', siruta: '179132', income: 4_000, expense: 3_600 },
  [SECTOR_1]: { name: 'SECTORUL 1 AL MUNICIPIULUI BUCUREȘTI', siruta: '179141', income: 910, expense: 850 },
  [SECTOR_2]: { name: 'SECTORUL 2 AL MUNICIPIULUI BUCUREȘTI', siruta: '179150', income: 820, expense: 790 },
  [SECTOR_3]: { name: 'SECTORUL 3 AL MUNICIPIULUI BUCUREȘTI', siruta: '179169', income: 1_130, expense: 1_040 },
  [SECTOR_4]: { name: 'SECTORUL 4 AL MUNICIPIULUI BUCUREȘTI', siruta: '179178', income: 740, expense: 700 },
  [SECTOR_5]: { name: 'SECTORUL 5 AL MUNICIPIULUI BUCUREȘTI', siruta: '179187', income: 530, expense: 505 },
  [SECTOR_6]: { name: 'SECTORUL 6 AL MUNICIPIULUI BUCUREȘTI', siruta: '179196', income: 680, expense: 610 },
}
/** Seven more for a list longer than a phone's screen. */
const MORE = ['4221187', '4288080', '4305857', '4354507', '4378751', '4485243', '4485391'] as const
const INSTITUTIONS: Readonly<Record<string, Institution>> = {
  ...BUCHAREST,
  ...Object.fromEntries(MORE.map((cui, index) => [cui, { name: `INSTITUȚIA ${index + 1}`, siruta: null, income: 10, expense: 10 }])),
}

const SEVEN = [SECTOR_6, CITY, SECTOR_4, SECTOR_5, SECTOR_2, SECTOR_3, SECTOR_1] as const
const SEVEN_PATH = `/entities/group/${SEVEN.join('-')}`

// ───────────────────────────────────────────────────────── browser reads ──

type Filter = { readonly entity_cuis?: readonly string[]; readonly account_category?: string; readonly report_type?: string; readonly report_period?: unknown }
type Input = { readonly seriesId: string; readonly filter: Filter }
/** `filter` is an analytics filter in a money read, a list's or a search's own in the others. */
type Variables = {
  readonly inputs?: readonly Input[]
  readonly filter?: Filter & { readonly cui?: { readonly in?: readonly string[] }; readonly name?: { readonly contains?: string } }
  readonly year?: number
  readonly q?: string
  readonly docTypes?: readonly string[]
}

/** The sums of a group's page. The map is none: it colours every locality by its own value. */
const SUMS = ['key figures', 'population', 'transfers', 'evolution by category', 'breakdown', 'members’ amounts'] as const
type Sum = (typeof SUMS)[number]
/** One filter of a money read: its codes, sorted and dashed, or null when it names none (the ranking of `/public-institutions`). */
type MoneyRead = { readonly sum: Sum; readonly cuis: string | null; readonly reportType: string | undefined; readonly years: string }

type Reads = {
  readonly money: MoneyRead[]
  /** What the main search was asked, with its kinds of result; and the shared search, asked when that one is down. */
  readonly mainSearch: string[]
  readonly sharedSearch: string[]
}

const dashed = (cuis: readonly string[]) => [...cuis].sort((a, b) => Number(a) - Number(b)).join('-')

/** The first and last year of a yearly period. */
function yearsOf(period: unknown): readonly [number, number] {
  const interval = (period as { selection?: { interval?: { start?: string; end?: string } } } | undefined)?.selection?.interval
  const start = Number(interval?.start ?? 2026)
  return [start, Number(interval?.end ?? start)]
}

/** The codes' sum in lei; every year before 2026 is 5% of the 2026 figure smaller. */
function sumOf(filter: Filter | undefined, side: 'income' | 'expense', year: number): number {
  const cuis = filter?.entity_cuis ?? Object.keys(BUCHAREST)
  const millions = cuis.reduce((sum, cui) => sum + (cui === UNKNOWN ? UNKNOWN_FIGURES : INSTITUTIONS[cui])[side], 0)
  return Math.round(millions * 1_000_000 * (1 - (2026 - year) * 0.05))
}

const sideOf = (filter: Filter | undefined) => (filter?.account_category === 'vn' ? 'income' : 'expense')

/** What a series of `executionAnalytics` is worth in a year. A tenth of the expenses are transfers, each category of the evolution a tenth too. */
function seriesValue(sum: Sum, { seriesId, filter }: Input, year: number): number | null {
  const whole = sumOf(filter, sideOf(filter), year)
  if (sum === 'transfers') return seriesId === 'currentTransfers' ? whole / 10 : seriesId === 'expenses' || seriesId === 'income' ? whole : null
  if (seriesId === 'per-capita') return whole / 1_000_000
  return sum === 'evolution by category' ? whole / 10 : whole
}

function sumAsked(inputs: readonly Input[]): Sum {
  const ids = new Set(inputs.map(({ seriesId }) => seriesId))
  if (ids.has('currentTransfers')) return 'transfers'
  if (ids.has('income') && ids.has('expense')) return 'key figures'
  return ids.has('total') ? 'population' : 'evolution by category'
}

function executionAnalytics(inputs: readonly Input[]) {
  const sum = sumAsked(inputs)
  return inputs.map((input) => {
    const [first, last] = yearsOf(input.filter.report_period)
    const years = Array.from({ length: last - first + 1 }, (_, index) => first + index)
    return {
      seriesId: input.seriesId,
      missingPeriods: [],
      xAxis: { name: 'Year', type: 'INTEGER', unit: 'year' },
      yAxis: { name: 'Amount', type: 'FLOAT', unit: input.seriesId === 'per-capita' ? 'RON/capita' : 'RON' },
      data: years.flatMap((year) => {
        const y = seriesValue(sum, input, year)
        return y === null ? [] : [{ x: String(year), y }]
      }),
    }
  })
}

const complete = <T>(nodes: readonly T[]) => ({ nodes, pageInfo: { totalCount: nodes.length, hasNextPage: false, hasPreviousPage: false } })

function aggregatedLineItems(filter: Filter | undefined) {
  const whole = sumOf(filter, sideOf(filter), yearsOf(filter?.report_period)[0])
  return complete([
    { fn_c: '65.02', fn_n: 'Învățământ', ec_c: '10.01', ec_n: 'Cheltuieli salariale în bani', amount: whole * 0.6, count: 2 },
    { fn_c: '84.02', fn_n: 'Transporturi', ec_c: '20.01', ec_n: 'Bunuri și servicii', amount: whole * 0.3, count: 2 },
    { fn_c: '84.02', fn_n: 'Transporturi', ec_c: '51.01.01', ec_n: 'Transferuri către instituții publice', amount: whole * 0.1, count: 1 },
  ])
}

function entityAnalytics(filter: Filter | undefined) {
  const [year] = yearsOf(filter?.report_period)
  return complete(
    (filter?.entity_cuis ?? Object.keys(BUCHAREST)).map((cui) => {
      const amount = sumOf({ ...filter, entity_cuis: [cui] }, sideOf(filter), year)
      return {
        entity_cui: cui,
        entity_name: INSTITUTIONS[cui]?.name ?? 'O FIRMĂ',
        entity_type: 'admin_city_hall',
        uat_id: null,
        county_code: 'B',
        county_name: 'BUCUREȘTI',
        population: 100_000,
        amount,
        total_amount: amount,
        per_capita_amount: amount / 100_000,
      }
    }),
  )
}

/** The public list's answer: only the codes it has, whatever was asked. */
const publicList = (cuis: readonly string[]) => ({
  edges: cuis
    .filter((cui) => cui in INSTITUTIONS)
    .map((cui) => ({
      node: {
        cui,
        name: INSTITUTIONS[cui].name,
        isUat: INSTITUTIONS[cui].siruta !== null,
        category: INSTITUTIONS[cui].siruta === null ? 'health_hospital' : 'uat_sector',
        territorialSirutaCode: INSTITUTIONS[cui].siruta,
        territory: { name: 'BUCUREȘTI', countyName: 'BUCUREȘTI' },
      },
    })),
})

/** The main search's answer, in the shape its strict schema asks for: a wrong one would be answered by the shared search, unseen. */
const mainSearchAnswer = (q: string, cuis: readonly string[]) => ({
  query: q,
  engine: 'meili',
  degraded: false,
  estimatedTotalHits: cuis.length,
  facets: [],
  hits: cuis.map((cui, index) => ({
    id: `organization::${cui}`,
    docType: 'organization',
    title: INSTITUTIONS[cui]?.name ?? 'O FIRMĂ',
    snippet: null,
    score: 1 - index / 10,
    docId: null,
    docKey: null,
    subtitle: null,
    countyName: null,
    url: null,
    cuis: [cui],
    identifiers: [cui],
    roles: [],
    isActive: true,
    isUat: null,
    entityTags: [],
    ngoRegistryNumber: null,
    ngoRegistryStatus: null,
    company: null,
  })),
  generation: null,
  companyScope: null,
  companyContribution: 'UNAVAILABLE',
  companyContributionReason: 'registry_not_published',
  continuation: { candidatesReturned: cuis.length, nextOffset: null },
})

/** The map's values, a CSV of SIRUTA code × series, and its population: the six sectors'. */
type MapBody = { readonly granularity?: string; readonly series?: readonly { readonly id: string; readonly filter?: Filter }[] }
const SECTORS = [SECTOR_1, SECTOR_2, SECTOR_3, SECTOR_4, SECTOR_5, SECTOR_6].map((cui) => ({ cui, siruta: INSTITUTIONS[cui].siruta ?? '' }))
function groupedSeries({ granularity, series = [] }: MapBody) {
  const rows = SECTORS.map(({ cui, siruta }) => [siruta, ...series.map(() => sumOf({ entity_cuis: [cui] }, 'expense', 2026))].join(','))
  return {
    ok: true,
    data: {
      manifest: {
        generated_at: '2026-12-23T00:00:00Z',
        format: 'wide_matrix_v1',
        granularity,
        series: series.map(({ id }) => ({ series_id: id, unit: 'RON', defined_value_count: rows.length })),
      },
      payload: { mime: 'text/csv', compression: 'none', data: [['siruta_code', ...series.map(({ id }) => id)].join(','), ...rows].join('\n') },
      warnings: [],
    },
  }
}
const mapPopulation = (year: number) =>
  SECTORS.map(({ siruta }, index) => ({
    territoryCode: siruta,
    territoryId: 9000 + index,
    year,
    population: '100000',
    metadata: { sourceYearMin: year, sourceYearMax: year, maxCarryAge: 0, carriedCount: 0, provisionalCount: 0, sourceUrl: null },
  }))

type Answers = {
  /** What the main search finds, in its order; `down` when it cannot answer. */
  readonly found?: readonly string[] | 'down'
  /** While true neither search answers: neither the main one nor the shared one in its place. */
  readonly noSearch?: () => boolean
  /** The public list answers only once this has passed. */
  readonly listAfter?: Promise<void>
}

/** Answers the browser's reads and keeps what they asked. Registered after the harness's route, so it runs first. */
async function answerReads(page: Page, { found = [], noSearch = () => false, listAfter }: Answers = {}): Promise<Reads> {
  const reads: Reads = { money: [], mainSearch: [], sharedSearch: [] }
  const keep = (sum: Sum, filter: Filter | undefined) =>
    reads.money.push({ sum, cuis: filter?.entity_cuis ? dashed(filter.entity_cuis) : null, reportType: filter?.report_type, years: yearsOf(filter?.report_period).join('–') })

  await page.route('**/api/v1/advanced-map-analytics/grouped-series', (route: Route) =>
    route.request().method() === 'POST' ? route.fulfill({ json: groupedSeries(route.request().postDataJSON() as MapBody) }) : route.fallback(),
  )
  await page.route('**/graphql', async (route: Route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const { query = '', variables = {} } = (route.request().postDataJSON() ?? {}) as { readonly query?: string; readonly variables?: Variables }
    const answer = (data: unknown) => route.fulfill({ json: { data } })
    const searchDown = () => route.fulfill({ status: 503, json: { errors: [{ message: 'The search is down.' }] } })
    switch (/\bquery\s+(\w+)/u.exec(query)?.[1]) {
      case 'GetExecutionLineItemsAnalytics': {
        const inputs = variables.inputs ?? []
        for (const { filter } of inputs) keep(sumAsked(inputs), filter)
        return answer({ executionAnalytics: executionAnalytics(inputs) })
      }
      case 'AggregatedLineItems':
        keep('breakdown', variables.filter)
        return answer({ aggregatedLineItems: aggregatedLineItems(variables.filter) })
      case 'EntityAnalytics':
        keep('members’ amounts', variables.filter)
        return answer({ entityAnalytics: entityAnalytics(variables.filter) })
      case 'EntityGroupIdentity':
        await listAfter
        return answer({ referencePublicEntities: publicList(variables.filter?.cui?.in ?? []) })
      case 'SearchEntities':
        reads.mainSearch.push(`${variables.q ?? ''} (${(variables.docTypes ?? []).join()})`)
        if (found === 'down' || noSearch()) return searchDown()
        return answer({ searchEntities: mainSearchAnswer(variables.q ?? '', found) })
      case 'EntitySearch': {
        const term = variables.filter?.name?.contains ?? ''
        reads.sharedSearch.push(term)
        if (noSearch()) return searchDown()
        const edges = Object.entries(INSTITUTIONS)
          .filter(([, { name }]) => name.toLowerCase().includes(term.toLowerCase()))
          .map(([cui, { name }]) => ({ node: { cui, name, entity_type: 'admin_city_hall', is_uat: true, uat: { name: 'BUCUREȘTI', county_name: 'BUCUREȘTI' } } }))
        return answer({ referencePublicEntities: { edges } })
      }
      case 'MapPopulation':
        return answer({ mapAnnualPopulation: mapPopulation(variables.year ?? 2026) })
      default:
        return route.fallback()
    }
  })
  return reads
}

// ──────────────────────────────────────────────────────────────── helpers ──

/**
 * The editor's parts, on its page or in the window. While the results are open they alone have roles (Base UI hides the rest):
 * `behindResults` finds the group all the same, for a check of what the reader sees beside them.
 */
const editorIn = (scope: Page | Locator, { behindResults = false }: { readonly behindResults?: boolean } = {}) => {
  const group = scope.getByRole('region', { name: 'Instituțiile din grup', includeHidden: behindResults })
  // A group of under two also has a place to fill for each one missing.
  const rows = group.getByRole('listitem', { includeHidden: behindResults }).filter({ hasText: /\d{7}/u })
  return {
    field: scope.getByRole('combobox', { name: 'Caută după nume sau CUI' }),
    name: scope.getByRole('textbox', { name: 'Numele grupului (opțional)' }),
    group,
    rows,
    /** The codes of the rows, newest first. */
    codes: () => rows.getByText(/^\d+$/u).allTextContents(),
    remove: (cui: string) => rows.filter({ hasText: cui }).getByRole('button', { name: /^Scoate / }),
    toFill: group.getByRole('button', { name: /^Alege (?:prima|a doua) instituție$/u }),
  }
}

/** A paste as the browser sends it, without the system's clipboard (a headless browser may not read it). */
const paste = (field: Locator, text: string) =>
  field.evaluate((element, pasted) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', pasted)
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  }, text)

const addressOf = (page: Page) => {
  const { pathname, searchParams } = new URL(page.url())
  return { pathname, ...Object.fromEntries(searchParams) }
}

const expectAddress = (page: Page, expected: Readonly<Record<string, string>>) => expect.poll(() => addressOf(page)).toEqual(expected)

const actionOn = (page: Page) => page.getByRole('link', { name: 'Vezi bugetul grupului' })

/** The codes of the institutions a group's page lists, sorted and dashed as a read's. */
const codesOnGroupPage = async (page: Page) => {
  const links = page.getByTestId('entity-group-members').getByRole('listitem').getByRole('link')
  const addresses = await links.evaluateAll((elements) => elements.map((element) => element.getAttribute('href')))
  return dashed(addresses.map((href) => /^\/entities\/(\d+)\?/u.exec(href ?? '')?.[1] ?? `no code in ${href}`))
}

/**
 * The page lists `listed` and every sum read since `from` asks for exactly those. Waits for one read of each of `sums`: a sum
 * that was never read would prove nothing.
 */
async function expectSumsOfTheRows(
  page: Page,
  reads: Reads,
  { from, listed, sums = SUMS }: { readonly from: number; readonly listed: readonly string[]; readonly sums?: readonly Sum[] },
) {
  await expect.poll(() => codesOnGroupPage(page), { message: 'the institutions on the page', timeout: 15_000 }).toBe(dashed(listed))
  await expect.poll(() => sums.filter((sum) => !reads.money.slice(from).some((read) => read.sum === sum)), { message: 'sums not read yet', timeout: 15_000 }).toEqual([])
  // The rows' amounts and the breakdown have come: nothing of the first view is still on its way.
  await expect(page.getByTestId('entity-group-members').getByRole('listitem').first()).toContainText('%')
  await expect(page.getByTestId('entity-group-breakdown').locator('[aria-busy="true"]')).toHaveCount(0)
  const rows = await codesOnGroupPage(page)
  expect(reads.money.slice(from).filter((read) => read.cuis !== rows), `sums that do not ask for the institutions on the page (${rows})`).toEqual([])
}

/** The three key-figure cards, in order: income, expenses, income − expenses. */
async function expectKeyFigures(page: Page, shown: readonly RegExp[]) {
  const values = page.locator('section').filter({ has: page.getByText('Venituri - Cheltuieli', { exact: true }) }).first().locator('p.font-bold')
  await expect(values).toHaveCount(shown.length)
  for (const [index, pattern] of shown.entries()) await expect(values.nth(index)).toHaveText(pattern)
}

// ────────────────────────────────────────────────────────────────── tests ──

test.describe('Group editor, a new group', () => {
  test('from /public-institutions to the budget of the institutions chosen: search, paste, remove, name, reload, clear and put back', async ({ page }) => {
    const reads = await answerReads(page, { found: [SECTOR_1, UNKNOWN, CITY] })
    await page.goto('/public-institutions')
    // Only the link: the page's breakdown stays a skeleton until the reader scrolls to it.
    const create = page.getByRole('link', { name: 'Creează un grup' })
    await waitForElementHydration(create)
    await create.click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grup nou de instituții')
    await expectAddress(page, { pathname: '/entities/group' })
    const { field, group, rows, codes, name, remove, toFill } = editorIn(page)
    await expect(toFill).toHaveText(['Alege prima instituție', 'Alege a doua instituție'])
    await expect(group).toContainText('Un grup are cel puțin două instituții.')
    await expect(page.getByRole('button', { name: 'Vezi bugetul grupului' })).toBeDisabled()

    // Three found, two of them on the public list: only those can be added. Enter takes the first.
    await field.fill('primaria sectorului 1')
    const results = page.getByRole('option')
    await expect(results).toHaveCount(2)
    await expect(results.first()).toContainText(SECTOR_1)
    await expect(results.last()).toContainText(CITY)
    await field.press('Enter')
    await expect.poll(editorIn(page, { behindResults: true }).codes).toEqual([SECTOR_1])
    await expect(field).toBeFocused()
    await expectAddress(page, { pathname: '/entities/group', cuis: SECTOR_1 })

    // The text is selected: the next one takes its place. The main search was asked, for institutions alone; the shared one was not.
    await page.keyboard.type('sectorul 1 bucuresti')
    await expect(field).toHaveValue('sectorul 1 bucuresti')
    // Until it is asked, the results on the screen are the last search's.
    await expect.poll(() => reads.mainSearch.at(-1)).toBe('sectorul 1 bucuresti (organization)')
    expect(reads.mainSearch[0]).toBe('primaria sectorului 1 (organization)')
    expect(reads.sharedSearch).toEqual([])
    // Found again, it is marked as chosen.
    await expect(results).toHaveCount(2)
    await expect(results.first()).toHaveAttribute('aria-selected', 'true')
    await expect(results.last()).toHaveAttribute('aria-selected', 'false')
    await field.press('Escape')
    await expect(results).toHaveCount(0)
    await expect(toFill).toHaveText(['Alege a doua instituție'])

    await paste(field, `Sectorul 6: ${SECTOR_6}\nSectorul 2: ${SECTOR_2}\n${UNKNOWN}`)
    const leftOut = page.getByRole('status').filter({ hasText: `1 cod nu este o instituție publică cunoscută și a fost lăsat deoparte: ${UNKNOWN}` })
    await expect(leftOut).toBeVisible()
    await expect.poll(codes).toEqual([SECTOR_6, SECTOR_2, SECTOR_1])
    // The address was written before the list answered: it holds the unknown code until the next change. The action never does.
    await expectAddress(page, { pathname: '/entities/group', cuis: dashed([SECTOR_6, SECTOR_2, SECTOR_1, UNKNOWN]) })
    await expect(actionOn(page)).toHaveAttribute('href', `/entities/group/${dashed([SECTOR_6, SECTOR_2, SECTOR_1])}`)

    await remove(SECTOR_2).click()
    await expect.poll(codes).toEqual([SECTOR_6, SECTOR_1])
    await expectAddress(page, { pathname: '/entities/group', cuis: dashed([SECTOR_6, SECTOR_1]) })
    await name.fill('Nord și vest')
    const draft = { pathname: '/entities/group', cuis: dashed([SECTOR_6, SECTOR_1]), name: 'Nord și vest' }
    await expectAddress(page, draft)

    await page.reload()
    await waitForHydration(page)
    await expect.poll(codes).toEqual([SECTOR_6, SECTOR_1])
    await expect(rows.first()).toContainText('Sectorul 6 al Municipiului București')
    await expect(name).toHaveValue('Nord și vest')
    await expect(leftOut).toHaveCount(0)
    expect(addressOf(page)).toEqual(draft)

    // „Șterge tot" is taken back in place, and the address follows both.
    await group.getByRole('button', { name: 'Șterge tot' }).click()
    await expect(rows).toHaveCount(0)
    await expect(group).toContainText('Am șters tot.')
    await expectAddress(page, { pathname: '/entities/group', name: 'Nord și vest' })
    const putBack = group.getByRole('button', { name: 'Pune-le înapoi' })
    await expect(putBack).toBeFocused()
    await putBack.click()
    await expect.poll(codes).toEqual([SECTOR_6, SECTOR_1])
    await expect(group).toBeFocused()
    await expectAddress(page, draft)

    // Until here no figure was read for any institution; from here every one is for the two on the screen.
    expect(reads.money.filter((read) => read.cuis !== null)).toEqual([])
    const from = reads.money.length
    await actionOn(page).click()
    await expectAddress(page, { pathname: `/entities/group/${dashed([SECTOR_6, SECTOR_1])}`, name: 'Nord și vest' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nord și vest')
    await expectSumsOfTheRows(page, reads, { from, listed: [SECTOR_6, SECTOR_1] })
    // 680 + 910 and 610 + 850 mil.
    await expectKeyFigures(page, [/1,59\s*mld/u, /1,46\s*mld/u, /130\s*mil/u])
  })

  test('the group asked for before the codes were checked: the unknown one is named and stays out of every sum', async ({ page }) => {
    let listAnswers = () => {}
    const reads = await answerReads(page, { listAfter: new Promise((resolve) => (listAnswers = resolve)) })
    await page.goto('/entities/group')
    await waitForHydration(page)
    const { field, codes } = editorIn(page)
    await paste(field, `${SECTOR_3} ${SECTOR_4} ${UNKNOWN}`)
    await expect.poll(codes).toEqual([SECTOR_3, SECTOR_4, UNKNOWN])

    await actionOn(page).click()
    await expectAddress(page, { pathname: `/entities/group/${dashed([SECTOR_3, SECTOR_4, UNKNOWN])}` })
    listAnswers()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grup de 2 instituții publice')
    await expect(page.getByRole('status').filter({ hasText: `lăsat deoparte: ${UNKNOWN}` })).toBeVisible()
    await expectSumsOfTheRows(page, reads, { from: 0, listed: [SECTOR_3, SECTOR_4] })
    // 1.130 + 740 and 1.040 + 700 mil.
    await expectKeyFigures(page, [/1,87\s*mld/u, /1,74\s*mld/u, /130\s*mil/u])
  })

  test('two chosen from one search: the results stay open, the group grows beside them, and a chosen one pressed again goes out', async ({ page }) => {
    const reads = await answerReads(page, { found: [SECTOR_1, SECTOR_2, SECTOR_3] })
    await page.goto('/entities/group')
    await waitForHydration(page)
    const { field, group, codes } = editorIn(page, { behindResults: true })
    const results = page.getByRole('option')
    const chosen = page.getByRole('option', { selected: true })
    await field.fill('sectorul')
    await expect(results).toHaveCount(3)
    await expect(chosen).toHaveCount(0)

    await results.nth(0).click()
    await expect.poll(codes).toEqual([SECTOR_1])
    await expect(chosen).toContainText([SECTOR_1])
    await results.nth(2).click()
    await expect.poll(codes).toEqual([SECTOR_3, SECTOR_1])
    await expect(chosen).toContainText([SECTOR_1, SECTOR_3])
    await expect(results).toHaveCount(3)
    await expect(field).toBeFocused()
    // Beside, not under them.
    const [resultsBox, groupBox] = [await page.getByRole('listbox').boundingBox(), await group.boundingBox()]
    if (resultsBox === null || groupBox === null) throw new Error('The results or the group are not on the screen.')
    expect(resultsBox.x + resultsBox.width).toBeLessThanOrEqual(groupBox.x)

    await results.nth(0).click()
    await expect.poll(codes).toEqual([SECTOR_3])
    await expect(chosen).toContainText([SECTOR_3])
    await expect(results).toHaveCount(3)
    await expectAddress(page, { pathname: '/entities/group', cuis: SECTOR_3 })
    // One search for all of it.
    expect(reads.mainSearch).toEqual(['sectorul (organization)'])

    await field.press('Escape')
    await expect(results).toHaveCount(0)
    await expect(field).toHaveValue('sectorul')
    await expect(editorIn(page).toFill).toHaveText(['Alege a doua instituție'])
  })

  test('the main search down: the shared search answers in its place', async ({ page }) => {
    const reads = await answerReads(page, { found: 'down' })
    await page.goto('/entities/group')
    await waitForHydration(page)
    const { field, codes } = editorIn(page, { behindResults: true })
    await field.fill('sectorul 4')
    await expect(page.getByRole('option')).toHaveCount(1)
    await expect(page.getByRole('option')).toContainText(SECTOR_4)
    await field.press('Enter')
    await expect.poll(codes).toEqual([SECTOR_4])
    expect(reads.mainSearch).toEqual(['sectorul 4 (organization)'])
    expect(reads.sharedSearch).toEqual(['sectorul 4'])
  })

  test('a search nobody answered is asked again by a press on „Încearcă din nou", never by itself, and the reader goes on in the field', async ({ page }) => {
    let down = true
    const reads = await answerReads(page, { found: [SECTOR_4], noSearch: () => down })
    await page.goto('/entities/group')
    await waitForHydration(page)
    const { field, codes } = editorIn(page, { behindResults: true })
    const again = page.getByRole('button', { name: 'Încearcă din nou' })
    await field.fill('sectorul 4')
    await expect(page.locator('span').filter({ hasText: /^Căutarea nu a răspuns\.$/u })).toBeVisible()
    await expect(again).toBeVisible()
    expect([reads.mainSearch, reads.sharedSearch]).toEqual([['sectorul 4 (organization)'], ['sectorul 4']])

    down = false
    await again.click()
    await expect(page.getByRole('option')).toHaveCount(1)
    await expect(page.getByRole('option')).toContainText(SECTOR_4)
    await expect(again).toHaveCount(0)
    await expect(field).toBeFocused()
    // One more search, for the press.
    expect([reads.mainSearch, reads.sharedSearch]).toEqual([['sectorul 4 (organization)', 'sectorul 4 (organization)'], ['sectorul 4']])
    await field.press('Enter')
    await expect.poll(codes).toEqual([SECTOR_4])
  })

  test('an address with no code in it opens the page empty, with no error', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(`page error: ${error.message}`))
    await answerReads(page)
    const response = await page.goto('/entities/group?cuis=abc')
    expect(response?.status()).toBe(200)
    await waitForHydration(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grup nou de instituții')
    const { rows, toFill } = editorIn(page)
    await expect(toFill).toHaveCount(2)
    await expect(rows).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Vezi bugetul grupului' })).toBeDisabled()
    expect(errors).toEqual([])
  })
})

test.describe('Group editor, a group changed on its page', () => {
  test('„Renunță" changes nothing; „Arată grupul" keeps the year and the rest of the address; Back returns', async ({ page }) => {
    const reads = await answerReads(page)
    const view = { year: '2024', report_type: 'DETAILED', transferFilter: 'no-transfers' }
    await page.goto(`${SEVEN_PATH}?${new URLSearchParams(view).toString()}`)
    await waitForHydration(page)
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toHaveText('Grup de 7 instituții publice')
    // The server read the key figures.
    await expectSumsOfTheRows(page, reads, { from: 0, listed: SEVEN, sums: SUMS.filter((sum) => sum !== 'key figures') })

    const open = page.getByRole('button', { name: 'Modifică grupul' })
    const dialog = page.getByRole('dialog', { name: 'Modifică grupul' })
    const { field, name, codes, remove } = editorIn(dialog)
    const show = dialog.getByRole('button', { name: 'Arată grupul' })
    await open.click()
    await expect.poll(async () => dashed(await codes())).toBe(dashed(SEVEN))
    await expect(show).toBeDisabled()
    await remove(CITY).click()
    await name.fill('Fără primărie')
    await expect(show).toBeEnabled()
    await dialog.getByRole('button', { name: 'Renunță' }).click()
    await page.getByRole('alertdialog', { name: 'Renunți la modificări?' }).getByRole('button', { name: 'Renunță la ele' }).click()
    await expect(dialog).toHaveCount(0)
    expect(addressOf(page)).toEqual({ pathname: SEVEN_PATH, ...view })
    await expect(title).toHaveText('Grup de 7 instituții publice')
    await expect(open).toBeFocused()

    // Opened again, it starts from the group on the page.
    await open.click()
    await expect.poll(async () => dashed(await codes())).toBe(dashed(SEVEN))
    await expect(name).toHaveValue('')
    await remove(SECTOR_2).click()
    await remove(SECTOR_3).click()
    // One of the two comes back, with a code that is no institution: applied right after, the draft still holds it.
    await paste(field, `${SECTOR_3}, ${UNKNOWN}`)
    await expect(dialog.getByRole('status').filter({ hasText: `lăsat deoparte: ${UNKNOWN}` })).toBeVisible()
    const six = SEVEN.filter((cui) => cui !== SECTOR_2)
    await expect.poll(async () => dashed(await codes())).toBe(dashed(six))
    // Changing the draft read no sum: all are the group's on the page.
    expect(reads.money.filter((read) => read.cuis !== dashed(SEVEN))).toEqual([])

    const from = reads.money.length
    await show.click()
    await expectAddress(page, { pathname: `/entities/group/${dashed(six)}`, ...view })
    await expect(dialog).toHaveCount(0)
    await expect(title).toHaveText('Grup de 6 instituții publice')
    await expectSumsOfTheRows(page, reads, { from, listed: six })
    expect(reads.money.filter((read) => read.reportType !== 'DETAILED')).toEqual([])
    // Income 7.990 mil. in 2026 and 90% of it in 2024; expenses 7.305 the same way, less the tenth that are transfers; the balance on the whole figures.
    await expectKeyFigures(page, [/7,19\s*mld/u, /5,92\s*mld/u, /616,5\s*mil/u])

    const beforeBack = reads.money.length
    await page.goBack()
    await expectAddress(page, { pathname: SEVEN_PATH, ...view })
    await expect(title).toHaveText('Grup de 7 instituții publice')
    // Read before: a sum may come from the cache, and one read again is for the seven.
    await expectSumsOfTheRows(page, reads, { from: beforeBack, listed: SEVEN, sums: [] })
    // From the first view to the last, no sum of any other list.
    expect(reads.money.filter((read) => read.cuis !== dashed(SEVEN) && read.cuis !== dashed(six))).toEqual([])
  })

  test('a changed window asks before it is left, by Escape and by Back: the reader goes on editing, or gives the changes up', async ({ page }) => {
    await answerReads(page)
    await page.goto(SEVEN_PATH)
    await waitForHydration(page)
    const title = page.getByRole('heading', { level: 1 })
    const open = page.getByRole('button', { name: 'Modifică grupul' })
    const dialog = page.getByRole('dialog', { name: 'Modifică grupul' })
    const { name, codes, remove } = editorIn(dialog)
    const question = page.getByRole('alertdialog', { name: 'Renunți la modificări?' })
    const stay = question.getByRole('button', { name: 'Continuă modificarea' })

    // A step of the app's own to go back from. „Arată grupul" asks nothing.
    await open.click()
    await remove(CITY).click()
    await dialog.getByRole('button', { name: 'Arată grupul' }).click()
    const six = SEVEN.filter((cui) => cui !== CITY)
    const sixPath = `/entities/group/${dashed(six)}`
    await expectAddress(page, { pathname: sixPath })
    await expect(title).toHaveText('Grup de 6 instituții publice')
    await expect(dialog).toHaveCount(0)
    await expect(question).toHaveCount(0)

    await open.click()
    await remove(SECTOR_2).click()
    await name.fill('Fără doi')
    const five = six.filter((cui) => cui !== SECTOR_2)
    for (const leave of [() => page.keyboard.press('Escape'), () => page.evaluate(() => window.history.back())]) {
      await leave()
      await expect(question).toContainText('Grupul rămâne cum era.')
      await expect(stay).toBeFocused()
      await stay.click()
      await expect(question).toHaveCount(0)
      await expectAddress(page, { pathname: sixPath })
      await expect(name).toHaveValue('Fără doi')
      await expect(name).toBeFocused()
      expect(dashed(await codes())).toBe(dashed(five))
      // The page behind an open window has no roles: found by its tag.
      await expect(page.locator('h1')).toHaveText('Grup de 6 instituții publice')
    }

    await page.evaluate(() => window.history.back())
    await question.getByRole('button', { name: 'Renunță la ele' }).click()
    await expectAddress(page, { pathname: SEVEN_PATH })
    await expect(title).toHaveText('Grup de 7 instituții publice')
    await expect(dialog).toHaveCount(0)
    await expect(open).toBeFocused()
    // The group left behind is as it was.
    await page.goForward()
    await expectAddress(page, { pathname: sixPath })
    await expect(title).toHaveText('Grup de 6 instituții publice')
    await expect(dialog).toHaveCount(0)
  })

  test('the page stays while the classification names load, and a text typed in the window at once arrives whole', async ({ page }) => {
    await answerReads(page, { found: [SECTOR_1] })
    let letNamesGo = () => {}
    const namesMayGo = new Promise<void>((resolve) => (letNamesGo = resolve))
    const namesAsked = new Set<string>()
    await page.route(/\/(?:functional|economic)-classifications-general-[^/]*$/u, async (route) => {
      namesAsked.add(route.request().url())
      await namesMayGo
      await route.fallback()
    })
    await page.goto(SEVEN_PATH)
    await waitForHydration(page)
    // The breakdown's rows have come and need the names of their codes.
    await expect.poll(() => namesAsked.size, { message: 'the lists of names asked for', timeout: 15_000 }).toBe(2)
    const title = page.locator('h1')
    const open = page.getByRole('button', { name: 'Modifică grupul', includeHidden: true })
    // React may keep the part that waits in the page, hidden, beside what stands in for it.
    const breakdown = page.getByTestId('entity-group-breakdown').filter({ visible: true })
    const expectOnlyTheBreakdownWaits = async () => {
      await expect(title).toBeVisible()
      await expect(open).toBeVisible()
      await expect(page.getByTestId('entity-group-members')).toBeVisible()
      await expect(breakdown).toContainText('Distribuția cheltuielilor')
      await expect(breakdown.locator('[aria-busy="true"]')).toBeVisible()
    }
    await expectOnlyTheBreakdownWaits()

    await open.click()
    const { field } = editorIn(page.getByRole('dialog', { name: 'Modifică grupul' }))
    await expect(field).toBeFocused()
    await page.keyboard.type('sectorul 1')
    await expect(field).toHaveValue('sectorul 1')
    await expect(page.getByRole('option')).toHaveCount(1)
    await expectOnlyTheBreakdownWaits()

    letNamesGo()
    await expect(breakdown.locator('[aria-busy="true"]')).toHaveCount(0)
    await expect(breakdown).toContainText('Învățământ')
    await expect(field).toHaveValue('sectorul 1')
  })

  test('Escape in the window closes the results, then empties the search, then leaves: a changed group asks first, one as it was does not', async ({ page }) => {
    const reads = await answerReads(page, { found: [SECTOR_1, SECTOR_2] })
    await page.goto(SEVEN_PATH)
    await waitForHydration(page)
    // The page behind has loaded.
    await expectSumsOfTheRows(page, reads, { from: 0, listed: SEVEN, sums: SUMS.filter((sum) => sum !== 'key figures') })
    const open = page.getByRole('button', { name: 'Modifică grupul' })
    const dialog = page.getByRole('dialog', { name: 'Modifică grupul' })
    const { field } = editorIn(dialog)
    const { codes } = editorIn(dialog, { behindResults: true })
    const results = dialog.getByRole('option')
    const question = page.getByRole('alertdialog', { name: 'Renunți la modificări?' })
    await open.click()
    await expect(field).toBeFocused()

    /** Searches, presses Sector 1's row, then goes down the ladder to the empty field. Nothing on the way leaves the window nor asks. */
    const pressSector1AndEscapeTwice = async (listed: readonly string[]) => {
      await field.fill('sectorul')
      await expect(results).toHaveCount(2)
      await results.filter({ hasText: SECTOR_1 }).click()
      await expect.poll(async () => dashed(await codes())).toBe(dashed(listed))
      await expect(results).toHaveCount(2)

      await page.keyboard.press('Escape')
      await expect(results).toHaveCount(0)
      await expect(field).toHaveValue('sectorul')
      await expect(field).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(field).toHaveValue('')
      await expect(field).toBeFocused()
      await expect(question).toHaveCount(0)
      await expect(dialog).toBeVisible()
    }

    const six = SEVEN.filter((cui) => cui !== SECTOR_1)
    await pressSector1AndEscapeTwice(six)
    await page.keyboard.press('Escape')
    await question.getByRole('button', { name: 'Continuă modificarea' }).click()
    await expect(question).toHaveCount(0)
    await expect(field).toBeFocused()
    expect(dashed(await codes())).toBe(dashed(six))

    // Back in, the group is as it was: the third Escape asks nothing.
    await pressSector1AndEscapeTwice(SEVEN)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(question).toHaveCount(0)
    await expect(open).toBeFocused()
    expect(addressOf(page)).toEqual({ pathname: SEVEN_PATH })
  })
})

test.describe('Group editor, as the server sends it', () => {
  /** Without the marks React leaves between two pieces of text. */
  const documentOf = async (page: Page, path: string) => {
    const response = await page.request.get(path)
    const html = (await response.text()).replaceAll('<!-- -->', '')
    return { status: response.status(), path: new URL(response.url()).pathname, html, title: /<title[^>]*>([^<]*)<\/title>/u.exec(html)?.[1] }
  }
  const TITLE = 'Grup nou de instituții — Transparenta.eu'

  for (const { what, search, has } of [
    {
      what: 'a draft',
      search: `?cuis=${SECTOR_6}-${SECTOR_1}&name=Zona`,
      has: [`>${SECTOR_6}<`, `>${SECTOR_1}<`, 'value="Zona"', `href="/entities/group/${SECTOR_6}-${SECTOR_1}?name=Zona"`],
    },
    { what: 'an address with no code in it', search: '?cuis=abc', has: ['>Alege prima instituție<', '>Alege a doua instituție<'] },
  ]) {
    test(`${what} is in the page, kept out of the index, with one canonical that leaves it out`, async ({ page }) => {
      const { status, title, html } = await documentOf(page, `/entities/group${search}`)
      expect(status).toBe(200)
      expect(title).toBe(TITLE)
      expect(html).toMatch(/<meta[^>]*name="robots"[^>]*content="noindex,follow"/u)
      const canonicals = html.match(/<link[^>]*rel="canonical"[^>]*>/gu) ?? []
      expect(canonicals).toHaveLength(1)
      expect(canonicals[0]).toMatch(/href="[^"?]*\/entities\/group"/u)
      for (const text of has) expect(html).toContain(text)
    })
  }

  test('takes no other page’s address: an institution and a group open as before', async ({ page }) => {
    expect(await documentOf(page, '/entities/group/')).toMatchObject({ status: 200, path: '/entities/group', title: TITLE })
    const institution = await documentOf(page, '/entities/4305857?year=2025')
    expect(institution).toMatchObject({ status: 200, path: '/entities/4305857' })
    expect(institution.title).toMatch(/Cluj-Napoca/u)
    expect(await documentOf(page, SEVEN_PATH)).toMatchObject({ status: 200, path: SEVEN_PATH, title: 'Grup de 7 instituții publice — Transparenta.eu' })
  })
})

test.describe('Group editor on a phone', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })

  test('the results cover the group and say how many are in it; „Gata" returns to it', async ({ page }) => {
    await answerReads(page, { found: [SECTOR_1, SECTOR_2] })
    await page.goto('/entities/group')
    await waitForHydration(page)
    const { field, group, rows, codes } = editorIn(page)
    const results = page.getByRole('option')
    await field.tap()
    await field.fill('sectorul')
    await expect(results).toHaveCount(2)
    await expect(page.getByText('Nicio instituție în grup')).toBeVisible()
    await results.nth(0).tap()
    await expect(page.getByText('1 instituție în grup')).toBeVisible()
    await results.nth(1).tap()
    await expect(page.getByText('2 instituții în grup')).toBeVisible()
    await expect(results).toHaveCount(2)

    await page.getByRole('button', { name: 'Gata' }).tap()
    await expect(results).toHaveCount(0)
    // The keyboard goes with the focus.
    await expect(field).not.toBeFocused()
    await expect(group).toBeFocused()
    await expect.poll(codes).toEqual([SECTOR_2, SECTOR_1])
    await expect(rows.first()).toBeInViewport()
    await expect(page.getByRole('link', { name: 'Vezi bugetul' })).toBeInViewport()
  })

  test('a list pasted in the window while the results are open closes them, and the code left out of it is seen', async ({ page }) => {
    await answerReads(page, { found: [SECTOR_1, SECTOR_2] })
    await page.goto(SEVEN_PATH)
    await waitForHydration(page)
    await page.getByRole('button', { name: 'Modifică grupul' }).tap()
    const dialog = page.getByRole('dialog', { name: 'Modifică grupul' })
    const { field, rows } = editorIn(dialog)
    await field.tap()
    await field.fill('sectorul')
    await expect(dialog.getByRole('option')).toHaveCount(2)

    await paste(field, `${MORE[0]}, ${UNKNOWN}`)

    await expect(dialog.getByRole('option')).toHaveCount(0)
    await expect(field).toHaveValue('')
    await expect(field).toBeFocused()
    const leftOut = dialog.getByRole('status').filter({ hasText: `lăsat deoparte: ${UNKNOWN}` })
    await expect(leftOut).toBeInViewport()
    // Seen, not only there: nothing stands over it.
    const uncovered = () =>
      leftOut.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(left + width / 2, top + height / 2))
      })
    await expect.poll(uncovered).toBe(true)
    await expect(rows).toHaveCount(8)
  })

  test('three taps in one place low on the screen take out three rows one after another', async ({ page }) => {
    await answerReads(page)
    await page.goto(`/entities/group?cuis=${dashed(Object.keys(INSTITUTIONS))}`)
    await waitForHydration(page)
    const { group, rows, codes } = editorIn(page)
    await expect(rows).toHaveCount(14)
    await expect(group.getByText('Instituția 7')).toBeVisible()
    const before = await codes()
    await group.evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }))

    // The lowest ✕ clear of the bar at the bottom: the one after it is under the bar, where taking the focus could scroll the page.
    const at = await rows.getByRole('button').evaluateAll((buttons) => {
      const clear = buttons.flatMap((button, index) => {
        const box = button.getBoundingClientRect()
        const seen = [box.top + 2, box.bottom - 2].every((y) => button.contains(document.elementFromPoint(box.left + box.width / 2, y)))
        return seen ? [{ index, x: box.left + box.width / 2, y: box.top + box.height / 2 }] : []
      })
      return clear.at(-1)
    })
    if (at === undefined) throw new Error('No ✕ is on the screen.')
    expect(at.index + 3).toBeLessThan(before.length)

    const removed: string[] = []
    for (let tap = 1; tap <= 3; tap += 1) {
      const listed = await codes()
      await page.touchscreen.tap(at.x, at.y)
      await expect(rows).toHaveCount(before.length - tap)
      const left = await codes()
      removed.push(...listed.filter((cui) => !left.includes(cui)))
    }
    expect(removed).toEqual(before.slice(at.index, at.index + 3))
    await expectAddress(page, { pathname: '/entities/group', cuis: dashed(before.filter((cui) => !removed.includes(cui))) })
  })
})
