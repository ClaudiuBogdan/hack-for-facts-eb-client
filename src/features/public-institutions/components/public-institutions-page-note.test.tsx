import { renderToString } from 'react-dom/server'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import type { AnalyticsFilterType } from '@/schemas/charts'
import { figuresQueryOptions } from '../api/public-institutions-queries'
import type { PublicInstitutionsState } from '../hooks/use-public-institutions-page'
import { figuresRead, PRINCIPAL_REPORT, SECONDARY_REPORT, yearPeriod, type Measure } from '../lib/public-institutions-selection'

/**
 * What the figures cover, in words beside them and in the server's answer: a total of every institution can count
 * transfers between budgets twice; an amount per inhabitant names the population it is divided by. Until now the
 * first was said only in a pop-up of the breakdown, which the browser draws, and the second nowhere on the page.
 */

vi.mock('./public-institutions-head', () => ({ PublicInstitutionsHead: () => <div data-testid="head" /> }))
vi.mock('./public-institutions-ranking', () => ({ PublicInstitutionsRanking: () => <div data-testid="ranking" /> }))
vi.mock('./public-institutions-breakdown', () => ({ PublicInstitutionsBreakdown: () => <div data-testid="breakdown" /> }))
vi.mock('./public-institutions-figures', () => ({ PublicInstitutionsFigures: () => <div data-testid="figures" />, PublicInstitutionsBar: () => <div data-testid="bar" /> }))
vi.mock('@/components/filters/EntityAnalyticsFilter', () => ({ EntityAnalyticsFilter: () => null }))
// The figures' read, when a test leaves it to the page: on its way for ever, or failed.
const charts = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: () => charts.read() }))

const { PublicInstitutionsView } = await import('./public-institutions-page')

const TWICE = 'În acest total, banii trecuți de la un buget public la altul se pot număra de două ori: când sunt trimiși și când sunt cheltuiți.'
const WHERE = 'Cheltuielile publice fără aceste transferuri sunt pe pagina Bugetul național.'
const BY_DOMICILE = 'Pe locuitor: suma împărțită la populația după domiciliu la 1 ianuarie.'

const full = { data: { nodes: [{}], pageInfo: { totalCount: 3296, hasNextPage: false, hasPreviousPage: false } }, isError: false, error: null }
const none = { data: { nodes: [], pageInfo: { totalCount: 0, hasNextPage: false, hasPreviousPage: false } }, isError: false, error: null }

type Shown = {
  readonly filter?: Record<string, unknown>
  readonly measure?: Measure
  readonly year?: number | null
  readonly reports?: PublicInstitutionsState['reports']
  readonly ranking?: unknown
}

function state({ filter = {}, measure = 'total', year = 2025, reports = 'principal', ranking = full }: Shown = {}): PublicInstitutionsState {
  const resolved = {
    account_category: 'ch',
    normalization: measure === 'per_capita' ? 'per_capita' : 'total',
    report_type: PRINCIPAL_REPORT,
    report_period: yearPeriod(2025, 2025),
    currency: 'RON',
    inflation_adjusted: false,
    ...filter,
  } as AnalyticsFilterType
  return {
    view: 'table',
    reports,
    perCapita: measure === 'per_capita',
    income: resolved.account_category === 'vn',
    coverage: null,
    locale: 'ro',
    filtersOpen: false,
    currency: 'RON',
    selection: { filter: resolved, rankingFilter: resolved, measure, sortBy: 'total_amount', sortOrder: 'desc', page: 1, pageSize: 25, year },
    setFiltersOpen: vi.fn(),
    ranking,
  } as unknown as PublicInstitutionsState
}

/** The figures' series as the page's read returns them: the selection's total for the year and the one before. */
const TOTALS = [
  {
    seriesId: 'total',
    data: [
      { x: '2024', y: 90 },
      { x: '2025', y: 100 },
    ],
  },
]

/** A client that holds the figures already (as after the server's read) where the page reads any; `null` leaves the read to the page. */
function clientFor(shown: PublicInstitutionsState, figures: unknown = TOTALS): QueryClient {
  const client = createTestQueryClient()
  if (figures !== null && figuresRead(shown.selection) != null) client.setQueryData(figuresQueryOptions(shown.selection).queryKey, figures as never)
  return client
}

