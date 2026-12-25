import { describe, expect, it, vi } from 'vitest'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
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
      url: 'https://transparenta.eu/entities/4267117?year=2025',
      markdownUrl: 'https://transparenta.eu/entities/4267117.md?year=2025',
    })
    expect(JSON.stringify(result)).not.toContain('Not on the page')
  })

  it('keeps the explicit scope on both citations and drops unrelated keys', async () => {
    const { byName, signal } = tools({ search: { year: 2024, report_type: 'DETAILED', main_creditor_cui: '4267117', inflation_adjusted: false, other: 'ignored' } })
    const suffix = '?year=2024&report_type=DETAILED&main_creditor_cui=4267117&inflation_adjusted=false'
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
      url: 'https://transparenta.eu/entities/4267117?year=2025',
    })
  })

  it('gives the evolution series with the current year marked partial', async () => {
    const { byName, signal } = tools()

    expect(await byName('get_entity_budget_evolution').execute({}, { signal })).toEqual({
      status: 'ready',
      unit: 'RON',
      periods: [
        { period: '2025', revenue: 100, spending: 90, balance: 10, partial: false },
        { period: '2026', revenue: 70, spending: 60, balance: 10, partial: true },
      ],
    })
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
    expect(result.url).toBe('https://transparenta.eu/entities/4267117?view=ins')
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
