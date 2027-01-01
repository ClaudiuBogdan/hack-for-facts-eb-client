import { Suspense, type ReactNode } from 'react'
import { i18n } from '@lingui/core'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { formatNumber } from '@/lib/utils'
import { act, createTestQueryClient, render, screen, waitFor, within } from '@/test/test-utils'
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
  // „Modifică grupul" asks for them; no step of the history is under test here.
  useRouter: () => ({}),
  useBlocker: () => undefined,
}))
/** Set while the classification names are on their way: as in the browser, the first part that needs one waits for them. */
let namesOnTheirWay: Promise<void> | null = null
vi.mock('@/lib/classifications', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/classifications')>()
  return {
    ...original,
    getClassificationName: (code: string) => {
      if (namesOnTheirWay !== null) throw namesOnTheirWay
      return original.getClassificationName(code)
    },
  }
})
vi.mock('../api/group-institution-search', () => ({ searchGroupInstitutions: async () => [] }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: graphqlQueryMock }))
vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: getChartAnalyticsMock }))
vi.mock('@/lib/api/entity-analytics', () => ({ fetchEntityAnalytics: fetchEntityAnalyticsMock, fetchCompleteAggregatedLineItems: fetchCompleteAggregatedLineItemsMock }))
// The charts draw nothing in jsdom; the page's own logic is under test, as in the entity page's test.
// The evolution's props are kept, to prove the transfers switch leaves it whole.
const trendsPropsMock = vi.fn()
vi.mock('@/components/entities/EntityFinancialTrends', () => ({
  EntityFinancialTrends: (props: unknown) => {
    trendsPropsMock(props)
    return <div data-testid="financial-trends" />
  },
}))
vi.mock('@/components/entities/EntityFinancialTrendsTable', () => ({ EntityFinancialTrendsTable: () => <div data-testid="financial-trends-table" /> }))
// The treemap stands in with its drill path and a button that drills into its first node.
vi.mock('@/components/budget-explorer/BudgetTreemap', () => ({
  BudgetTreemap: ({ data, path, onNodeClick }: { readonly data: readonly { readonly code: string }[]; readonly path: readonly { readonly code: string }[]; readonly onNodeClick: (code: string | null) => void }) => (
    <div data-testid="budget-treemap" data-path={path.map((crumb) => crumb.code).join('>')}>
      <button type="button" onClick={() => onNodeClick(data[0]?.code ?? null)}>
        drill
      </button>
    </div>
  ),
}))
// The grouped lines stand in with the economic codes of the rows they are given.
vi.mock('@/features/challenges/components/analysis/challenge-entity-grouped-line-items', () => ({
  ChallengeEntityGroupedLineItems: ({ lineItems }: { readonly lineItems: readonly { readonly economicClassification: { readonly economic_code: string } | null }[] }) => (
    <div data-testid="grouped-line-items">{lineItems.map((item) => item.economicClassification?.economic_code ?? '').join(' ')}</div>
  ),
}))

const { GroupPage } = await import('./group-page')

const identityNode = (cui: string, name: string) => ({ node: { cui, name, isUat: true, category: 'uat_sector', territorialSirutaCode: null } })
/** The answer to both GraphQL reads the page makes itself: who the members are, and the newest whole year. */
const identities = (...nodes: readonly ReturnType<typeof identityNode>[]) => ({ referencePublicEntities: { edges: nodes }, budgetAsOf: { latestCompleteYear: 2025 } })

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

