import type { ReactNode } from 'react'
import { i18n } from '@lingui/core'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { formatNumber } from '@/lib/utils'
import { createTestQueryClient, render, screen, waitFor, within } from '@/test/test-utils'
import type { GroupSearch } from '../lib/group-search'

const graphqlQueryMock = vi.fn()
const getChartAnalyticsMock = vi.fn()
const fetchEntityAnalyticsMock = vi.fn()
const fetchCompleteAggregatedLineItemsMock = vi.fn()
const navigateMock = vi.fn()
let search: GroupSearch = {}

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className }: { readonly children: ReactNode; readonly className?: string }) => (
    <a className={className} href="/entities">
      {children}
    </a>
  ),
  useSearch: () => search,
  useNavigate: () => navigateMock,
}))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: graphqlQueryMock }))
vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: getChartAnalyticsMock }))
vi.mock('@/lib/api/entity-analytics', () => ({ fetchEntityAnalytics: fetchEntityAnalyticsMock, fetchCompleteAggregatedLineItems: fetchCompleteAggregatedLineItemsMock }))
// The charts draw nothing in jsdom; the page's own logic is under test, as in the entity page's test.
vi.mock('@/components/entities/EntityFinancialTrends', () => ({ EntityFinancialTrends: () => <div data-testid="financial-trends" /> }))
vi.mock('@/components/entities/EntityFinancialTrendsTable', () => ({ EntityFinancialTrendsTable: () => <div data-testid="financial-trends-table" /> }))
vi.mock('@/components/budget-explorer/BudgetTreemap', () => ({ BudgetTreemap: () => <div data-testid="budget-treemap" /> }))
vi.mock('@/features/challenges/components/analysis/challenge-entity-grouped-line-items', () => ({ ChallengeEntityGroupedLineItems: () => <div data-testid="grouped-line-items" /> }))

const { GroupPage } = await import('./group-page')

const identityNode = (cui: string, name: string) => ({ node: { cui, name, isUat: true, category: 'uat_sector', territorialSirutaCode: null } })
const identities = (...nodes: readonly ReturnType<typeof identityNode>[]) => ({ referencePublicEntities: { edges: nodes } })

const SERIES_VALUES: Readonly<Record<string, number>> = { income: 23_620_000_000, expense: 23_610_000_000, total: 23_610_000_000, 'per-capita': 11_115 }
const seriesAnswer = (inputs: readonly { readonly seriesId: string }[]) =>
  inputs.map(({ seriesId }) => ({
    seriesId,
    xAxis: { name: 'Period', type: 'STRING', unit: 'YEAR' },
    yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
    data: [
      { x: '2024', y: (SERIES_VALUES[seriesId] ?? 0) * 0.9 },
      { x: '2025', y: SERIES_VALUES[seriesId] ?? 0 },
    ],
  }))

/** A key figure as the card shows it; the DOM matcher reads a no-break space as a space. */
const compactFigure = (value: number) => formatNumber(value, 'compact').replace(/\s+/gu, ' ')

const memberNode = (cui: string, total: number) => ({ entity_cui: cui, population: 300_000, amount: total, total_amount: total })

function renderPage(cuis: readonly string[], tooMany = false) {
  return render(<GroupPage cuis={cuis} tooMany={tooMany} />, { queryClient: createTestQueryClient() })
}

const analyticsMocks = () => [getChartAnalyticsMock, fetchEntityAnalyticsMock, fetchCompleteAggregatedLineItemsMock]

type SeriesInput = { readonly seriesId: string; readonly filter: Readonly<Record<string, unknown>> }
/** The evolution by category's series: the only reads by functional chapter. */
const categoryReads = (): readonly SeriesInput[] =>
  getChartAnalyticsMock.mock.calls.flatMap(([inputs]) => inputs as readonly SeriesInput[]).filter((input) => input.filter.functional_prefixes !== undefined)

