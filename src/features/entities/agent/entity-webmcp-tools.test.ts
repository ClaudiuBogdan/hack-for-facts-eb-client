import { afterEach, describe, expect, it, vi } from 'vitest'
import { entitySearchSchema } from '@/components/entities/validation'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { USER_CURRENCY_STORAGE_KEY, USER_INFLATION_ADJUSTED_STORAGE_KEY } from '@/lib/user-preferences'
import { Route } from '@/routes/entities.$cui'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { buildEntityWebMcpTools, readObservedEntityDetails, type EntityWebMcpContext } from './entity-webmcp-tools'

const SNAPSHOT: EntitySeoSnapshot = {
  cui: '4267117',
  name: 'MUNICIPIUL BUCURESTI',
  entityType: 'uat',
  countyName: 'MUNICIPIUL BUCUREȘTI',
  population: 2124150,
  totalIncome: 100,
  totalExpenses: 90,
  budgetBalance: 10,
  filterContext: { year: 2025, period: 'YEAR', normalization: 'total', currency: 'RON', inflationAdjusted: false, showPeriodGrowth: false },
}

const series = (points: Array<[string, number]>) => ({ seriesId: 's', xAxis: { name: 'P', type: 'STRING' as const, unit: 'YEAR' }, yAxis: { name: 'A', type: 'FLOAT' as const, unit: 'RON' }, data: points.map(([x, y]) => ({ x, y })) })

function tools(overrides: Partial<EntityWebMcpContext> = {}) {
  const navigate = vi.fn(async ({ cui, search }: { cui: string; search: Record<string, unknown> }) => `/entities/${cui}?${new URLSearchParams(Object.entries(search).map(([k, v]) => [k, String(v)])).toString()}`)
  const searchEntities = vi.fn(async () => ({
    query: 'cluj',
    degraded: false,
    hits: [
      { title: 'MUNICIPIUL CLUJ-NAPOCA', docType: 'organization', countyName: 'CLUJ', href: '/entities/4305857', isExternal: false },
      { title: 'Elsewhere', docType: 'act', countyName: null, href: 'https://example.org', isExternal: true },
    ],
  }))
  const list = buildEntityWebMcpTools({
    cui: '4267117',
    locale: 'ro',
    siteUrl: 'https://transparenta.eu',
    snapshot: SNAPSHOT,
    readDetails: () => ({
      cui: '4267117',
      name: 'MUNICIPIUL BUCURESTI',
      address: 'Not on the page',
      totalIncome: 100,
      totalExpenses: 90,
      budgetBalance: 10,
      incomeTrend: series([['2025', 100], ['2026', 70]]),
      expenseTrend: series([['2025', 90], ['2026', 60]]),
      balanceTrend: series([['2025', 10], ['2026', 10]]),
    }) as never,
    search: { year: 2025 },
    navigate,
    searchEntities: searchEntities as never,
    now: new Date('2026-11-28T12:00:00Z'),
    ...overrides,
  })
  const byName = (name: string) => list.find((tool) => tool.name === name)!
  const signal = new AbortController().signal
  return { list, byName, navigate, searchEntities, signal }
}

