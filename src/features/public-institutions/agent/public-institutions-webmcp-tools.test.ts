import { describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { defaultEntityAnalyticsFilter } from '@/lib/entity-analytics-query'
import type { AnalyticsFilterType } from '@/schemas/charts'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'
import { buildPublicInstitutionsWebMcpTools, ROW_LIMIT, type PublicInstitutionsToolsPage } from './public-institutions-webmcp-tools'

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
  return {
    selection: {
      filter: { ...filter, currency: 'RON', inflation_adjusted: false },
      rankingFilter: filter,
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

function tools(page: PublicInstitutionsToolsPage = fixture(), locale: 'ro' | 'en' = 'ro') {
  const navigate = vi.fn(async (update: (previous: Record<string, unknown>) => Record<string, unknown>) => {
    const next = update({ lang: locale === 'en' ? 'en' : undefined, filter: page.filter, page: 3, sortBy: 'total_amount' })
    return `/public-institutions?${new URLSearchParams(Object.entries(next).filter(([, value]) => value !== undefined).map(([key, value]) => [key, typeof value === 'object' ? JSON.stringify(value) : String(value)])).toString()}`
  })
  const list = buildPublicInstitutionsWebMcpTools({ locale, siteUrl: SITE, readPage: () => page, readHref: () => '/public-institutions', navigate })
  const byName = (name: string) => list.find((tool) => tool.name === name)!
  return { list, byName, navigate, signal: new AbortController().signal }
}

type RankingAnswer = Record<string, unknown> & { rows: Record<string, unknown>[]; entityPages: { opensWith: Record<string, unknown>; amountsMayDiffer: string[] } }
const read = async (page: PublicInstitutionsToolsPage, locale: 'ro' | 'en' = 'ro') => {
  const { byName, signal } = tools(page, locale)
  return (await byName('get_institutions_ranking').execute({}, { signal })) as RankingAnswer
}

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
      url: `${SITE}/public-institutions`,
      sources: ['Monthly budget execution reports published by ANAF'],
    })
    expect(result.rows).toEqual([
      { rank: 1, name: 'MUNICIPIUL 4305857', cui: '4305857', county: 'Cluj', totalAmount: 1000, entityPageUrl: `${SITE}/entities/4305857?year=2024` },
      { rank: 2, name: 'MUNICIPIUL 4267117', cui: '4267117', county: null, totalAmount: 1000, entityPageUrl: `${SITE}/entities/4267117?year=2024` },
    ])
    expect(result.entityPages).toMatchObject({ opensWith: { year: 2024, perInhabitant: false, currency: null, language: 'ro' }, amountsMayDiffer: [] })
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

    expect(result.rows).toEqual([{ rank: 1, name: 'MUNICIPIUL 1', cui: '1', county: 'Cluj', population: null, perCapitaAmount: null, totalAmount: 1000, entityPageUrl: `${SITE}/entities/1?year=2024&normalization=per_capita&lang=en` }])
    expect(result.selection).toMatchObject({ scope: expect.stringMatching(/territorial executives/u) })
    expect(result.entityPages.opensWith).toEqual({ year: 2024, perInhabitant: true, currency: null, language: 'en' })
    expect(result.sources).toContain('Population: INS')
  })

  it('names why an institution page may show another amount: a category, the reports, a non-annual period, % of GDP', async () => {
    const filtered = await read(fixture({ topic: { text: 'Învățământ' }, reports: 'detailed' }))
    expect(filtered.entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])).toEqual(['filtered-selection', 'reporting-basis'])

    const months = await read(fixture({ selection: { ...fixture().selection, year: null }, coverage: null }))
    expect(months.entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])).toEqual(['period'])
    expect(months.entityPages.opensWith.year).toBeNull()
    expect(months.rows[0].entityPageUrl).toBe(`${SITE}/entities/4305857`)

    const gdp = await read(fixture({ selection: { ...fixture().selection, measure: 'other' }, unit: '% din PIB' }))
    expect(gdp.entityPages.amountsMayDiffer.map((reason) => reason.split(':')[0])).toEqual(['unit'])
    expect(gdp.selection).toMatchObject({ currency: null, unit: '% din PIB' })
    expect(gdp.rows[0]).not.toHaveProperty('perCapitaAmount')
  })

  it('marks a year whose reports are not whole as partial, with the last month reported', async () => {
    expect(await read(fixture({ coverage: { year: 2026, status: 'partial', ended: false, lastMonth: '2026-10' } }))).toMatchObject({ coverage: { year: 2026, status: 'partial', lastMonth: '2026-10' } })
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
