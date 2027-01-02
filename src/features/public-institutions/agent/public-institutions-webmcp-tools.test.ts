import { describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { entityRankingFilter, fetchEntityAnalytics } from '@/lib/api/entity-analytics'
import { defaultEntityAnalyticsFilter, entityAnalyticsSearchSchema, resolveEntityAnalyticsFilter } from '@/lib/entity-analytics-query'
import { prepareFilterForServer } from '@/lib/filterUtils'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import type { AnalyticsFilterType } from '@/schemas/charts'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'
import { rankingQueryOptions } from '../api/public-institutions-queries'
import { DETAILED_REPORT, PRINCIPAL_REPORT, SECONDARY_REPORT, selectionOf, yearPeriod, type Preferences, type Selection } from '../lib/public-institutions-selection'
import { buildPublicInstitutionsWebMcpTools, ROW_LIMIT, type PublicInstitutionsToolsPage } from './public-institutions-webmcp-tools'

/** What the rule is told is a personal code: no valid one is written here (repository rule). */
const PERSONAL = '1234567890123'
vi.mock('@/lib/privacy/cnp', async (importOriginal) => ({ ...(await importOriginal<object>()), holdsValidCnp: (text: string) => text.includes(PERSONAL) }))

vi.mock('@/lib/api/entity-analytics', async (importOriginal) => ({ ...(await importOriginal<object>()), fetchEntityAnalytics: vi.fn(async () => ({ nodes: [], pageInfo: {} })) }))

/**
 * The ranking's WebMCP tools over a fixture of the page's state: what a tool
 * answers is what the page holds (its own query's rows, bounded), and what it
 * changes is the address the head's controls write.
 */

const SITE = 'https://transparenta.eu'

const row = (cui: string, extra: Partial<EntityAnalyticsDataPoint> = {}): EntityAnalyticsDataPoint => ({
  entity_cui: cui,
  entity_name: `MUNICIPIUL ${cui}`,
  county_name: 'CLUJ',
  population: 300000,
  amount: 10,
  total_amount: 1000,
  per_capita_amount: 3.33,
  ...extra,
})

const yearFilter = (year: number, extra: Partial<AnalyticsFilterType> = {}) =>
  ({ ...defaultEntityAnalyticsFilter, report_period: { type: 'YEAR', selection: { interval: { start: String(year), end: String(year) } } }, ...extra }) as AnalyticsFilterType

const connection = (nodes: EntityAnalyticsDataPoint[], totalCount = nodes.length) => ({ nodes, pageInfo: { totalCount, hasNextPage: false, hasPreviousPage: false } })

function fixture(overrides: Partial<PublicInstitutionsToolsPage> = {}): PublicInstitutionsToolsPage {
  const filter = yearFilter(2024)
  const resolved: AnalyticsFilterType = { ...filter, currency: 'RON', inflation_adjusted: false }
  return {
    selection: {
      filter: resolved,
      rankingFilter: resolved,
      measure: 'total',
      sortBy: 'total_amount',
      sortOrder: 'desc',
      page: 1,
      pageSize: 25,
      year: 2024,
    },
    filter,
    currency: 'RON',
    unit: 'RON',
    income: false,
    reports: 'principal',
    periodLabel: '2024',
    sentence: 'Cheltuielile instituțiilor publice, în 2024',
    topic: null,
    chips: [],
    coverage: { year: 2024, status: 'complete' },
    ranking: { data: connection([row('4305857'), row('4267117', { county_name: null })], 1234), error: null, isError: false },
    rankingRefusal: null,
    ...overrides,
  }
}

function tools(page: PublicInstitutionsToolsPage = fixture(), locale: 'ro' | 'en' = 'ro', kept: Record<string, unknown> = {}) {
  const navigate = vi.fn(async (update: (previous: Record<string, unknown>) => Record<string, unknown>) => {
    const next = update({ ...kept, lang: locale === 'en' ? 'en' : undefined, filter: page.filter, page: 3, sortBy: 'total_amount' })
    return `/public-institutions?${new URLSearchParams(Object.entries(next).filter(([, value]) => value !== undefined).map(([key, value]) => [key, typeof value === 'object' ? JSON.stringify(value) : String(value)])).toString()}`
  })
  const list = buildPublicInstitutionsWebMcpTools({ locale, siteUrl: SITE, readPage: () => page, navigate })
  const byName = (name: string) => list.find((tool) => tool.name === name)!
  return { list, byName, navigate, signal: new AbortController().signal }
}

type RankingAnswer = Record<string, unknown> & {
  url: string
  readAt: string | null
  urlCannotCarry: string[]
  rows: Record<string, unknown>[]
  entityPages: { opensWith: Record<string, unknown>; amountsMayDiffer: string[] }
}
const read = async (page: PublicInstitutionsToolsPage, locale: 'ro' | 'en' = 'ro') => {
  const { byName, signal } = tools(page, locale)
  return (await byName('get_institutions_ranking').execute({}, { signal })) as RankingAnswer
}

// ───────────────────────────────── an address opened as the page opens it ──

const LEI_NOMINAL: Preferences = { currency: 'RON', inflationAdjusted: false }
const EURO_ADJUSTED: Preferences = { currency: 'EUR', inflationAdjusted: true }
const other = (reader: Preferences) => (reader === LEI_NOMINAL ? EURO_ADJUSTED : LEI_NOMINAL)

/** The page's state for a parsed address and a reader's preferences, as the page and the server's loader build it (`selectionOf`). */
function pageOf(search: Record<string, unknown>, reader: Preferences, overrides: Partial<PublicInstitutionsToolsPage> = {}): PublicInstitutionsToolsPage {
  const address = entityAnalyticsSearchSchema.parse(search)
  const selection = selectionOf(address, reader, resolveEntityAnalyticsFilter, entityRankingFilter)
  const reportType = selection.filter.report_type
  return fixture({
    selection,
    filter: address.filter,
    currency: selection.filter.currency ?? reader.currency,
    income: address.filter.account_category === 'vn',
    reports: reportType === DETAILED_REPORT ? 'detailed' : reportType === SECONDARY_REPORT ? 'secondary' : 'principal',
    coverage: selection.year == null ? null : { year: selection.year, status: 'complete' },
    ...overrides,
  })
}

/** An address read as the router reads it (its own parser), for the page of a reader with these preferences. */
function open(url: string, reader: Preferences): PublicInstitutionsToolsPage {
  const address = new URL(url)
  expect(`${address.origin}${address.pathname}`).toBe(`${SITE}/public-institutions`)
  return pageOf(parseAppSearch(address.search), reader)
}

/** What the API is asked for a selection: the request the ranking's own query sends. */
async function requestOf(selection: Selection) {
  const query = rankingQueryOptions(selection)
  await (query.queryFn as (context: { signal: AbortSignal }) => Promise<unknown>)({ signal: new AbortController().signal })
  const { filter, sort, limit, offset } = vi.mocked(fetchEntityAnalytics).mock.lastCall![0]
  return { filter: prepareFilterForServer(filter), sort, limit, offset }
}

const monthsOf = (year: number, from: string, to: string) => ({ type: 'MONTH', selection: { interval: { start: `${year}-${from}`, end: `${year}-${to}` } } })

describe('buildPublicInstitutionsWebMcpTools', () => {
  it('offers exactly two tools with valid names, JSON Schema inputs and honest annotations', () => {
    const { list } = tools()

    expect(list.map((tool) => tool.name)).toEqual(['get_institutions_ranking', 'set_institutions_view'])
    for (const tool of list) {
      expect(tool.name).toMatch(/^[a-z_]{1,30}$/u)
      expect(tool.description.length).toBeLessThanOrEqual(500)
      expect(tool.inputSchema).toMatchObject({ type: 'object' })
    }
    expect(list[0].annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true })
    expect(list.some((tool) => tool.annotations?.consequentialHint)).toBe(false)
    // Nothing here reaches the deprecated page.
    expect(JSON.stringify(list.map(({ description }) => description))).not.toContain('entity-analytics')
  })

  it('answers with the rows on screen, each with its institution page on the ranking’s year', async () => {
    const result = await read(fixture())

    expect(result).toMatchObject({
      status: 'ready',
      headline: 'Cheltuielile instituțiilor publice, în 2024',
      selection: { side: 'expenses', period: { year: 2024, label: '2024' }, measure: 'total', currency: 'RON', reports: 'principal', sortBy: 'total_amount', page: 1, pageSize: 25 },
      coverage: { year: 2024, status: 'complete' },
      totalCount: 1234,
      rowsOnScreen: 2,
      truncated: false,
      rowsWithheld: null,
      sources: ['Monthly budget execution reports published by ANAF'],
    })
    const settings = 'year=2024&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=RON&inflation_adjusted=false'
    expect(result.rows).toEqual([
      { rank: 1, name: 'MUNICIPIUL 4305857', cui: '4305857', county: 'Cluj', totalAmount: 1000, entityPageUrl: `${SITE}/entities/4305857?${settings}` },
      { rank: 2, name: 'MUNICIPIUL 4267117', cui: '4267117', county: null, totalAmount: 1000, entityPageUrl: `${SITE}/entities/4267117?${settings}` },
    ])
    expect(result.entityPages).toMatchObject({
      opensWith: { year: 2024, period: 'YEAR', reportType: 'PRINCIPAL_AGGREGATED', perInhabitant: false, currency: 'RON', inflationAdjusted: false, language: 'ro' },
      amountsMayDiffer: [],
    })
    // Never a label that says the institution page shows the same amount.
    expect(JSON.stringify(result)).not.toMatch(/same amount|equal|matches/iu)
  })

  it('returns at most 25 of the rows on screen, and says so, whatever page size the address asks', async () => {
    const nodes = Array.from({ length: 100 }, (_, index) => row(String(index + 1)))
    const result = await read(fixture({ selection: { ...fixture().selection, pageSize: 100 }, ranking: { data: connection(nodes, 5000), error: null, isError: false } }))

    expect(ROW_LIMIT).toBe(25)
    expect(result.rows).toHaveLength(25)
    expect(result.rows[24]).toMatchObject({ rank: 25, cui: '25' })
    expect(result).toMatchObject({ rowsOnScreen: 100, truncated: true, totalCount: 5000 })
  })

  it('returns no ranked rows from a page past the first, even one on a signed-in visitor’s screen', async () => {
    const result = await read(fixture({ selection: { ...fixture().selection, page: 2 }, ranking: { data: connection([row('26'), row('27')], 300), error: null, isError: false } }))

    expect(result.rows).toEqual([])
    expect(result).toMatchObject({ status: 'ready', truncated: false, rowsWithheld: expect.stringMatching(/signed-in/u), selection: { page: 2 } })
  })

  it('reads the first page the site shows in place of a later one asked (an anonymous deep link)', async () => {
    // The hook's selection is the page shown: 1, with the refusal (or the held page) noted.
    const result = await read(fixture({ rankingRefusal: new ApiAuthRequiredError() }))

    expect(result).toMatchObject({ laterPageRefused: true, selection: { page: 1 }, rowsWithheld: null })
    expect(result.rows).toHaveLength(2)
  })

  it('per inhabitant: the population and the per-capita amount (null where the API has none, never zero)', async () => {
    const page = fixture({
      selection: { ...fixture().selection, measure: 'per_capita', sortBy: 'per_capita_amount' },
      ranking: { data: connection([row('1', { population: null, per_capita_amount: null })], 1), error: null, isError: false },
    })
    const result = await read(page, 'en')

    expect(result.rows).toEqual([
      {
        rank: 1,
        name: 'MUNICIPIUL 1',
        cui: '1',
        county: 'Cluj',
        population: null,
        perCapitaAmount: null,
        totalAmount: 1000,
        entityPageUrl: `${SITE}/entities/1?year=2024&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=per_capita&currency=RON&inflation_adjusted=false&lang=en`,
      },
    ])
    expect(result.selection).toMatchObject({ scope: expect.stringMatching(/territorial executives/u) })
    expect(result.entityPages.opensWith).toEqual({
      year: 2024,
      period: 'YEAR',
      reportType: 'PRINCIPAL_AGGREGATED',
      perInhabitant: true,
      currency: 'RON',
      inflationAdjusted: false,
      language: 'en',
    })
    // The base is named: local budgets are divided by people with a registered domicile, the national budget by residents.
    // No table: Bucharest's sectors are not in INS's table POP107D.
    expect(result.sources).toEqual(['Monthly budget execution reports published by ANAF', 'Population by domicile on 1 January: INS'])
    expect(JSON.stringify(result)).not.toMatch(/resident|POP107D/iu)
  })

  it('says where every institution’s expenses are listed that transfers between budgets are in them twice, and where spending without them is', async () => {
    for (const report_type of [PRINCIPAL_REPORT, DETAILED_REPORT]) {
      const { transfersCountedTwice } = await read(pageOf({ filter: { ...yearFilter(2024), report_type } }, LEI_NOMINAL))
      // "Can": of 100 sent, the other budget may have spent 60. The national budget's address is for the same year.
      expect(transfersCountedTwice, report_type).toBe(
        `Added up, these amounts are not what the state spent: money that one public budget passes to another (economic titles 51.01 and 51.02) can be in them twice, when it is sent and when it is spent. What the state spent is at ${SITE}/national-budget?an=2024 (the general consolidated budget), another source: never subtract one from the other to find what was counted twice.`,
      )
    }
    // An English reader stays in English there.
    expect((await read(pageOf({ filter: yearFilter(2024) }, LEI_NOMINAL), 'en')).transfersCountedTwice).toContain(`${SITE}/national-budget?an=2024&lang=en (the general`)
    // The rows of a span of years are every institution's too: no year in the address, since the selection has none.
    expect((await read(pageOf({ filter: { ...yearFilter(2024), report_period: yearPeriod(2019, 2023) } }, EURO_ADJUSTED))).transfersCountedTwice).toContain(`${SITE}/national-budget (the general`)
    // The tool's description sends the reader to it, and says what null means: not checked, never "none".
    expect(tools().byName('get_institutions_ranking').description).toContain('A sum of rows can count transfers between budgets twice (`transfersCountedTwice`; null: not checked).')
  })

  it('says nothing of transfers for one institution, a place, a category, a selection that leaves them out, income or amounts per inhabitant', async () => {
    const quiet: readonly Record<string, unknown>[] = [
      { entity_cuis: ['4305857'] },
      { main_creditor_cui: '4267117' },
      { county_codes: ['CJ'] },
      { is_uat: true },
      { functional_prefixes: ['65.'] },
      { economic_prefixes: ['10.'] },
      { exclude_transfers: true },
      { exclude: { economic_prefixes: ['51.01', '51.02'] } },
      { account_category: 'vn' },
      { normalization: 'per_capita' },
      { normalization: 'percent_gdp' },
      { report_type: SECONDARY_REPORT },
    ]
    for (const filter of quiet) expect(await read(pageOf({ filter: { ...yearFilter(2024), ...filter } }, LEI_NOMINAL)), JSON.stringify(filter)).toMatchObject({ transfersCountedTwice: null })
  })

  it('says nothing of transfers where it returns no rows: the read on its way or failed, no institution found, a later page', async () => {
    const without: readonly Partial<PublicInstitutionsToolsPage['ranking']>[] = [
      { data: undefined },
      { data: undefined, isError: true, error: new Error('503') },
      { data: { nodes: [], pageInfo: { totalCount: 0, hasNextPage: false, hasPreviousPage: false } } },
    ]
    for (const ranking of without) {
      const shown = pageOf({ filter: yearFilter(2024) }, LEI_NOMINAL)
      expect(await read({ ...shown, ranking: { ...shown.ranking, ...ranking } })).toMatchObject({ rows: [], transfersCountedTwice: null })
    }
    expect(await read(pageOf({ filter: yearFilter(2024), page: 2 }, LEI_NOMINAL))).toMatchObject({ rows: [], transfersCountedTwice: null })
  })

  it('finds no filtered selection in an older address’s `reporting_years`, which no request sends', async () => {
    expect((await read(pageOf({ filter: { ...yearFilter(2024), reporting_years: [2024] } }, LEI_NOMINAL))).entityPages.amountsMayDiffer).toEqual([])
  })

  it('names why an institution page may show another amount, as the link opens it: a category, a non-annual period, % of GDP', async () => {
    // The link opens the kind of reports the ranking read: no reason says the page reads another kind.
    const filtered = await read(pageOf({ filter: { ...yearFilter(2024), report_type: DETAILED_REPORT } }, LEI_NOMINAL, { topic: { text: 'Învățământ' } }))
    expect(filtered.entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])).toEqual(['filtered-selection'])
    expect(filtered.entityPages.opensWith).toMatchObject({ year: 2024, reportType: 'DETAILED' })
    expect(filtered.rows[0].entityPageUrl).toBe(`${SITE}/entities/4305857?year=2024&period=YEAR&report_type=DETAILED&normalization=total&currency=RON&inflation_adjusted=false`)

    // Months, a span of years: the link names the year it opens, and the reason names it too.
    const defaultYearLink = `${SITE}/entities/4305857?year=${DEFAULT_SELECTED_YEAR}&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=RON&inflation_adjusted=false`
    for (const report_period of [monthsOf(2025, '01', '03'), yearPeriod(2019, 2023)]) {
      const notOneYear = await read(pageOf({ filter: { ...yearFilter(2024), report_period } }, LEI_NOMINAL))
      expect(notOneYear.entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])).toEqual(['period'])
      expect(notOneYear.entityPages.amountsMayDiffer[0]).toContain(String(DEFAULT_SELECTED_YEAR))
      expect(notOneYear.entityPages.opensWith).toMatchObject({ year: DEFAULT_SELECTED_YEAR, period: 'YEAR' })
      expect(notOneYear.rows[0].entityPageUrl).toBe(defaultYearLink)
    }

    // % of GDP: the link opens total amounts, in the currency and prices the answer names.
    const gdp = await read(pageOf({ filter: { ...yearFilter(2024), normalization: 'percent_gdp' } }, EURO_ADJUSTED, { unit: '% din PIB' }))
    expect(gdp.entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])).toEqual(['unit'])
    expect(gdp.selection).toMatchObject({ currency: null, unit: '% din PIB' })
    expect(gdp.entityPages.opensWith).toMatchObject({ year: 2024, perInhabitant: false, currency: 'EUR', inflationAdjusted: false })
    expect(gdp.rows[0].entityPageUrl).toBe(
      `${SITE}/entities/4305857?year=2024&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=EUR&inflation_adjusted=false`,
    )
    expect(gdp.rows[0]).not.toHaveProperty('perCapitaAmount')

    // No reason anywhere says the page reads a default of its own.
    expect(JSON.stringify([filtered.entityPages, gdp.entityPages])).not.toMatch(/its own default|default unit|its default year/u)
  })

  it('marks a year whose reports are not whole as partial, with the last month reported', async () => {
    expect(await read(fixture({ coverage: { year: 2026, status: 'partial', ended: false, lastMonth: '2026-10' } }))).toMatchObject({ coverage: { year: 2026, status: 'partial', lastMonth: '2026-10' } })
  })

  // ─────────────────────────────────────────── the address an answer cites ──

  it('cites the ranking’s own address with every setting its rows were read with, the bare page’s included', async () => {
    const page = pageOf({}, LEI_NOMINAL)
    const result = await read(page)

    expect(result.url).toBe(
      `${SITE}/public-institutions${stringifyAppSearch({
        filter: {
          report_period: yearPeriod(DEFAULT_SELECTED_YEAR, DEFAULT_SELECTED_YEAR),
          account_category: 'ch',
          report_type: PRINCIPAL_REPORT,
          normalization: 'total',
          currency: 'RON',
          inflation_adjusted: false,
        },
        sortBy: 'total_amount',
        sortOrder: 'desc',
        page: 1,
        pageSize: 25,
      })}`,
    )
    expect(result.urlCannotCarry).toEqual([])
  })

  it('read in nominal lei, opened by a reader of adjusted euro: the same read; and the reverse', async () => {
    for (const reader of [LEI_NOMINAL, EURO_ADJUSTED]) {
      const page = pageOf({}, reader)
      const { url } = await read(page)
      const opened = open(url, other(reader))

      expect(await requestOf(opened.selection)).toEqual(await requestOf(page.selection))
      expect(opened.selection.filter).toMatchObject({ currency: reader.currency, inflation_adjusted: reader.inflationAdjusted })
      // And the address that page cites is the same one.
      expect((await read(opened)).url).toBe(url)
    }
  })

  it('control: the bare address is another read for another reader', async () => {
    expect(await requestOf(open(`${SITE}/public-institutions`, EURO_ADJUSTED).selection)).not.toEqual(await requestOf(open(`${SITE}/public-institutions`, LEI_NOMINAL).selection))
  })

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['an older link’s euro alias', { filter: { ...yearFilter(2023), normalization: 'total_euro' } }, { normalization: 'total', currency: 'EUR' }],
    [
      'a per-inhabitant euro alias',
      { filter: { ...yearFilter(2023), normalization: 'per_capita_euro' } },
      { normalization: 'per_capita', currency: 'EUR', is_territorial_executive: true },
    ],
    [
      '% of GDP',
      { filter: { ...yearFilter(2024), normalization: 'percent_gdp' }, sortBy: 'ENTITY_NAME', sortOrder: 'asc' },
      { normalization: 'percent_gdp', inflation_adjusted: false },
    ],
    ['a span of years', { filter: { ...yearFilter(2024), report_period: yearPeriod(2019, 2023) } }, { report_period: yearPeriod(2019, 2023) }],
    ['months', { filter: { ...yearFilter(2024), report_period: monthsOf(2025, '01', '03') } }, { report_period: monthsOf(2025, '01', '03') }],
    ['a filter that names no period, read for the year the page opens on (ENT-004)', { filter: { account_category: 'vn' } }, { report_period: yearPeriod(DEFAULT_SELECTED_YEAR, DEFAULT_SELECTED_YEAR), account_category: 'vn' }],
    [
      'per inhabitant (territorial executives only)',
      { filter: { ...yearFilter(2024), normalization: 'per_capita' } },
      { normalization: 'per_capita', is_territorial_executive: true },
    ],
    [
      'detailed reports, income',
      { filter: { ...yearFilter(2022), account_category: 'vn', report_type: DETAILED_REPORT } },
      { account_category: 'vn', report_type: DETAILED_REPORT },
    ],
    [
      'filters that chose the rows, another order, a later page',
      {
        filter: { ...yearFilter(2024), county_codes: ['CJ', 'TM'], functional_prefixes: ['65.'], min_population: 10000, exclude: { entity_cuis: ['4305857'] } },
        sortBy: 'entity_name',
        sortOrder: 'asc',
        page: 3,
        pageSize: 50,
      },
      { county_codes: ['CJ', 'TM'], functional_prefixes: ['65.'], min_population: 10000, exclude: { entity_cuis: ['4305857'] } },
    ],
  ])('%s: the cited address opens the same read for either reader', async (_case, search, named) => {
    for (const reader of [LEI_NOMINAL, EURO_ADJUSTED]) {
      const page = pageOf(search, reader)
      const { url } = await read(page)
      const cited = parseAppSearch(new URL(url).search)

      // Complete: the settings are always named; then this case's own.
      expect(Object.keys(cited)).toEqual(['filter', 'sortBy', 'sortOrder', 'page', 'pageSize'])
      expect(Object.keys(cited.filter as object).slice(0, 6)).toEqual(['report_period', 'account_category', 'report_type', 'normalization', 'currency', 'inflation_adjusted'])
      expect(cited.filter).toMatchObject(named)
      expect(cited).toMatchObject({ sortBy: page.selection.sortBy, sortOrder: page.selection.sortOrder, page: page.selection.page, pageSize: page.selection.pageSize })
      for (const opener of [reader, other(reader)]) {
        const opened = open(url, opener)
        expect(await requestOf(opened.selection)).toEqual(await requestOf(page.selection))
        expect((await read(opened)).url).toBe(url)
      }
    }
  })

  it('one selection, one address: a scope the address names or leaves to the page, keys in any order', async () => {
    const perInhabitant = { ...yearFilter(2024), normalization: 'per_capita' }
    const named = await read(pageOf({ filter: { min_population: 5000, is_territorial_executive: true, ...perInhabitant, county_codes: ['CJ'] } }, LEI_NOMINAL))
    const left = await read(pageOf({ filter: { county_codes: ['CJ'], ...perInhabitant, min_population: 5000 } }, LEI_NOMINAL))

    expect(parseAppSearch(new URL(left.url).search).filter).toMatchObject({ is_territorial_executive: true, county_codes: ['CJ'], min_population: 5000 })
    expect(left.url).toBe(named.url)
  })

  it.each(['total', 'per_capita', 'per_capita_euro'])('%s: asks again for the scope that was asked, an explicit no included', async (normalization) => {
    for (const scope of [{}, { is_territorial_executive: true }, { is_territorial_executive: false }]) {
      for (const reader of [LEI_NOMINAL, EURO_ADJUSTED]) {
        const page = pageOf({ filter: { ...yearFilter(2024), normalization, ...scope } }, reader)
        const asked = await requestOf(page.selection)

        expect(await requestOf(open((await read(page)).url, other(reader)).selection)).toEqual(asked)
        expect(asked.filter).toMatchObject(scope)
      }
    }
  })

  it('gives no address for rows chosen by a free-text search, and says so without repeating it', async () => {
    const result = await read(pageOf({ filter: { ...yearFilter(2024), search: 'text cautat' } }, LEI_NOMINAL))

    expect(result.url).toBeNull()
    expect(result.urlCannotCarry.map((limit) => limit.split(':')[0])).toEqual(['typed-text'])
    expect(JSON.stringify(result)).not.toContain('text cautat')
    expect((await read(pageOf({ filter: { ...yearFilter(2024), search: ' ' } }, LEI_NOMINAL))).url).toContain('/public-institutions?filter=')
  })

  it('gives no address when a filter holds a valid personal code, wherever it stands', async () => {
    for (const filter of [{ exclude: { entity_cuis: [PERSONAL] } }, { entity_cuis: [PERSONAL] }, { program_codes: [PERSONAL] }]) {
      const result = await read(pageOf({ filter: { ...yearFilter(2024), ...filter } }, LEI_NOMINAL))

      expect(result.url).toBeNull()
      expect(result.urlCannotCarry.map((limit) => limit.split(':')[0])).toEqual(['typed-text'])
      expect(JSON.stringify(result)).not.toContain(PERSONAL)
    }
  })

  describe('a text someone typed where a code or a column belongs', () => {
    const TYPED = 'synthetic-only@invalid.example'
    const loading = { ranking: { data: undefined, error: null, isError: false } }
    const words = { topic: { text: TYPED }, chips: [{ text: TYPED }], sentence: `Cheltuieli: ${TYPED}` }

    it.each<[string, Record<string, unknown>]>([
      ['an institution', { entity_cuis: [TYPED] }],
      ['a report', { report_ids: [TYPED] }],
      ['an institution left out', { exclude: { entity_cuis: [TYPED] } }],
      ['the main creditor', { main_creditor_cui: TYPED }],
      ['a threshold', { aggregate_min_amount: TYPED }],
      ['a county', { county_codes: [TYPED] }],
      ['a county by a name', { county_codes: ['cuvant'] }],
      ['a tag', { tags: [TYPED] }],
      ['a period', { report_period: { type: 'YEAR', selection: { dates: [TYPED] } } }],
      ['two words', { entity_types: ['doua cuvinte'] }],
      ...['tags', 'report_ids', 'regions', 'entity_types', 'funding_source_ids', 'budget_sector_ids', 'program_codes'].flatMap((key): [string, Record<string, unknown>][] => [
        [`a name in ${key}`, { [key]: ['Nume.Prenume'] }],
        [`a word left out in ${key}`, { exclude: { [key]: ['cuvant'] } }],
      ]),
    ])('%s: no address, and no answer repeats it', async (_case, filter) => {
      const typed = JSON.stringify(filter).match(/synthetic-only@invalid\.example|cuvant|doua cuvinte|Nume\.Prenume/u)![0]
      for (const state of [{}, loading]) {
        const page = pageOf({ filter: { ...yearFilter(2024), ...filter } }, LEI_NOMINAL, { ...words, ...state })
        const result = await read(page)

        expect(result.url).toBeNull()
        expect(result.urlCannotCarry[0]).toMatch(/^typed-text: /u)
        for (const text of [typed, TYPED]) expect(JSON.stringify(result)).not.toContain(text)
        const { byName, signal } = tools(page)
        expect(await byName('set_institutions_view').execute({ year: 2023 }, { signal })).toEqual({ url: null })
      }
    })

    it('a period that is no period: the answer names no year either', async () => {
      const page = pageOf({ filter: { ...yearFilter(2024), report_period: { type: 'YEAR', selection: { dates: [PERSONAL] } } } }, LEI_NOMINAL, { periodLabel: PERSONAL })
      const result = await read({ ...page, coverage: { year: Number(PERSONAL), status: 'complete' } })

      expect(result).toMatchObject({ url: null, coverage: null, selection: { period: { label: null, year: null } } })
      expect(JSON.stringify(result)).not.toContain(PERSONAL)
    })

    it('a blank date is no year 0', async () => {
      const page = pageOf({ filter: { ...yearFilter(2024), report_period: { type: 'YEAR', selection: { dates: [''] } } } }, LEI_NOMINAL)

      expect(await read(page)).toMatchObject({ url: null, coverage: null, selection: { period: { year: null } } })
    })

    it('a personal code as the size or the number of the page: no answer repeats it', async () => {
      for (const paging of [{ pageSize: Number(PERSONAL) }, { page: Number(PERSONAL) }]) {
        const page = pageOf({ filter: yearFilter(2024), ...paging }, LEI_NOMINAL)
        const { byName, signal } = tools(page)

        expect(JSON.stringify(await read(page))).not.toContain(PERSONAL)
        expect(await byName('set_institutions_view').execute({ year: 2023 }, { signal })).toEqual({ url: null })
      }
    })

    it('the new address after a change: the ranking’s own keys alone, whatever else the page’s address holds', async () => {
      const { byName, signal } = tools(pageOf({ filter: yearFilter(2024) }, LEI_NOMINAL), 'en', { treemapPath: 'cuvant', view: 'chart' })
      const { url } = (await byName('set_institutions_view').execute({ year: 2023, side: 'income' }, { signal })) as { url: string }

      expect(url).not.toContain('cuvant')
      expect(parseAppSearch(new URL(url).search)).toMatchObject({ filter: { account_category: 'vn', report_period: yearPeriod(2023, 2023) }, page: 1, lang: 'en' })
      expect(Object.keys(parseAppSearch(new URL(url).search)).every((key) => ['filter', 'sortBy', 'sortOrder', 'page', 'pageSize', 'lang'].includes(key))).toBe(true)
    })

    it('a sort that is no column of the ranking: no address, and the answer names none', async () => {
      for (const sortBy of [TYPED, 'SYNTHETIC_COLUMN']) {
        for (const state of [{}, loading]) {
          const result = await read(pageOf({ filter: yearFilter(2024), sortBy }, LEI_NOMINAL, state))

          expect(result).toMatchObject({ url: null, selection: { sortBy: null } })
          expect(JSON.stringify(result).toLowerCase()).not.toContain(sortBy.toLowerCase())
        }
      }
    })

    it('control: every column the API sorts by, and the codes each filter takes, keep their address', async () => {
      for (const sortBy of ['amount', 'TOTAL_AMOUNT', 'per_capita_amount', 'entity_name', 'ENTITY_TYPE', 'population', 'county_name', 'county_code']) {
        const { url, selection } = (await read(pageOf({ filter: yearFilter(2024), sortBy }, LEI_NOMINAL))) as RankingAnswer & { selection: { sortBy: string } }
        expect(parseAppSearch(new URL(url).search).sortBy).toBe(sortBy.toLowerCase())
        expect(selection.sortBy).toBe(sortBy.toLowerCase())
      }
      const codes = {
        entity_cuis: ['4305857'], main_creditor_cui: '4267117', uat_ids: ['54975'], report_ids: ['4305857-2024-12'], county_codes: ['CJ', 'B'], functional_codes: ['65.04.02'], functional_prefixes: ['65.'],
        economic_codes: ['51.01'], economic_prefixes: ['20.'], funding_source_ids: ['1'], budget_sector_ids: ['2'], program_codes: ['0000000562'], entity_types: ['admin_county_council'], tags: ['kind::hospital'],
        regions: ['Nord-Vest', 'Sud-Vest Oltenia', 'București-Ilfov'], expense_types: ['dezvoltare'], aggregate_min_amount: '1000000.50', item_max_amount: 5000, min_population: 10000, exclude: { county_codes: ['B'], economic_prefixes: ['51.01'] },
      }
      expect(parseAppSearch(new URL((await read(pageOf({ filter: { ...yearFilter(2024), ...codes } }, LEI_NOMINAL))).url).search).filter).toMatchObject(codes)
      for (const report_period of [monthsOf(2025, '01', '03'), { type: 'QUARTER', selection: { dates: ['2025-Q1', '2025-Q3'] } }]) {
        expect((await read(pageOf({ filter: { ...yearFilter(2024), report_period } }, LEI_NOMINAL))).url).toContain('/public-institutions?filter=')
      }
    })
  })

  it('keeps every filter that chose the rows or their amounts, whatever it is', async () => {
    const chosen = {
      exclude_transfers: true, main_creditor_cui: '4267117', expense_types: ['dezvoltare'], entity_cuis: ['4305857'], uat_ids: ['1'], is_uat: true,
      regions: ['Nord-Vest'], item_min_amount: 10, aggregate_min_amount: 1000, functional_prefixes: ['65.'], county_codes: ['CJ'],
    }
    const { url } = await read(pageOf({ filter: { ...yearFilter(2024), ...chosen } }, LEI_NOMINAL))

    expect(parseAppSearch(new URL(url).search).filter).toMatchObject(chosen)
  })

  it('says that a row’s amount may be part of the budget its link opens, for every filter but those the link carries', async () => {
    const reasonsOf = async (filter: Record<string, unknown>, overrides = {}) =>
      (await read(pageOf({ filter: { ...yearFilter(2024), ...filter } }, LEI_NOMINAL, overrides))).entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])

    for (const filter of [{ exclude_transfers: true }, { expense_types: ['dezvoltare'] }, { item_min_amount: 10 }, { functional_prefixes: ['65.'] }]) expect(await reasonsOf(filter)).toEqual(['filtered-selection'])
    expect(await reasonsOf({}, { chips: [{ text: 'Cluj' }] })).toEqual(['filtered-selection'])
    expect(await reasonsOf({ report_type: DETAILED_REPORT, currency: 'EUR', main_creditor_cui: '4267117', county_codes: [] })).toEqual([])
  })

  it('names the ranking’s own keys alone, and the language in English only', async () => {
    const english = parseAppSearch(new URL((await read(pageOf({}, LEI_NOMINAL), 'en')).url).search)
    expect(Object.keys(english)).toEqual(['filter', 'sortBy', 'sortOrder', 'page', 'pageSize', 'lang'])
    expect(english.lang).toBe('en')
    expect(Object.keys(parseAppSearch(new URL((await read(pageOf({}, LEI_NOMINAL), 'ro')).url).search))).toEqual(['filter', 'sortBy', 'sortOrder', 'page', 'pageSize'])
  })

  it('says in words what the address cannot carry: a year still reported, a page for signed-in visitors; and when the rows were read', async () => {
    const readTime = Date.UTC(2026, 11, 30, 8, 15)
    const ranking = { data: connection([row('4305857')], 1), error: null, isError: false, dataUpdatedAt: readTime }

    const partial = await read(
      pageOf({}, LEI_NOMINAL, { ranking, coverage: { year: DEFAULT_SELECTED_YEAR, status: 'partial', ended: false, lastMonth: `${DEFAULT_SELECTED_YEAR}-10` } }),
    )
    expect(partial).toMatchObject({ readAt: '2026-12-30T08:15:00.000Z', coverage: { status: 'partial', lastMonth: `${DEFAULT_SELECTED_YEAR}-10` } })
    expect(partial.urlCannotCarry.map((reason) => reason.split(':')[0])).toEqual(['data-date'])

    // A span of years or months: how far its reports reach is not read, so it is not called whole.
    const span = await read(pageOf({ filter: { ...yearFilter(2024), report_period: yearPeriod(2019, DEFAULT_SELECTED_YEAR) } }, LEI_NOMINAL, { ranking }))
    expect(span.urlCannotCarry.map((reason) => reason.split(':')[0])).toEqual(['data-date'])

    const later = await read(pageOf({ filter: yearFilter(2024), page: 2 }, LEI_NOMINAL, { ranking }))
    expect(later.rows).toEqual([])
    expect(later.urlCannotCarry.map((reason) => reason.split(':')[0])).toEqual(['later-page'])
    expect(parseAppSearch(new URL(later.url).search)).toMatchObject({ page: 2 })

    // Rows not read: no time of reading.
    expect(await read(pageOf({}, LEI_NOMINAL, { ranking: { data: undefined, error: null, isError: false } }))).toMatchObject({ readAt: null, rows: [] })
  })

  it('says "loading", "sign-in-required" or "error" with no rows, never another selection’s', async () => {
    expect(await read(fixture({ ranking: { data: undefined, error: null, isError: false } }))).toMatchObject({ status: 'loading', rows: [], totalCount: null })
    expect(await read(fixture({ ranking: { data: undefined, error: new ApiAuthRequiredError(), isError: true } }))).toMatchObject({ status: 'sign-in-required', rows: [] })
    expect(await read(fixture({ ranking: { data: undefined, error: new Error('busy'), isError: true } }))).toMatchObject({ status: 'error', rows: [] })
  })

  it('changes the selection through the head’s own address keys, back to the first page', async () => {
    const { byName, navigate, signal } = tools()

    const result = (await byName('set_institutions_view').execute({ side: 'income', year: 2023, measure: 'per_capita', sortBy: 'population', sortOrder: 'asc' }, { signal })) as { url: string }
    expect(result.url.startsWith(`${SITE}/public-institutions?`)).toBe(true)
    const update = navigate.mock.calls[0][0]
    const next = update({ lang: 'en', filter: { stale: true }, page: 4, treemapPrimary: 'fn' })
    expect(next).toEqual({
      lang: 'en',
      treemapPrimary: 'fn',
      filter: { ...yearFilter(2023), account_category: 'vn', normalization: 'per_capita' },
      sortBy: 'population',
      sortOrder: 'asc',
      page: 1,
    })
  })

  it('switches to detailed reports, keeping the rest of the filter', async () => {
    const { byName, navigate, signal } = tools()

    await byName('set_institutions_view').execute({ reports: 'detailed' }, { signal })
    expect(navigate.mock.calls[0][0]({}).filter).toEqual({ ...yearFilter(2024), report_type: 'Executie bugetara detaliata' })
  })

  it('refuses what the page cannot show, and offers no paging', async () => {
    const { byName, navigate, signal } = tools()

    await expect(byName('set_institutions_view').execute({}, { signal })).rejects.toThrow(/Invalid input/u)
    await expect(byName('set_institutions_view').execute({ year: 1990 }, { signal })).rejects.toThrow(/Invalid input/u)
    await expect(byName('set_institutions_view').execute({ page: 2 }, { signal })).rejects.toThrow(/Invalid input/u)
    await expect(byName('set_institutions_view').execute({ pageSize: 100 }, { signal })).rejects.toThrow(/Invalid input/u)
    await expect(byName('set_institutions_view').execute({ sortBy: 'per_capita_amount' }, { signal })).rejects.toThrow(/needs measure per_capita/u)
    await expect(byName('get_institutions_ranking').execute({ extra: 1 }, { signal })).rejects.toThrow(/Invalid input/u)
    expect(navigate).not.toHaveBeenCalled()
  })
})