describe('buildEntityWebMcpTools', () => {
  it('offers five tools with valid names, JSON Schema inputs and honest annotations', () => {
    const { list } = tools()

    expect(list.map((tool) => tool.name)).toEqual(['get_entity_summary', 'get_entity_budget_evolution', 'set_entity_view', 'search_entities', 'open_entity'])
    for (const tool of list) {
      expect(tool.name.length).toBeLessThanOrEqual(30)
      expect(tool.description.length).toBeLessThanOrEqual(500)
      expect(tool.inputSchema).toMatchObject({ type: 'object' })
    }
    expect(list.filter((tool) => tool.annotations?.readOnlyHint).map((tool) => tool.name)).toEqual(['get_entity_summary', 'get_entity_budget_evolution', 'search_entities'])
    expect(list.some((tool) => tool.annotations?.consequentialHint)).toBe(false)
  })

  it('summarises what the page shows, and nothing it does not', async () => {
    const { byName, signal } = tools()
    const result = await byName('get_entity_summary').execute({}, { signal })

    expect(result).toMatchObject({
      entity: { name: 'Municipiul Bucuresti', cui: '4267117', county: 'Municipiul București', population: { value: 2124150 } },
      view: { year: 2025, period: 'YEAR', currency: 'RON' },
      figures: { revenue: 100, spending: 90, balance: 10 },
      partialYear: false,
      url: 'https://transparenta.eu/entities/4267117?year=2025&period=YEAR&normalization=total&currency=RON&inflation_adjusted=false',
      markdownUrl: 'https://transparenta.eu/entities/4267117.md?year=2025&period=YEAR&normalization=total&currency=RON&inflation_adjusted=false',
    })
    expect(JSON.stringify(result)).not.toContain('Not on the page')
  })

  it('names the base of the population it gives: by domicile, on the budget view and on the INS tab', async () => {
    // No table: Bucharest's sectors, such as this page's own city, are not in INS's table POP107D.
    const sources = ['Budget execution reports of public entities, published by the Ministry of Finance', 'Population by domicile on 1 January: INS']
    const budget = tools()
    const ins = tools({ search: { view: 'ins' }, readDetails: () => undefined, readIdentity: () => ({ uat: { population: 2124150 } as never, annualPopulation: { year: 2025, population: 2124150 } as never }) })
    for (const { byName, signal } of [budget, ins]) {
      const result = (await byName('get_entity_summary').execute({}, { signal })) as { readonly sources: readonly string[] }
      expect(result.sources).toEqual(sources)
      expect(JSON.stringify(result)).not.toMatch(/resident|POP107D/iu)
    }
  })

  it('names that base under the evolution too, when its amounts are per inhabitant', async () => {
    const perInhabitant = (points: Array<[string, number]>) => ({ ...series(points), yAxis: { name: 'A', type: 'FLOAT' as const, unit: 'RON/capita' } })
    const details = { cui: '4267117', name: 'MUNICIPIUL BUCURESTI', totalIncome: 100, totalExpenses: 90, budgetBalance: 10, incomeTrend: perInhabitant([['2025', 100]]), expenseTrend: perInhabitant([['2025', 90]]), balanceTrend: perInhabitant([['2025', 10]]) }
    const { byName, signal } = tools({ search: { year: 2025, normalization: 'per_capita' }, readDetails: () => details as never })

    expect(await byName('get_entity_budget_evolution').execute({}, { signal })).toMatchObject({ unit: 'RON/capita', perInhabitantBase: 'Population by domicile on 1 January: INS' })
    // In total amounts the answer has no such field.
    expect(await tools().byName('get_entity_budget_evolution').execute({}, { signal })).not.toHaveProperty('perInhabitantBase')
    expect(tools().byName('get_entity_budget_evolution').description).toContain('`perInhabitantBase`')
  })

  it('names the tab the page shows, never an unknown word of the address', async () => {
    const { byName, signal } = tools({ search: { view: 'other-word' } })
    const result = await byName('get_entity_summary').execute({}, { signal })

    expect(result).toMatchObject({ view: { tab: 'main-info' } })
    expect(JSON.stringify(result)).not.toContain('other-word')
  })

  it('keeps the explicit scope on both citations and drops unrelated keys', async () => {
    const { byName, signal } = tools({ search: { year: 2024, report_type: 'DETAILED', main_creditor_cui: '4267117', inflation_adjusted: false, other: 'ignored' } })
    const suffix = '?year=2024&period=YEAR&report_type=DETAILED&main_creditor_cui=%224267117%22&normalization=total&currency=RON&inflation_adjusted=false'
    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({
      url: 'https://transparenta.eu/entities/4267117' + suffix,
      markdownUrl: 'https://transparenta.eu/entities/4267117.md' + suffix,
      executionSource: { publisher: 'Ministerul Finanțelor' },
    })
  })

  it('stops reading a cached scope when the page releases its observer', () => {
    const queryClient = new QueryClient()
    const cui = SNAPSHOT.cui
    const queryKey = ['entityDetails', 'detailed']
    queryClient.setQueryData(queryKey, { cui, totalExpenses: 42 })
    const observer = new QueryObserver(queryClient, { queryKey, staleTime: Infinity })
    const unsubscribe = observer.subscribe(() => undefined)
    expect(readObservedEntityDetails({ queryClient, cui })?.totalExpenses).toBe(42)
    unsubscribe()
    expect(queryClient.getQueryData(queryKey)).toBeDefined()
    expect(readObservedEntityDetails({ queryClient, cui })).toBeUndefined()
    queryClient.clear()
  })

  it('clears stale loader settings and withholds figures until the new query is observed', async () => {
    const { byName, signal } = tools({
      snapshot: { ...SNAPSHOT, filterContext: {
        year: 2024, period: 'MONTH', month: '03', normalization: 'total', currency: 'EUR',
        reportType: 'DETAILED', mainCreditorCui: '4267117', inflationAdjusted: true, showPeriodGrowth: true,
      } },
      search: { year: 2025 },
      readDetails: () => undefined,
    })
    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({
      view: { year: 2025, period: 'YEAR', month: null, currency: 'RON', inflationAdjusted: false },
      figures: null, executionSource: null, status: 'loading',
      url: 'https://transparenta.eu/entities/4267117?year=2025&period=YEAR&normalization=total&currency=RON&inflation_adjusted=false',
    })
  })

  it('gives the evolution series with the current year marked partial', async () => {
    const { byName, signal } = tools()

    expect(await byName('get_entity_budget_evolution').execute({}, { signal })).toEqual({
      status: 'ready',
      unit: 'RON',
      priceBaseYear: null,
      periods: [
        { period: '2025', revenue: 100, spending: 90, balance: 10, partial: false },
        { period: '2026', revenue: 70, spending: 60, balance: 10, partial: true },
      ],
      url: 'https://transparenta.eu/entities/4267117?year=2025&period=YEAR&normalization=total&currency=RON&inflation_adjusted=false',
    })
  })

  it('in a year with no price index yet, cites current prices for the totals and constant ones for the evolution', async () => {
    const details = { cui: '4267117', name: 'MUNICIPIUL BUCURESTI', totalIncome: 70, totalExpenses: 60, budgetBalance: 10, notInflationAdjustedYear: 2026, cpiBaseYear: 2025, incomeTrend: series([['2025', 100]]), expenseTrend: series([['2025', 90]]), balanceTrend: series([['2025', 10]]) }
    const { byName, signal } = tools({ search: { year: 2026, inflation_adjusted: true }, readDetails: () => details as never })

    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({ view: { inflationAdjusted: false, priceBaseYear: null }, url: expect.stringContaining('inflation_adjusted=false') })
    expect(await byName('get_entity_budget_evolution').execute({}, { signal })).toMatchObject({ priceBaseYear: 2025, url: expect.stringMatching(/year=2026&.*inflation_adjusted=true$/u) })
  })

  it('marks a year partial until the details read has all its months, also in January', async () => {
    // December 2026 not loaded in January 2027: 2026 is still partial (the calendar alone would call it whole).
    const details = {
      cui: '4267117',
      name: 'MUNICIPIUL BUCURESTI',
      totalIncome: 70,
      totalExpenses: 60,
      budgetBalance: 10,
      latestCompleteYear: 2025,
      incomeTrend: series([['2025', 100], ['2026', 70]]),
      expenseTrend: series([['2025', 90], ['2026', 60]]),
      balanceTrend: series([['2025', 10], ['2026', 10]]),
    }
    const { byName, signal } = tools({ readDetails: () => details as never, search: { year: 2026 }, now: new Date('2027-01-15T12:00:00Z') })

    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({ partialYear: true })
    expect(await byName('get_entity_budget_evolution').execute({}, { signal })).toMatchObject({
      periods: [{ period: '2025', partial: false }, { period: '2026', partial: true }],
    })
  })

  it('changes the view through the URL state, and refuses what the page does not accept', async () => {
    const { byName, navigate, signal } = tools()

    // The address the router committed, as it returns it.
    expect(await byName('set_entity_view').execute({ year: 2023, normalization: 'per_capita' }, { signal })).toEqual({
      url: 'https://transparenta.eu/entities/4267117?year=2023&normalization=per_capita',
    })
    expect(navigate).toHaveBeenCalledWith({ cui: '4267117', search: { year: 2023, normalization: 'per_capita' } })
    await expect(byName('set_entity_view').execute({ year: 1990 }, { signal })).rejects.toThrow(/Invalid input/u)
    await expect(byName('set_entity_view').execute({ view: 'admin' }, { signal })).rejects.toThrow(/Invalid input/u)
  })

  it('searches the site and returns only addresses on this site', async () => {
    const { byName, searchEntities, signal } = tools()

    expect(await byName('search_entities').execute({ query: 'cluj' }, { signal })).toEqual({
      query: 'cluj',
      degraded: false,
      results: [{ name: 'MUNICIPIUL CLUJ-NAPOCA', type: 'organization', county: 'CLUJ', url: 'https://transparenta.eu/entities/4305857' }],
    })
    expect(searchEntities).toHaveBeenCalledWith({ q: 'cluj', limit: 5 }, signal)
  })

  it('says which words were searched when the text as typed found nothing', async () => {
    const searchEntities = vi.fn(async () => ({ query: 'SC Dedeman SRL', searchedFor: 'Dedeman', degraded: false, hits: [] }))
    const { byName, signal } = tools({ searchEntities: searchEntities as never })
    expect(await byName('search_entities').execute({ query: 'SC Dedeman SRL' }, { signal })).toMatchObject({ query: 'SC Dedeman SRL', searchedFor: 'Dedeman' })
  })

  it('on the INS tab, gives the population the header shows and the tab\'s own address, with no markdown', async () => {
    const { byName, signal } = tools({
      search: { view: 'ins' },
      readDetails: () => undefined,
      readIdentity: () => ({ uat: { population: 2124150 } as never, annualPopulation: { year: 2025, population: 2124150 } as never }),
    })
    const result = (await byName('get_entity_summary').execute({}, { signal })) as Record<string, unknown> & { entity: Record<string, unknown> }

    expect(result.entity.population).toEqual({ value: 2124150, year: 2025 })
    // The year of that population is part of the address.
    expect(result.url).toBe(`https://transparenta.eu/entities/4267117?view=ins&year=${DEFAULT_SELECTED_YEAR}&period=YEAR&normalization=total&currency=RON&inflation_adjusted=false`)
    expect(result.markdownUrl).toBeNull()
    expect(result.figures).toBeNull()
  })

  it('says "loading", never the previous view\'s figures, while the page reads the new view', async () => {
    const { byName, signal } = tools({ readDetails: () => undefined })

    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({ figures: null, status: 'loading' })
    expect(await byName('get_entity_budget_evolution').execute({}, { signal })).toMatchObject({ status: 'loading', periods: [] })
  })

  it('offers no budget evolution and quotes no figures on a tab that shows other data', async () => {
    const { list, byName, signal } = tools({ search: { view: 'contracts' } })

    expect(list.map((tool) => tool.name)).not.toContain('get_entity_budget_evolution')
    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({ figures: null })
  })

  it('gives a search result with no page on the site no address', async () => {
    const searchEntities = vi.fn(async () => ({ query: 'x', degraded: false, hits: [{ title: 'Unlinked', docType: 'organization', countyName: null, href: '', isExternal: false }] }))
    const { byName, signal } = tools({ searchEntities: searchEntities as never })

    expect(await byName('search_entities').execute({ query: 'xx' }, { signal })).toMatchObject({ results: [{ name: 'Unlinked', url: null }] })
  })

  it('opens another entity by its canonical CUI, keeping the language', async () => {
    const { byName, navigate, signal } = tools({ search: { year: 2023, lang: 'en' }, locale: 'en' })

    expect(await byName('open_entity').execute({ cui: 'RO04305857' }, { signal })).toEqual({ url: 'https://transparenta.eu/entities/4305857?lang=en' })
    await expect(byName('get_entity_summary').execute({ extra: 1 }, { signal })).rejects.toThrow(/Invalid input/u)
    expect(navigate).toHaveBeenCalledWith({ cui: '4305857', search: { lang: 'en' } })
    await expect(byName('open_entity').execute({ cui: 'abc' }, { signal })).rejects.toThrow(/Not a CUI/u)
  })
})