describe('GroupPage', () => {
  // The page's figures in Romanian („43,3%"), as the app formats them for a Romanian reader.
  const locale = Object.getOwnPropertyDescriptor(i18n, 'locale')
  beforeAll(() => {
    Object.defineProperty(i18n, 'locale', { value: 'ro', configurable: true })
  })
  afterAll(() => {
    if (locale) Object.defineProperty(i18n, 'locale', locale)
  })

  beforeEach(() => {
    search = { year: 2025 }
    for (const mock of [graphqlQueryMock, navigateMock, ...analyticsMocks()]) mock.mockReset()
    getChartAnalyticsMock.mockImplementation(async (inputs: readonly { readonly seriesId: string }[]) => seriesAnswer(inputs))
    fetchCompleteAggregatedLineItemsMock.mockResolvedValue({ nodes: [{ fn_c: '65.02', fn_n: 'Învățământ', ec_c: '51.01.01', ec_n: 'Transferuri', amount: 1_480_000_000, count: 1 }] })
  })

  it('says a group has at most 100 institutions, and reads nothing', () => {
    const cuis = Array.from({ length: 101 }, (_, index) => String(1_000_001 + index))

    renderPage(cuis, true)

    expect(screen.getByText('Un grup poate avea cel mult 100 de instituții. Adresa are 101.')).toBeInTheDocument()
    expect(graphqlQueryMock).not.toHaveBeenCalled()
    for (const mock of analyticsMocks()) expect(mock).not.toHaveBeenCalled()
  })

  it('says a group needs two institutions, names the code left out, and reads no money', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI')))

    renderPage(['4267117', '999999991'])

    expect(await screen.findByText('Un grup are nevoie de cel puțin două instituții publice.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('999999991')
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    for (const mock of analyticsMocks()) expect(mock).not.toHaveBeenCalled()
  })

  it('lists a member with no report last, marked, and shows the series’ expenses as the key figure', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('15531230', 'ADMINISTRATIA SPITALELOR')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [memberNode('4267117', 23_610_000_000)] })

    renderPage(['4267117', '15531230'])

    expect(await screen.findByText('fără raport de acest tip')).toBeInTheDocument()
    const rows = within(screen.getByTestId('entity-group-members')).getAllByRole('listitem')
    expect(rows[1]).toHaveTextContent('Administratia Spitalelor')
    expect(rows[1]).toHaveTextContent('fără raport de acest tip')
    expect(await screen.findByText(compactFigure(23_610_000_000))).toBeInTheDocument()
    expect(screen.getByText(compactFigure(23_620_000_000))).toBeInTheDocument()
  })

  it('keeps the key figures and the members when the breakdown fails, with a retry in the breakdown', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [memberNode('4267117', 10_000), memberNode('4505359', 5_000)] })
    fetchCompleteAggregatedLineItemsMock.mockRejectedValue(new Error('API down'))

    renderPage(['4267117', '4505359'])

    const breakdown = await screen.findByTestId('entity-group-breakdown')
    expect(await within(breakdown).findByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    expect(await screen.findByText(compactFigure(23_610_000_000))).toBeInTheDocument()
    expect(await screen.findByText('66,7%')).toBeInTheDocument()
    expect(within(screen.getByTestId('entity-group-members')).getAllByRole('listitem')).toHaveLength(2)
  })

  it('names the group and its members’ count, with the combined population', async () => {
    search = { year: 2025, name: 'București cu sectoare' }
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderPage(['4267117', '4505359'])

    expect(await screen.findByRole('heading', { level: 1, name: 'București cu sectoare' })).toBeInTheDocument()
    expect(screen.getByText('Grup de 2 instituții publice')).toBeInTheDocument()
    expect(await screen.findByText(`${formatNumber(Math.round(23_610_000_000 / 11_115), 'standard')} locuitori`)).toBeInTheDocument()
  })

  it('reads the evolution by category for the whole list, with one report kind and no main creditor', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderPage(['4267117', '4505359'])

    expect(await screen.findByText('Evoluția Cheltuielilor')).toBeInTheDocument()
    await waitFor(() => expect(categoryReads()).not.toHaveLength(0))
    for (const { filter } of categoryReads()) {
      expect(filter.entity_cuis).toEqual(['4267117', '4505359'])
      expect(filter.report_type).toBe('Executie bugetara agregata la nivel de ordonator principal')
      expect(filter.account_category).toBe('ch')
      expect(filter).not.toHaveProperty('main_creditor_cui')
    }
  })

  it('writes a change into the address keeping every other key, and no default', async () => {
    search = { year: 2025, name: 'Zona', map: 'income' }
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })
    renderPage(['4267117', '4505359'])

    const pills = await screen.findAllByRole('button', { name: 'Arată per capita' })
    pills[0]?.click()

    expect(navigateMock).toHaveBeenCalledWith(expect.objectContaining({ replace: true }))
    const { search: next } = navigateMock.mock.calls[0]?.[0] as { readonly search: (previous: GroupSearch) => GroupSearch }
    expect(next({ year: 2025, name: 'Zona', map: 'income', report_type: 'DETAILED' })).toEqual({ year: 2025, name: 'Zona', map: 'income', report_type: 'DETAILED', normalization: 'per_capita' })
  })
})
