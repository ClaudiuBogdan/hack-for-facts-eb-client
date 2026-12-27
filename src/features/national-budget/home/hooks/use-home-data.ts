/**
 * The national budget page's reads, as suspense queries: they run on the
 * server and reach the browser through the router's query integration, so
 * the document carries its numbers. Each band reads on its own; the page
 * starts every read of its year at once (`useHomePrefetch`), so no band
 * waits on a read before its own. Each read's options are one function, so
 * the prefetch and the band share a key.
 */
import { queryOptions, usePrefetchQuery, useQueryClient, useSuspenseQueries, useSuspenseQuery, type QueryClient } from '@tanstack/react-query'

import { NationalBudgetApiError, fetchApprovedRecords, isRetryable } from '@/features/national-budget/analytics/api/national-budget-api'
import {
  executionGridOptions,
  nationalCatalogKey,
  nationalCatalogOptions,
  observationsOptions,
  useNationalCatalog,
} from '@/features/national-budget/analytics/hooks/use-national-budget-analytics'
import { cellsOf, yearsInput, type Cell } from '@/features/national-budget/analytics/lib/analytics-data'
import { lastCompleteYear } from '@/features/national-budget/analytics/lib/analytics-view'
import type { BudgetApprovedEdition, BudgetNationalCatalog } from '@/schemas/national-budget-api'
import {
  ANAF_FIRST_YEAR,
  REVENUE_PARTS,
  SPENDING_PARTS,
  TOTAL_ITEMS,
  anafAuthoritiesOptions,
  anafChaptersOptions,
  availableHomeSeriesItems,
  gdpOf,
  previousView,
  unfinishedYearsOf,
  yearViews,
  type YearView,
} from '../lib/home-data'
import { lawChaptersOf } from '../lib/home-law'

const TOTALS: readonly string[] = [TOTAL_ITEMS.revenue, TOTAL_ITEMS.spending, TOTAL_ITEMS.balance]

/** The lines the page reads for a year: the three totals (head, figures), spending and revenue with their parts (their bands). */
export const LINE_SETS = {
  totals: TOTALS,
  spending: [TOTAL_ITEMS.spending, ...SPENDING_PARTS],
  revenue: [TOTAL_ITEMS.revenue, ...REVENUE_PARTS],
} as const

// ───────────────────────────────────────────────────────────── options ──

export const INTEREST = 'mfin.bgc.expenditure.interest'

// One dense grid supplies the chart, year menus and all completed-year
// comparisons. Never substitute a full year for a year-to-date window.
export function totalsHistoryOptions(client: QueryClient, catalog: BudgetNationalCatalog) {
  const items = catalog.execution.seriesItems.some(({ itemId }) => itemId === INTEREST) ? [...TOTALS, INTEREST] : TOTALS
  return executionGridOptions(client, catalog.snapshots.execution, yearsInput(catalog, items))
}

export function yearLineQueries(client: QueryClient, catalog: BudgetNationalCatalog, view: YearView, itemIds: readonly string[]) {
  const snapshot = catalog.snapshots.execution
  const supported = availableHomeSeriesItems(catalog, itemIds)
  if (view.partial) {
    return [executionGridOptions(client, snapshot, {
      itemIds: supported, basis: view.basis, period: { type: view.type, dates: [view.previous, view.label] },
    })]
  }
  // One shared grid supplies the three totals and interest. The remaining
  // annual lines fit one request per side, even when SAFE is available.
  const parts = supported.filter((id) => !TOTALS.includes(id) && id !== INTEREST)
  const queries = [totalsHistoryOptions(client, catalog)]
  if (parts.length) queries.push(executionGridOptions(client, snapshot, yearsInput(catalog, parts)))
  return queries
}

/** The three totals' shares, as the BGC prints them: not the release's fifty share rows. */
export function gdpSharesOptions(client: QueryClient, catalog: BudgetNationalCatalog) {
  return observationsOptions(client, catalog.snapshots.execution, {
    months: yearViews(catalog).map(({ month }) => month),
    components: ['general_consolidated_budget'],
    measures: ['GDP_SHARE'],
    lineItems: ['venituri totale', 'cheltuieli totale', 'excedent(+) / deficit(-)'],
  })
}

/** The GDP the shares divide by (its row is „pib"): the BGC prints it in the workbook years, the Sinteza in others. */
export function gdpDenominatorOptions(client: QueryClient, catalog: BudgetNationalCatalog, view: YearView) {
  return observationsOptions(client, catalog.snapshots.execution, {
    months: [view.month],
    inputs: ['BGC', 'SINTEZA'],
    measures: ['GDP_DENOMINATOR'],
    lineItems: ['pib'],
  })
}