type Reader = { readonly currency: 'RON' | 'EUR' | 'USD'; readonly adjusted: boolean }
type Read = Readonly<Record<string, unknown>>

/** The reader's own settings, as the page saves them. */
function savedBy(reader: Reader | null) {
  window.localStorage.clear()
  if (!reader) return
  window.localStorage.setItem(USER_CURRENCY_STORAGE_KEY, JSON.stringify(reader.currency))
  window.localStorage.setItem(USER_INFLATION_ADJUSTED_STORAGE_KEY, JSON.stringify(reader.adjusted))
}

/** What the page reads for an address: the router's parser, the route's schema and the route's own loader, with that reader's settings. */
async function readBy(reader: Reader | null, query: string, ownReportType: string): Promise<Read> {
  savedBy(reader)
  const details = { cui: '4267117', name: 'X', default_report_type: ownReportType }
  const queryClient = { ensureQueryData: async () => details, getQueryData: () => details, getQueryState: () => undefined }
  const load = Route.options.loader as unknown as (input: unknown) => Promise<{ readonly entityPageBootstrap: { readonly exactQueryInputs: { readonly entityDetails: Read } } }>
  const loaded = await load({
    context: { queryClient },
    params: { cui: '4267117' },
    location: { search: entitySearchSchema.parse(parseAppSearch(query)) },
    abortController: new AbortController(),
  })
  return loaded.entityPageBootstrap.exactQueryInputs.entityDetails
}