/** The page at an address of its own, over the app's search codec, with a root that keeps every key, as the app's root does. */
function pageAt(address: string, shown: PublicInstitutionsState) {
  const rootRoute = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const route = createRoute({ getParentRoute: () => rootRoute, path: '/public-institutions', component: () => <PublicInstitutionsView page={shown} /> })
  return createRouter({
    routeTree: rootRoute.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [address] }),
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
  })
}

async function noteOf(
  shown: PublicInstitutionsState,
  { address = '/public-institutions', client = clientFor(shown) }: { readonly address?: string; readonly client?: QueryClient } = {},
) {
  const { unmount } = render(<RouterProvider router={pageAt(address, shown) as never} />, { queryClient: client })
  await screen.findByTestId('ranking')
  const note = screen.queryByRole('note')
  const read = {
    text: note?.textContent ?? null,
    links: [...(note?.querySelectorAll('a') ?? [])].map((link) => link.getAttribute('href')),
    afterFigures: note ? Boolean(screen.getByTestId('figures').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
    beforeRanking: note ? Boolean(note.compareDocumentPosition(screen.getByTestId('ranking')) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
  }
  unmount()
  return read
}

beforeEach(() => {
  charts.read.mockReset()
  charts.read.mockImplementation(() => new Promise(() => undefined))
})

describe('what the figures cover, beside them', () => {
  it('says that a total of every institution can count transfers between budgets twice, and where spending without them is', async () => {
    const note = await noteOf(state())

    // Two sentences and no third: the page behind the link says where its own figure comes from.
    expect(note.text).toBe(`${TWICE} ${WHERE}`)
    // The same year as the total above it: the national budget's bare page opens on another, its last whole year.
    expect(note.links).toEqual(['/national-budget?an=2025'])
    // Between the figures and the ranking: beside the total it speaks of.
    expect(note).toMatchObject({ afterFigures: true, beforeRanking: true })
  })

  it('never sets the two totals against each other: no difference, no amount', async () => {
    const { text } = await noteOf(state())

    expect(text).not.toMatch(/diferenț|\d/u)
  })

  it('keeps an English reader in English on the way to the national budget, for the year shown', async () => {
    const shown = state({ year: 2019 })
    const client = clientFor(shown, [{ seriesId: 'total', data: [{ x: '2019', y: 50 }] }])
    expect((await noteOf(shown, { address: '/public-institutions?lang=en', client })).links).toEqual(['/national-budget?lang=en&an=2019'])
  })

  it('is in the server’s answer, not only in a pop-up the browser draws', async () => {
    const shown = state()
    const router = pageAt('/public-institutions', shown)
    await router.load()

    const html = renderToString(
      <QueryClientProvider client={clientFor(shown)}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    )
    expect(html).toContain(TWICE)
    expect(html).toContain('href="/national-budget?an=2025"')
  })

  it('says it only under a total that is there: not while the figures are on their way, after their read failed, or without an amount for the year', async () => {
    const shown = state()
    const key = figuresQueryOptions(shown.selection).queryKey

    // On its way.
    expect((await noteOf(shown, { client: clientFor(shown, null) })).text).toBeNull()

    // Failed: the figures say so, and no sentence speaks of a total under it.
    charts.read.mockImplementation(async () => Promise.reject(new Error('503')))
    const failed = clientFor(shown, null)
    await failed.fetchQuery(figuresQueryOptions(shown.selection)).catch(() => undefined)
    await waitFor(() => expect(failed.getQueryState(key)?.status).toBe('error'))
    expect((await noteOf(shown, { client: failed })).text).toBeNull()

    // Read once, then failed when it was read again: the figures' place says so, whatever the cache still holds.
    const stale = clientFor(shown)
    await stale.refetchQueries({ queryKey: key })
    expect(stale.getQueryState(key)).toMatchObject({ status: 'error', data: expect.anything() })
    expect((await noteOf(shown, { client: stale })).text).toBeNull()

    // Answered without the year's amount, or without the total's series.
    expect((await noteOf(shown, { client: clientFor(shown, [{ seriesId: 'total', data: [{ x: '2024', y: 90 }] }]) })).text).toBeNull()
    expect((await noteOf(shown, { client: clientFor(shown, []) })).text).toBeNull()
  })

  it('says nothing of transfers for one institution, a place, a category, a selection without transfers, income, or a list with no total beside it', async () => {
    const quiet: readonly Shown[] = [
      { filter: { entity_cuis: ['4267117'] } },
      { filter: { county_codes: ['CJ'] } },
      { filter: { functional_prefixes: ['65'] } },
      { filter: { exclude_transfers: true } },
      { filter: { exclude: { economic_prefixes: ['51.01', '51.02'] } } },
      { filter: { account_category: 'vn' } },
      // The secondary officers' reports (an older link's): not every institution's whole spending.
      { filter: { report_type: SECONDARY_REPORT }, reports: 'secondary' },
      // A span of years, months, % of GDP, an amount threshold: the page draws no total.
      { year: null },
      { measure: 'other' },
      { filter: { aggregate_min_amount: 1000 } },
      // No institution: the ranking's message stands alone.
      { ranking: none },
    ]
    // Each with its figures read (where the page reads any): the selection decides, not a missing total.
    for (const shown of quiet) expect((await noteOf(state(shown))).text, JSON.stringify(shown)).toBeNull()
    // An older address's years, which no request sends, choose nothing.
    expect((await noteOf(state({ filter: { reporting_years: [2025] } }))).text).toBe(`${TWICE} ${WHERE}`)
  })

  it('names the population an amount per inhabitant is divided by, with or without a total beside it', async () => {
    for (const year of [2025, null]) {
      const note = await noteOf(state({ measure: 'per_capita', year }))
      expect(note.text).toBe(BY_DOMICILE)
      expect(note.links).toEqual([])
    }
    // On every row too, so also before the figures answer.
    const waiting = state({ measure: 'per_capita' })
    expect((await noteOf(waiting, { client: clientFor(waiting, null) })).text).toBe(BY_DOMICILE)
    // Residents are the national budget's base, never this page's.
    expect((await noteOf(state({ measure: 'per_capita' }))).text).not.toMatch(/reziden/u)
  })

  it('names that population only over rows that are there: not while the list is on its way, after it failed, or when it holds none', async () => {
    const waiting = { data: undefined, isError: false, error: null }
    const failed = { data: undefined, isError: true, error: new Error('503') }
    // Read once, then failed when it was read again: the list shows the error, whatever the cache still holds.
    const stale = { data: full.data, isError: true, error: new Error('503') }
    const past = { data: { nodes: [], pageInfo: { totalCount: 3296, hasNextPage: false, hasPreviousPage: true } }, isError: false, error: null }
    for (const ranking of [waiting, failed, stale, past, none]) expect((await noteOf(state({ measure: 'per_capita', ranking }))).text).toBeNull()
  })

  it('reads in English as the built page does: the sentences of the real catalogue, not the tests’ stand-in for it', async () => {
    const { generateMessageId } = await import('@lingui/message-utils/generateMessageId')
    const catalogue = async (locale: 'en' | 'ro') => {
      const { messages } = (await (locale === 'en' ? import('@/locales/en/messages.po') : import('@/locales/ro/messages.po'))) as {
        readonly messages: Readonly<Record<string, unknown>>
      }
      return (source: string) => [messages[generateMessageId(source)] ?? null].flat().join('')
    }
    // The link's sentence as the catalogue keeps it: the page's words with the link marked.
    const where = WHERE.replace('Bugetul național', '<0>Bugetul național</0>')
    const english = await catalogue('en')
    const romanian = await catalogue('ro')

    expect(english(TWICE)).toBe('In this total, money passed from one public budget to another can be counted twice: when it is sent and when it is spent.')
    expect(english(where)).toBe('Public spending without these transfers is on the <0>National budget</0> page.')
    expect(english(BY_DOMICILE)).toBe('Per inhabitant: the amount divided by the population by domicile on 1 January.')
    // Romanian is filled too: an empty entry would print the English.
    for (const source of [TWICE, where, BY_DOMICILE]) expect(romanian(source)).toBe(source)
  })
})