function budgetColumnsOptions(client: QueryClient, catalog: BudgetNationalCatalog, view: YearView) {
  return observationsOptions(client, catalog.snapshots.execution, {
    months: [view.month],
    lineItems: ['venituri totale', 'cheltuieli totale'],
    sections: ['REVENUE', 'EXPENDITURE'],
    measures: ['AMOUNT'],
  })
}

/**
 * The state budget's approved chapters in one law, and its 5001 total: read
 * from the synthesis' credit rows and kept as the chapters only, so the cache
 * — and the document the server sends — holds some twenty chapters, not the
 * law's rows. A lane that moved under the read sends the catalog to be read
 * again, as the analysis page's reads do.
 */
export function lawChaptersOptions(client: QueryClient, snapshot: string, edition: BudgetApprovedEdition) {
  return queryOptions({
    queryKey: ['national-budget-home', 'law-chapters', snapshot, edition.id] as const,
    queryFn: ({ signal }) =>
      fetchApprovedRecords({ editionId: edition.id, form: 'STATE_BUDGET_SYNTHESIS', rowRoles: ['CREDIT'], creditTypes: ['BUDGET_CREDITS'] }, snapshot, signal)
        .then(({ rows, truncated }) => {
          // A cut list would make the chapters it never reached part of „the rest": not shown at all, then.
          if (truncated) throw new NationalBudgetApiError('malformed', `The ${edition.budgetYear} law's records were cut short`)
          return lawChaptersOf(rows, edition.budgetYear)
        })
        .catch((error: unknown) => {
          if (error instanceof NationalBudgetApiError && error.kind === 'snapshot_changed') void client.invalidateQueries({ queryKey: nationalCatalogKey })
          throw error
        }),
    staleTime: 5 * 60_000,
    retry: (count, error) => count < 1 && isRetryable(error),
  })
}

// ──────────────────────────────────────────────────────────── the reads ──

/** Every year the bulletins finish: the three totals. One key for the page's time bands. */
export function useTotalsHistory() {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const { data: years } = useSuspenseQuery(totalsHistoryOptions(client, catalog))
  const yearCells = new Map(years.results.map((result) => [result.item.itemId, cellsOf(result)]))
  return { yearCells, complete: lastCompleteYear(catalog.execution.coverage) }
}

/**
 * The full years the bulletins don't answer, each with the server's reason
 * (`unfinishedYearsOf`): the year menus list them but don't offer them. Which
 * years these are is the API's answer for the snapshot, never a list kept
 * here. The same read as the years of `useTotalsHistory`.
 */
export function useUnfinishedYears(views: readonly YearView[], read = true): ReadonlyMap<number, string | null> {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const years = totalsHistoryOptions(client, catalog)
  // Its own key over the years' read (shared through the cache, one request): it never fails. If the years can't be
  // read, the menus offer every year — on the server too, where an error boundary can't catch it — and the page stands.
  // Unread (`read` false), none is held back and nothing waits; one hook either way, so the tree under it keeps its state.
  const unfinishedRead = queryOptions({
    queryKey: ['national-budget-home', 'unfinished-years', catalog.snapshots.execution] as const,
    queryFn: () =>
      client
        .fetchQuery(years)
        .then((grid) => unfinishedYearsOf(grid.results))
        .catch((): ReturnType<typeof unfinishedYearsOf> => []),
    staleTime: 5 * 60_000,
  })
  const results = useSuspenseQueries({ queries: read ? [unfinishedRead] : ([] as (typeof unfinishedRead)[]) })
  const unfinished = new Map(results[0]?.data ?? [])
  return new Map(views.filter((view) => !view.partial && unfinished.has(String(view.year))).map((view) => [view.year, unfinished.get(String(view.year)) ?? null]))
}

/** Some lines for the year and the same window a year earlier. */
export function useYearLines(view: YearView, itemIds: readonly string[]) {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const reads = useSuspenseQueries({ queries: yearLineQueries(client, catalog, view, itemIds) })
  const cells = new Map(reads.flatMap(({ data }) => data.results.map((result) => [result.item.itemId, cellsOf(result)] as const)))
  return {
    now: (itemId: string): Cell | null => cells.get(itemId)?.get(view.label) ?? null,
    before: (itemId: string): Cell | null => cells.get(itemId)?.get(view.previous) ?? null,
  }
}

/** The GDP shares the year's release prints for the consolidated budget, and the GDP it divides by: each said when refused. */
export function useGdp(view: YearView) {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const [{ data: shares }, { data: denominators }] = useSuspenseQueries({
    queries: [gdpSharesOptions(client, catalog), gdpDenominatorOptions(client, catalog, view)],
  })
  return gdpOf({ catalog, shares: shares.rows.filter((row) => row.month === view.month), denominators: denominators.rows, year: view.year })
}