describe('the address get_entity_summary gives as the source of its figures', () => {
  afterEach(() => window.localStorage.clear())

  const NOMINAL_LEI: Reader = { currency: 'RON', adjusted: false }
  const ADJUSTED_EURO: Reader = { currency: 'EUR', adjusted: true }
  const summaryOf = async (query: string, details: Read = {}) => {
    const { byName, signal } = tools({
      search: entitySearchSchema.parse(parseAppSearch(query)),
      locale: query.includes('lang=en') ? 'en' : 'ro',
      readDetails: () => ({ cui: '4267117', name: 'X', totalIncome: 100, totalExpenses: 90, budgetBalance: 10, default_report_type: 'PRINCIPAL_AGGREGATED', ...details }) as never,
    })
    return (await byName('get_entity_summary').execute({}, { signal })) as {
      readonly url: string
      readonly markdownUrl: string
      readonly view: Read
    }
  }
  const queryOf = (url: string) => new URL(url).search

  // The address on screen, the report the page reads for it, who reads it, and who opens the answer's address later.
  const CASES: ReadonlyArray<readonly [name: string, query: string, report: string, reader: Reader | null, opener: Reader]> = [
    ['a bare address', '', 'PRINCIPAL_AGGREGATED', null, ADJUSTED_EURO],
    ['nominal lei by the address', '?year=2024&currency=RON&inflation_adjusted=false', 'DETAILED', ADJUSTED_EURO, ADJUSTED_EURO],
    ["the reader's own euro and constant prices", '?year=2024', 'PRINCIPAL_AGGREGATED', ADJUSTED_EURO, NOMINAL_LEI],
    ['a value the page cannot read', '?year=2024&currency=XYZ', 'PRINCIPAL_AGGREGATED', ADJUSTED_EURO, NOMINAL_LEI],
    ['an older euro alias', '?year=2023&normalization=total_euro', 'SECONDARY_AGGREGATED', NOMINAL_LEI, { currency: 'USD', adjusted: true }],
    ['per inhabitant by an older euro alias', '?year=2023&normalization=per_capita_euro', 'PRINCIPAL_AGGREGATED', null, { currency: 'USD', adjusted: true }],
    ['a quarter the address does not name', '?year=2025&period=QUARTER', 'PRINCIPAL_AGGREGATED', null, ADJUSTED_EURO],
    ['a month of one digit', '?year=2025&period=MONTH&month=03', 'PRINCIPAL_AGGREGATED', null, ADJUSTED_EURO],
    ['a month of two digits', '?year=2025&period=MONTH&month=11', 'PRINCIPAL_AGGREGATED', null, ADJUSTED_EURO],
    ['a report and a creditor', '?year=2024&report_type=DETAILED&main_creditor_cui=4305857', 'DETAILED', null, ADJUSTED_EURO],
    ['a report by its commitments name', '?year=2024&report_type=COMMITMENT_SECONDARY_AGGREGATED', 'SECONDARY_AGGREGATED', null, ADJUSTED_EURO],
    ['the evolution as growth, in English', '?year=2024&show_period_growth=true&lang=en', 'PRINCIPAL_AGGREGATED', null, ADJUSTED_EURO],
  ]

  it.each(CASES)('opens what was read, for a reader with other settings: %s', async (_name, query, report, reader, opener) => {
    // The control: the page itself reads this for the address on screen.
    const read = await readBy(reader, query, report)
    const { url, markdownUrl } = await summaryOf(query, { default_report_type: report })

    // Another report would be the institution's own one, if the address left it open.
    const other = report === 'DETAILED' ? 'PRINCIPAL_AGGREGATED' : 'DETAILED'
    expect(await readBy(opener, queryOf(url), other)).toEqual(read)
    expect(queryOf(markdownUrl)).toBe(queryOf(url))
  })

  it.each(CASES)('is written as the router writes it, so opening it moves nowhere: %s', async (_name, query, report, reader) => {
    savedBy(reader)
    const { url } = await summaryOf(query, { default_report_type: report })
    const raw = parseAppSearch(queryOf(url))

    // The server's own check: the address read, validated and written again.
    expect(stringifyAppSearch({ ...raw, ...entitySearchSchema.parse(raw) })).toBe(queryOf(url))
    expect(Object.keys(raw)).toEqual(expect.arrayContaining(['year', 'period', 'report_type', 'normalization', 'currency', 'inflation_adjusted']))
  })

  it('names every setting in one order, the default ones too', async () => {
    expect((await summaryOf('')).url).toBe(
      `https://transparenta.eu/entities/4267117?year=${DEFAULT_SELECTED_YEAR}&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=RON&inflation_adjusted=false`,
    )
    expect((await summaryOf('?lang=en&main_creditor_cui=4305857&month=11&period=MONTH&currency=EUR&year=2025')).url).toBe(
      'https://transparenta.eu/entities/4267117?year=2025&period=MONTH&month=%2211%22&report_type=PRINCIPAL_AGGREGATED&main_creditor_cui=%224305857%22&normalization=total&currency=EUR&inflation_adjusted=false&lang=en',
    )
  })

  it('names current prices for a year with no price index yet, whatever was asked', async () => {
    savedBy(ADJUSTED_EURO)
    const { url, view } = await summaryOf('?year=2026', { notInflationAdjustedYear: 2026, cpiBaseYear: 2025 })

    expect(view).toMatchObject({ currency: 'EUR', inflationAdjusted: false, priceBaseYear: null })
    expect(await readBy(ADJUSTED_EURO, queryOf(url), 'DETAILED')).toMatchObject({ inflation_adjusted: false, currency: 'EUR' })
  })

  it('says which report and creditor were read, also when the address does not', async () => {
    expect((await summaryOf('', { default_report_type: 'SECONDARY_AGGREGATED' })).view).toMatchObject({ reportType: 'SECONDARY_AGGREGATED', mainCreditorCui: null })
    expect((await summaryOf('?report_type=DETAILED&main_creditor_cui=4305857', { default_report_type: 'DETAILED' })).view).toMatchObject({
      reportType: 'DETAILED',
      mainCreditorCui: '4305857',
    })
  })

  it('says what no address can keep: the year of the constant prices', async () => {
    expect((await summaryOf('?year=2024&inflation_adjusted=true', { cpiBaseYear: 2025 })).view).toMatchObject({ inflationAdjusted: true, priceBaseYear: 2025 })
  })

  it('copies nothing else from the address', async () => {
    const { url } = await summaryOf('?view=overview&expenseSearch=popescu&main_creditor_cui=abc&treemap_path=65&utm_source=x&year=2025')

    expect(Object.keys(parseAppSearch(queryOf(url)))).toEqual(['year', 'period', 'report_type', 'normalization', 'currency', 'inflation_adjusted'])
    const { byName, signal } = tools({ search: { view: 'popescu' } })
    expect(await byName('get_entity_summary').execute({}, { signal })).toMatchObject({ url: expect.not.stringContaining('popescu') })
  })
})