/** The transfers read's five series (`useEntityTransferFigures`): one point for its period; the year before had no transfers. */
const TRANSFER_SERIES = new Set(['expenses', 'currentTransfers', 'capitalTransfers', 'income', 'incomeTransfers'])
const TRANSFERS_2025: Readonly<Record<string, number>> = { expenses: 23_610_000_000, currentTransfers: 1_000_000_000, capitalTransfers: 480_000_000, income: 23_620_000_000, incomeTransfers: 0 }
const TRANSFERS_2024: Readonly<Record<string, number>> = { expenses: 23_610_000_000 * 0.9, currentTransfers: 0, capitalTransfers: 0, income: 23_620_000_000 * 0.9, incomeTransfers: 0 }
type SeriesInput = { readonly seriesId: string; readonly filter: Readonly<Record<string, unknown>> }
const isTransfersRead = (inputs: readonly SeriesInput[]) => inputs.some(({ seriesId }) => seriesId === 'currentTransfers')
const periodStart = (filter: Readonly<Record<string, unknown>>) => (filter.report_period as { readonly selection: { readonly interval: { readonly start: string } } }).selection.interval.start
const transfersAnswer = (inputs: readonly SeriesInput[]) =>
  inputs.map(({ seriesId, filter }) => {
    const year = periodStart(filter)
    return { seriesId, xAxis: { name: 'Period', type: 'STRING', unit: 'YEAR' }, yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' }, data: [{ x: year, y: (year === '2024' ? TRANSFERS_2024 : TRANSFERS_2025)[seriesId] ?? 0 }] }
  })
/** The transfers reads the page made, by their inputs. */
const transfersReads = (): readonly (readonly SeriesInput[])[] => getChartAnalyticsMock.mock.calls.map(([inputs]) => inputs as readonly SeriesInput[]).filter(isTransfersRead)

/** A key figure as the card shows it; the DOM matcher reads a no-break space as a space. */
const compactFigure = (value: number) => formatNumber(value, 'compact').replace(/\s+/gu, ' ')

const memberNode = (cui: string, total: number) => ({ entity_cui: cui, population: 300_000, amount: total, total_amount: total })

function renderPage(cuis: readonly string[], tooMany = false) {
  return render(<GroupPage cuis={cuis} tooMany={tooMany} />, { queryClient: createTestQueryClient() })
}

const analyticsMocks = () => [getChartAnalyticsMock, fetchEntityAnalyticsMock, fetchCompleteAggregatedLineItemsMock]

/** The evolution by category's series: the only reads by functional chapter, besides the transfers read's income transfers. */
const categoryReads = (): readonly SeriesInput[] =>
  getChartAnalyticsMock.mock.calls
    .map(([inputs]) => inputs as readonly SeriesInput[])
    .filter((inputs) => !isTransfersRead(inputs))
    .flat()
    .filter((input) => input.filter.functional_prefixes !== undefined)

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
    namesOnTheirWay = null
    for (const mock of [graphqlQueryMock, navigateMock, trendsPropsMock, ...analyticsMocks()]) mock.mockReset()
    getChartAnalyticsMock.mockImplementation(async (inputs: readonly SeriesInput[]) => (isTransfersRead(inputs) ? transfersAnswer(inputs) : seriesAnswer(inputs)))
    fetchCompleteAggregatedLineItemsMock.mockResolvedValue({
      nodes: [
        { fn_c: '65.02', fn_n: 'Învățământ', ec_c: '51.01.01', ec_n: 'Transferuri curente', amount: 1_000_000_000, count: 1 },
        { fn_c: '84.02', fn_n: 'Transporturi', ec_c: '51.02.12', ec_n: 'Transferuri de capital', amount: 480_000_000, count: 1 },
        { fn_c: '65.02', fn_n: 'Învățământ', ec_c: '10.01.01', ec_n: 'Salarii de bază', amount: 22_130_000_000, count: 7 },
      ],
    })
  })

  describe('on the first day of a new year, with December not reported yet', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T08:00:00Z') })
      search = {}
      fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })
      getChartAnalyticsMock.mockImplementation(async (inputs: readonly SeriesInput[]) =>
        isTransfersRead(inputs) ? transfersAnswer(inputs) : seriesAnswer(inputs).map((series) => ({ ...series, data: series.data.map(({ x, y }) => ({ x: String(Number(x) + 1), y })) })),
      )
    })
    afterEach(() => {
      vi.useRealTimers()
    })
    const answerWholeYear = (latestCompleteYear: number | null) =>
      graphqlQueryMock.mockImplementation(async (query: string) =>
        query.includes('budgetAsOf') ? { budgetAsOf: { latestCompleteYear } } : identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')),
      )

    it('keeps the year partial while the API calls only the year before whole: marked, and compared with nothing', async () => {
      answerWholeYear(2025)

      renderPage(['4267117', '4505359'])

      expect((await screen.findAllByText(/2026 \(parțial\)/u)).length).toBeGreaterThan(0)
      expect(await screen.findByText(compactFigure(SERIES_VALUES.income ?? 0), { exact: false })).toBeInTheDocument()
      expect(screen.queryByText(/11,11%/u)).toBeNull()
      // The evolution and its table take the same year, not the calendar's.
      expect(trendsPropsMock).toHaveBeenLastCalledWith(expect.objectContaining({ latestCompleteYear: 2025 }))
    })

    it('compares the year with the one before once the API calls it whole', async () => {
      answerWholeYear(2026)

      renderPage(['4267117', '4505359'])

      expect((await screen.findAllByText(/11,11%/u)).length).toBeGreaterThan(0)
      expect(screen.queryByText(/parțial/u)).toBeNull()
    })

    it.each([
      ['has not answered yet', () => new Promise(() => {})],
      ['cannot be read', () => Promise.reject(new Error('API down'))],
      ['does not say', () => Promise.resolve({ budgetAsOf: { latestCompleteYear: null } })],
    ])('never takes the year just ended as whole on its own: the API %s', async (_case, answer) => {
      graphqlQueryMock.mockImplementation((query: string) =>
        query.includes('budgetAsOf') ? answer() : Promise.resolve(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1'))),
      )

      renderPage(['4267117', '4505359'])

      expect((await screen.findAllByText(/2026 \(parțial\)/u)).length).toBeGreaterThan(0)
      expect(await screen.findByText(compactFigure(SERIES_VALUES.income ?? 0), { exact: false })).toBeInTheDocument()
      expect(screen.queryByText(/11,11%/u)).toBeNull()
      expect(trendsPropsMock).toHaveBeenLastCalledWith(expect.objectContaining({ latestCompleteYear: 2025 }))
    })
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
    // The title counts the one confirmed member, never the address's two codes.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Grup de 1 instituție publică$/u)
    expect(screen.getByRole('status')).toHaveTextContent('999999991')
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    for (const mock of analyticsMocks()) expect(mock).not.toHaveBeenCalled()
  })

  it('titles the too-few page without a count when no code is a known institution', async () => {
    graphqlQueryMock.mockResolvedValue(identities())

    renderPage(['999999991', '999999992'])

    expect(await screen.findByText('Un grup are nevoie de cel puțin două instituții publice.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Grup de instituții publice$/u)
  })

  it.each([
    [{ year: 2025 }, 'Arată doar instituțiile din grup'],
    [{ year: 2025, report_type: 'DETAILED' as const }, 'Include instituțiile finanțate'],
  ])('words the report-kind pill for a group (%o)', async (view, label) => {
    search = view
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderPage(['4267117', '4505359'])

    expect(await screen.findByRole('button', { name: label })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /entitatea/u })).not.toBeInTheDocument()
  })

  it('words the period menu’s report kinds for a group', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderPage(['4267117', '4505359'])

    await userEvent.click(await screen.findByRole('button', { name: /Deschide filtrele de raportare/u }))
    expect(await screen.findByText('Instituțiile + cele finanțate')).toBeInTheDocument()
    expect(screen.getByText('Doar instituțiile din grup')).toBeInTheDocument()
    expect(screen.queryByText('Entitate + instituții')).not.toBeInTheDocument()
  })

  it('sends every money read for the confirmed members only, never a code left out', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [memberNode('4267117', 10_000), memberNode('4505359', 5_000)] })

    renderPage(['4267117', '4505359', '999999991'])

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^Grup de 2 instituții publice$/u)
    expect(await screen.findByText('66,7%')).toBeInTheDocument()
    expect(await screen.findByTestId('grouped-line-items')).toBeInTheDocument()
    await waitFor(() => expect(categoryReads()).not.toHaveLength(0))
    await waitFor(() => expect(transfersReads()).toHaveLength(1))
    // Series, population, transfers and the evolution by category; the members' amounts; the breakdown rows.
    const chartFilters = getChartAnalyticsMock.mock.calls.flatMap(([inputs]) => (inputs as readonly SeriesInput[]).map(({ filter }) => filter))
    const filters = [
      ...chartFilters,
      ...fetchEntityAnalyticsMock.mock.calls.map(([input]) => (input as { readonly filter: Readonly<Record<string, unknown>> }).filter),
      ...fetchCompleteAggregatedLineItemsMock.mock.calls.map(([filter]) => filter as Readonly<Record<string, unknown>>),
    ]
    expect(new Set(chartFilters.map((filter) => filter.normalization))).toEqual(new Set(['total', 'per_capita']))
    for (const filter of filters) expect(filter.entity_cuis).toEqual(['4267117', '4505359'])
    // The code left out is still named.
    expect(screen.getByText(/999999991/u)).toBeInTheDocument()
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

  it('stays on the screen, an open window with it, while the classification names are on their way', async () => {
    let namesHere = () => {}
    namesOnTheirWay = new Promise((resolve) => {
      namesHere = () => {
        namesOnTheirWay = null
        resolve()
      }
    })
    let rowsHere: (rows: unknown) => void = () => undefined
    fetchCompleteAggregatedLineItemsMock.mockReturnValue(new Promise((resolve) => (rowsHere = resolve)))
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [memberNode('4267117', 10_000), memberNode('4505359', 5_000)] })
    const user = userEvent.setup()
    // As the route: a part that waits with no boundary of its own hides everything.
    render(
      <Suspense fallback={<p>Pagina așteaptă</p>}>
        <GroupPage cuis={['4267117', '4505359']} tooMany={false} />
      </Suspense>,
      { queryClient: createTestQueryClient() },
    )
    await user.click(await screen.findByRole('button', { name: 'Modifică grupul' }))
    const field = within(screen.getByRole('dialog')).getByRole('combobox')
    await user.type(field, 'cluj')

    // The rows come, and need the names.
    await act(async () => rowsHere({ nodes: [{ fn_c: '65.02', fn_n: 'Învățământ', ec_c: '10.01.01', ec_n: 'Salarii de bază', amount: 1_000, count: 1 }] }))
    await user.type(field, ' napoca')

    expect(screen.queryByText('Pagina așteaptă')).not.toBeInTheDocument()
    expect(field).toHaveValue('cluj napoca')
    expect(field).toHaveFocus()
    // Behind the window the page has no roles.
    expect(screen.getByRole('heading', { level: 1, hidden: true })).toBeVisible()
    expect(screen.getByTestId('entity-group-members')).toBeVisible()
    const waiting = screen.getAllByTestId('entity-group-breakdown').filter((card) => card.style.display !== 'none')
    expect(waiting).toHaveLength(1)
    expect(waiting[0]).toHaveTextContent('Distribuția cheltuielilor')
    expect(waiting[0]?.querySelector('[aria-busy="true"]')).toBeVisible()
    expect(screen.queryByTestId('budget-treemap')).not.toBeInTheDocument()
    // What stands in for the breakdown is dropped as the names come: a choice made in it would be forgotten.
    const choices = () =>
      screen
        .getAllByRole('button', { name: /^(?:Arată (?:venituri|pe ce s-au cheltuit banii)|Show (?:revenue|top economic categories))$/u, hidden: true })
        .filter((button) => button.closest('[style*="display: none"]') === null)
    expect(choices()).toHaveLength(4)
    for (const button of choices()) expect(button).toBeDisabled()

    await act(async () => namesHere())
    expect(await screen.findByTestId('budget-treemap')).toBeVisible()
    expect(choices()).toHaveLength(4)
    for (const button of choices()) expect(button).toBeEnabled()
    expect(screen.getByTestId('entity-group-breakdown').querySelector('[aria-busy="true"]')).toBeNull()
    expect(field).toHaveValue('cluj napoca')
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

  it('leaves the evolution’s data table to the evolution card (one table, not two)', async () => {
    graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderPage(['4267117', '4505359'])

    expect(await screen.findByTestId('financial-trends')).toBeInTheDocument()
    // The card renders its own table (stubbed here with the card); the page adds none.
    expect(screen.queryByTestId('financial-trends-table')).not.toBeInTheDocument()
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

  describe('the period’s keys in the address', () => {
    type Next = (previous: GroupSearch) => GroupSearch
    const nextSearch = (): Next => (navigateMock.mock.calls[0]?.[0] as { readonly search: Next }).search
    /** Renders the page at an address and clicks a period kind in the header's menu. */
    const pickPeriod = async (label: 'Anual' | 'Lunar') => {
      graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
      fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })
      renderPage(['4267117', '4505359'])
      await userEvent.click(await screen.findByRole('button', { name: /Deschide filtrele de raportare/u }))
      await userEvent.click(await screen.findByText(label))
      await waitFor(() => expect(navigateMock).toHaveBeenCalled())
    }

    it.each([
      ['the quarter in the address when the month view', 'MONTH' as const],
      ['the month in the address when the quarter view', 'QUARTER' as const],
    ])('keeps %s changes something else', async (_case, period) => {
      search = { year: 2025, period, month: '05', quarter: 'Q3' }
      graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
      fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })
      renderPage(['4267117', '4505359'])

      const [pill] = await screen.findAllByRole('button', { name: 'Arată per capita' })
      if (pill === undefined) throw new Error('No per-inhabitant pill.')
      await userEvent.click(pill)

      expect(nextSearch()(search)).toEqual({ year: 2025, period, month: '05', quarter: 'Q3', normalization: 'per_capita' })
    })

    it('keeps the quarter when the reader goes from the quarter view to the month view', async () => {
      search = { year: 2025, period: 'QUARTER', quarter: 'Q3' }
      await pickPeriod('Lunar')

      expect(nextSearch()(search)).toEqual({ year: 2025, period: 'MONTH', month: '09', quarter: 'Q3' })
    })

    it('writes no quarter for the month view when the address has none', async () => {
      search = { year: 2025 }
      await pickPeriod('Lunar')

      const next = nextSearch()(search)
      expect(next).toMatchObject({ period: 'MONTH', month: '01' })
      expect(next).not.toHaveProperty('quarter')
    })

    it('keeps the quarter when the reader goes back to the year view', async () => {
      search = { year: 2025, period: 'QUARTER', quarter: 'Q3' }
      await pickPeriod('Anual')

      const next = nextSearch()(search)
      expect(next).toEqual({ year: 2025, quarter: 'Q3' })
      expect(next).not.toHaveProperty('month')
    })
  })

  describe('transfers', () => {
    const twoMembers = () => {
      graphqlQueryMock.mockResolvedValue(identities(identityNode('4267117', 'MUNICIPIUL BUCURESTI'), identityNode('4505359', 'SECTORUL 1')))
      fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [memberNode('4267117', 10_000), memberNode('4505359', 5_000)] })
    }
    const money = (value: number) => `${compactFigure(value)} RON`
    /** The key-figure cards in order (income, expenses, income − expenses), found from a figure on them. */
    const cardsOf = (figure: HTMLElement) => {
      const section = figure.closest('section')
      if (section === null) throw new Error('No key-figure section.')
      return [...section.children] as HTMLElement[]
    }

    it('reads them as included without the key: the line above the key figures, the whole expenses, one transfers read', async () => {
      twoMembers()
      renderPage(['4267117', '4505359'])

      const line = await screen.findByTestId('explainer-transfers-line')
      await waitFor(() => expect(line).toHaveTextContent(`Cheltuielile includ ${money(1_480_000_000)} transferuri către alte bugete (6,3%). Exclude transferurile`))
      expect(within(line).getByRole('button', { name: 'Exclude transferurile' })).toBeInTheDocument()
      const income = await screen.findByText(compactFigure(23_620_000_000))
      expect(line.compareDocumentPosition(income) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const [, expenses, balance] = cardsOf(income)
      expect(expenses).toHaveTextContent(compactFigure(23_610_000_000))
      expect(balance).toHaveTextContent(compactFigure(10_000_000))
      expect(screen.queryByText('fără transferuri')).not.toBeInTheDocument()
      expect(screen.queryByText('cu transferuri')).not.toBeInTheDocument()

      // The breakdown keeps the transfer rows.
      expect(await screen.findByTestId('grouped-line-items')).toHaveTextContent('51.01.01 51.02.12 10.01.01')
      // One read for the transfers, with the page's report kind, period and normalization; no year before while included.
      expect(transfersReads()).toHaveLength(1)
      expect(new Set(transfersReads()[0]?.map(({ seriesId }) => seriesId))).toEqual(TRANSFER_SERIES)
      for (const { filter } of transfersReads()[0] ?? []) {
        expect(filter.report_type).toBe('Executie bugetara agregata la nivel de ordonator principal')
        expect(filter.report_period).toEqual({ type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } })
        expect(filter.normalization).toBe('total')
        expect(filter.entity_cuis).toEqual(['4267117', '4505359'])
      }
    })

    it('with ?transferFilter=no-transfers shows expenses without them, income and the balance whole, and compares like with like', async () => {
      search = { year: 2025, transferFilter: 'no-transfers' }
      twoMembers()
      renderPage(['4267117', '4505359'])

      const line = await screen.findByTestId('explainer-transfers-line')
      await waitFor(() => expect(line).toHaveTextContent(`Cheltuielile sunt arătate fără cele ${money(1_480_000_000)} transferuri către alte bugete. Soldul rămâne pe cifrele întregi. Include transferurile`))
      expect(within(line).getByRole('button', { name: 'Include transferurile' })).toBeInTheDocument()
      const [income, expenses, balance] = cardsOf(await screen.findByText(compactFigure(22_130_000_000)))
      expect(income).toHaveTextContent(compactFigure(23_620_000_000))
      expect(income).toHaveTextContent('fără schimbare')
      expect(expenses).toHaveTextContent('fără transferuri')
      expect(balance).toHaveTextContent(compactFigure(10_000_000))
      expect(balance).toHaveTextContent('cu transferuri')
      expect(within(balance as HTMLElement).getByRole('button', { name: 'De ce soldul nu se schimbă' })).toBeInTheDocument()
      // The expenses' change compares without transfers both years: 22,13 bn against 2024's 21,249 bn (no transfers then).
      const change = ((22_130_000_000 - 23_610_000_000 * 0.9) / (23_610_000_000 * 0.9)) * 100
      await waitFor(() => expect(expenses).toHaveTextContent(`+${formatNumber(change, 'standard')}%`))
      expect(transfersReads().map((inputs) => periodStart(inputs[0]?.filter ?? {})).sort()).toEqual(['2024', '2025'])

      // The breakdown leaves the transfer codes out of expenses.
      await waitFor(() => expect(screen.getByTestId('grouped-line-items')).toHaveTextContent(/^10\.01\.01$/u))
      // The evolution and the members stay whole.
      expect(trendsPropsMock).toHaveBeenLastCalledWith(expect.objectContaining({ expenseTrend: expect.objectContaining({ data: expect.arrayContaining([{ x: '2025', y: 23_610_000_000 }]) }) }))
      expect(await screen.findByText('66,7%')).toBeInTheDocument()
    })

    it('labels the pending transfers without claiming they are included', async () => {
      twoMembers()
      getChartAnalyticsMock.mockImplementation((inputs: readonly SeriesInput[]) => (isTransfersRead(inputs) ? new Promise(() => undefined) : Promise.resolve(seriesAnswer(inputs))))
      renderPage(['4267117', '4505359'])

      const line = await screen.findByTestId('explainer-transfers-line')
      expect(line).toHaveAttribute('aria-busy', 'true')
      expect(line).toHaveTextContent(/^Transferuri către alte bugete$/u)
    })

    it('shows the reported absence of transfers once a zero is available', async () => {
      search = { year: 2024 }
      twoMembers()
      renderPage(['4267117', '4505359'])

      const line = await screen.findByTestId('explainer-transfers-line')
      await waitFor(() => expect(line).toHaveTextContent('cheltuielile nu includ transferuri către alte bugete'))
      expect(line).not.toHaveAttribute('aria-busy', 'true')
      expect(within(line).queryByRole('button')).not.toBeInTheDocument()
    })

    describe('with transfer rows that add up to zero (+100 and −100)', () => {
      beforeEach(() => {
        twoMembers()
        const netZero: Readonly<Record<string, number>> = { ...TRANSFERS_2025, currentTransfers: 100, capitalTransfers: -100 }
        getChartAnalyticsMock.mockImplementation(async (inputs: readonly SeriesInput[]) =>
          isTransfersRead(inputs) ? transfersAnswer(inputs).map((series) => ({ ...series, data: series.data.map((point) => ({ ...point, y: netZero[series.seriesId] ?? 0 })) })) : seriesAnswer(inputs),
        )
        fetchCompleteAggregatedLineItemsMock.mockResolvedValue({
          nodes: [
            { fn_c: '65.02', fn_n: 'Învățământ', ec_c: '51.01.01', ec_n: 'Transferuri curente', amount: 100, count: 1 },
            { fn_c: '84.02', fn_n: 'Transporturi', ec_c: '51.02.12', ec_n: 'Transferuri de capital', amount: -100, count: 1 },
            { fn_c: '65.02', fn_n: 'Învățământ', ec_c: '10.01.01', ec_n: 'Salarii de bază', amount: 23_610_000_000, count: 7 },
          ],
        })
      })

      it.each([
        ['leaves both out of the breakdown when transfers are left out', { year: 2025, transferFilter: 'no-transfers' as const }, /^10\.01\.01$/u],
        ['keeps both in the breakdown without the key', { year: 2025 }, /^51\.01\.01 51\.02\.12 10\.01\.01$/u],
      ])('%s, and the cards do not change', async (_case, view, codes) => {
        search = view
        renderPage(['4267117', '4505359'])

        // The transfers read has answered: a zero sum.
        await waitFor(() => expect(screen.getByTestId('explainer-transfers-line')).toHaveTextContent('nu e nimic de exclus'))
        await waitFor(() => expect(screen.getByTestId('grouped-line-items')).toHaveTextContent(codes))
        const [income, expenses, balance] = cardsOf(await screen.findByText(compactFigure(23_620_000_000)))
        expect(income).not.toHaveTextContent('fără schimbare')
        expect(expenses).toHaveTextContent(compactFigure(23_610_000_000))
        expect(expenses).not.toHaveTextContent('fără transferuri')
        expect(balance).toHaveTextContent(compactFigure(10_000_000))
        expect(balance).not.toHaveTextContent('cu transferuri')
      })
    })

    it('keeps the breakdown whole, as the cards, when transfers are left out but their read failed', async () => {
      search = { year: 2025, transferFilter: 'no-transfers' }
      twoMembers()
      getChartAnalyticsMock.mockImplementation((inputs: readonly SeriesInput[]) => (isTransfersRead(inputs) ? Promise.reject(new Error('API down')) : Promise.resolve(seriesAnswer(inputs))))
      renderPage(['4267117', '4505359'])

      await screen.findByText('Transferurile nu sunt disponibile pentru aceste date.')
      const [, expenses] = cardsOf(await screen.findByText(compactFigure(23_620_000_000)))
      expect(expenses).toHaveTextContent(compactFigure(23_610_000_000))
      // The transfer rows stay, as the expenses card's whole figure.
      await waitFor(() => expect(screen.getByTestId('grouped-line-items')).toHaveTextContent('51.01.01 51.02.12 10.01.01'))
    })

    it.each([
      ['fails', () => Promise.reject(new Error('API down'))],
      ['has no expense rows', (inputs: readonly SeriesInput[]) => Promise.resolve(transfersAnswer(inputs).map((series) => ({ ...series, data: [] })))],
    ])('shows no line while included when the transfers read %s; left out, it says so with the way back', async (_case, answer) => {
      twoMembers()
      getChartAnalyticsMock.mockImplementation((inputs: readonly SeriesInput[]) => (isTransfersRead(inputs) ? answer(inputs) : Promise.resolve(seriesAnswer(inputs))))
      const { unmount } = renderPage(['4267117', '4505359'])

      await screen.findByText(compactFigure(23_620_000_000))
      await waitFor(() => expect(transfersReads()).toHaveLength(1))
      await waitFor(() => expect(screen.queryByTestId('explainer-transfers-line')).not.toBeInTheDocument())
      unmount()

      search = { year: 2025, transferFilter: 'no-transfers' }
      renderPage(['4267117', '4505359'])
      const line = await screen.findByText('Transferurile nu sunt disponibile pentru aceste date.')
      expect(within(line).getByRole('button', { name: 'Include transferurile' })).toBeInTheDocument()
      // Nothing to leave out: the expenses stay whole, with no note.
      const [, expenses] = cardsOf(await screen.findByText(compactFigure(23_620_000_000)))
      expect(expenses).toHaveTextContent(compactFigure(23_610_000_000))
      expect(expenses).not.toHaveTextContent('fără transferuri')
    })

    it('writes ?transferFilter=no-transfers on „Exclude transferurile" and removes it on „Include transferurile", keeping every other key', async () => {
      search = { year: 2025, name: 'Zona', map: 'income' }
      twoMembers()
      const { unmount } = renderPage(['4267117', '4505359'])

      await userEvent.click(await screen.findByRole('button', { name: 'Exclude transferurile' }))
      const { search: exclude } = navigateMock.mock.calls[0]?.[0] as { readonly search: (previous: GroupSearch) => GroupSearch }
      expect(exclude({ year: 2025, name: 'Zona', map: 'income', report_type: 'DETAILED' })).toEqual({ year: 2025, name: 'Zona', map: 'income', report_type: 'DETAILED', transferFilter: 'no-transfers' })
      unmount()

      search = { year: 2025, name: 'Zona', map: 'income', transferFilter: 'no-transfers' }
      renderPage(['4267117', '4505359'])
      await userEvent.click(await screen.findByRole('button', { name: 'Include transferurile' }))
      const { search: include } = navigateMock.mock.calls[1]?.[0] as { readonly search: (previous: GroupSearch) => GroupSearch }
      const next = include({ year: 2025, name: 'Zona', map: 'income', report_type: 'DETAILED', transferFilter: 'no-transfers' })
      expect(next).toEqual({ year: 2025, name: 'Zona', map: 'income', report_type: 'DETAILED' })
      expect(next.transferFilter).toBeUndefined()
    })

    it('starts the breakdown from its top when transfers go out or back in', async () => {
      twoMembers()
      const { rerender } = renderPage(['4267117', '4505359'])
      const treemap = await screen.findByTestId('budget-treemap')
      await userEvent.click(within(treemap).getByRole('button', { name: 'drill' }))
      await waitFor(() => expect(screen.getByTestId('budget-treemap').dataset.path).not.toBe(''))

      search = { year: 2025, transferFilter: 'no-transfers' }
      rerender(<GroupPage cuis={['4267117', '4505359']} tooMany={false} />)
      await waitFor(() => expect(screen.getByTestId('budget-treemap').dataset.path).toBe(''))

      await userEvent.click(within(screen.getByTestId('budget-treemap')).getByRole('button', { name: 'drill' }))
      await waitFor(() => expect(screen.getByTestId('budget-treemap').dataset.path).not.toBe(''))
      search = { year: 2025 }
      rerender(<GroupPage cuis={['4267117', '4505359']} tooMany={false} />)
      await waitFor(() => expect(screen.getByTestId('budget-treemap').dataset.path).toBe(''))
    })

    it('goes to the side its button names, also from a drill that crossed to the other one by itself', async () => {
      twoMembers()
      fetchCompleteAggregatedLineItemsMock.mockResolvedValue({ nodes: [{ fn_c: '65.02.04', fn_n: 'Învățământ secundar', ec_c: '10.01.01', ec_n: 'Salarii de bază', amount: 1_000, count: 1 }] })
      renderPage(['4267117', '4505359'])
      const drill = async (times: number) => {
        for (let step = 0; step < times; step += 1) await userEvent.click(within(await screen.findByTestId('budget-treemap')).getByRole('button', { name: 'drill' }))
      }
      const breakdown = within(await screen.findByTestId('entity-group-breakdown'))
      // Chapter, subchapter, paragraph: from there the treemap shows what the paragraph's money was spent on.
      await drill(3)
      expect(screen.getByTestId('budget-treemap').dataset.path).toContain('65.02.04')
      await userEvent.click(await breakdown.findByRole('button', { name: /^(?:Arată cum s-au cheltuit banii|Show how the money was spent)$/u }))
      await waitFor(() => expect(screen.getByTestId('budget-treemap').dataset.path).toBe(''))
      expect(breakdown.getByRole('button', { name: /^(?:Arată pe ce s-au cheltuit banii|Show where the money was spent)$/u })).toBeInTheDocument()
    })
  })
})