/** The year's printed shares of GDP alone, without the GDP itself (the page shows the shares only). */
export function useGdpShares(view: YearView) {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const { data: shares } = useSuspenseQuery(gdpSharesOptions(client, catalog))
  return gdpOf({ catalog, shares: shares.rows.filter((row) => row.month === view.month), denominators: [], year: view.year })
}

/** The year's release: each budget's printed column for the revenue and spending totals. */
export function useBudgetColumns(view: YearView) {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const { data } = useSuspenseQuery(budgetColumnsOptions(client, catalog, view))
  const value = (component: string, section: 'REVENUE' | 'EXPENDITURE') => data.rows.find((row) => row.component === component && row.section === section)?.value ?? null
  return { value, printed: data.rows.length > 0 }
}

/** Whether ANAF covers the same window a year earlier: its reports start in 2016, so 2016 has nothing to compare with. */
export const comparableWithAnaf = (view: YearView): boolean => view.year - 1 >= ANAF_FIRST_YEAR

/** The principal authorities' payments for the year, and for the same window a year earlier (null when ANAF has none). */
export function useAnafAuthorities(view: YearView) {
  const compared = comparableWithAnaf(view)
  const results = useSuspenseQueries({ queries: [anafAuthoritiesOptions(view), ...(compared ? [anafAuthoritiesOptions(previousView(view))] : [])] })
  return { now: results[0]!.data, before: compared ? (results[1]?.data ?? null) : null }
}

/** The state budget's payments by chapter for the year, and for the same window a year earlier (null when ANAF has none). */
export function useAnafChapterYears(view: YearView) {
  const compared = comparableWithAnaf(view)
  const results = useSuspenseQueries({ queries: [anafChaptersOptions(view), ...(compared ? [anafChaptersOptions(previousView(view))] : [])] })
  return { now: results[0]!.data, before: compared ? (results[1]?.data ?? null) : null }
}

export function useAnafChapters(view: YearView, cui: string | null = null) {
  return useSuspenseQuery(anafChaptersOptions(view, cui)).data
}

/** The approved chapters of a law and of the one before it (by chapter code), read together; without a law the year before, the second is none. */
export function useLawChapters(edition: BudgetApprovedEdition, previous: BudgetApprovedEdition | null) {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const results = useSuspenseQueries({
    queries: [lawChaptersOptions(client, catalog.snapshots.approved, edition), ...(previous ? [lawChaptersOptions(client, catalog.snapshots.approved, previous)] : [])],
  })
  return { now: results[0]!.data, before: previous ? (results[1]?.data ?? null) : null }
}

// ──────────────────────────────────────────────────────────── prefetch ──

/** One of two reads of different data, as the prefetch takes it: it only starts the read, so the data's type is not its concern. */
const either = (options: object) => options as Parameters<typeof usePrefetchQuery>[0]

/**
 * Every read the page's sections make for the year's view, started at once
 * when the page renders — on the server and on a change of year — so no
 * section waits on another's read; and the newest bulletin's totals, which
 * the borrowing and year-in-progress sections read whatever the year. A
 * source a year doesn't reach (ANAF before 2016) prefetches the catalog in
 * its place: the hooks stay the same in number and order.
 */
export function useHomePrefetch(view: YearView) {
  const catalog = useNationalCatalog()
  const client = useQueryClient()
  const history = totalsHistoryOptions(client, catalog)
  const spending = yearLineQueries(client, catalog, view, LINE_SETS.spending)
  const revenue = yearLineQueries(client, catalog, view, LINE_SETS.revenue)
  const views = yearViews(catalog)
  const latest = views[views.length - 1] ?? view
  usePrefetchQuery(history)
  usePrefetchQuery(spending[spending.length - 1]!)
  usePrefetchQuery(revenue[revenue.length - 1]!)
  usePrefetchQuery(yearLineQueries(client, catalog, latest, LINE_SETS.totals)[0]!)
  usePrefetchQuery(gdpSharesOptions(client, catalog))
  const anaf = view.year >= ANAF_FIRST_YEAR
  const fallback = nationalCatalogOptions()
  usePrefetchQuery(either(anaf ? anafAuthoritiesOptions(view) : fallback))
  const compared = anaf && comparableWithAnaf(view)
  usePrefetchQuery(either(compared ? anafAuthoritiesOptions(previousView(view)) : fallback))
  usePrefetchQuery(either(anaf ? anafChaptersOptions(view) : fallback))
  usePrefetchQuery(either(compared ? anafChaptersOptions(previousView(view)) : fallback))
}
