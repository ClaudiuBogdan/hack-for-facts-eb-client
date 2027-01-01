/**
 * The national budget's live reads as TanStack queries. The catalog comes
 * first: its two lane snapshots key every data read and travel with it as
 * `expectedSnapshot`, so one view never mixes two loads of a lane. When a
 * lane moves under a read (`SNAPSHOT_CHANGED`), the catalog is read again and
 * the view's reads follow it under new keys. A refused input or a moved lane
 * is never retried as is.
 */
import { queryOptions, useSuspenseQueries, useQuery, useQueryClient, useSuspenseQuery, type QueryClient } from '@tanstack/react-query'

import type { BudgetApprovedEdition } from '@/schemas/national-budget-api'
import type { LawFund } from '../lib/analytics-state'
import { LAW_FUNDS, SYNTHESIS_OF } from '../lib/analytics-view'
import { printedAnnex, printedAuthorities } from '../lib/printed-annex'
import { rowsForLawView, type LawView } from '../lib/law-rows'
import type { BudgetSeriesBasis, PeriodType } from '@/schemas/national-budget-api'
import {
  NationalBudgetApiError,
  fetchApprovedRecords,
  fetchApprovedSeries,
  fetchApprovedTotals,
  fetchExecutionGrid,
  fetchNationalCatalog,
  fetchObservations,
  fetchSeriesEvidence,
  isRetryable,
  type ApprovedRecordsInput,
  type ApprovedSeriesInput,
  type ApprovedTotalsInput,
  type ExecutionGridInput,
  type ObservationsInput,
} from '../api/national-budget-api'

const ROOT = 'national-budget-analytics'
/** A lane changes when a load lands (days apart); five minutes keeps a session's views on one read. */
const STALE = 5 * 60_000

const retry = (count: number, error: unknown) => count < 1 && isRetryable(error)

export const nationalCatalogKey = [ROOT, 'catalog'] as const

export function nationalCatalogOptions() {
  return queryOptions({ queryKey: nationalCatalogKey, queryFn: ({ signal }) => fetchNationalCatalog(signal), staleTime: STALE, retry })
}

// The law reader also holds dated PDF proposals under its APPROVED measure.
// Keep them on the dedicated page, out of rankings labelled as enacted laws.
export function lawCatalog(catalog: Awaited<ReturnType<typeof fetchNationalCatalog>>) {
  const editions = catalog.approved.editions.filter(edition =>
    edition.id !== '2027:project_2027_assumed_20261223_pdf_v1' &&
    edition.id !== '2027:dev_2027_assumed_20261223_pdf_v1'
  )
  if (editions.length === catalog.approved.editions.length) return catalog
  return { ...catalog, approved: { ...catalog.approved, editions } }
}

export function useNationalCatalog() {
  return useSuspenseQuery({ ...nationalCatalogOptions(), select: lawCatalog }).data
}

/** A data read that, when its lane moved, sends the catalog to be read again before it fails. */
function guarded<T>(client: QueryClient, read: () => Promise<T>): Promise<T> {
  return read().catch((error: unknown) => {
    if (error instanceof NationalBudgetApiError && error.kind === 'snapshot_changed') void client.invalidateQueries({ queryKey: nationalCatalogKey })
    throw error
  })
}

export function executionGridOptions(client: QueryClient, snapshot: string, input: ExecutionGridInput) {
  return queryOptions({
    queryKey: [ROOT, 'grid', snapshot, input] as const,
    queryFn: ({ signal }) => guarded(client, () => fetchExecutionGrid(input, snapshot, signal)),
    staleTime: STALE,
    retry,
  })
}

export function observationsOptions(client: QueryClient, snapshot: string, input: ObservationsInput) {
  return queryOptions({
    queryKey: [ROOT, 'observations', snapshot, input] as const,
    queryFn: ({ signal }) => guarded(client, () => fetchObservations(input, snapshot, signal)),
    staleTime: STALE,
    retry,
  })
}

export function approvedTotalsOptions(client: QueryClient, snapshot: string, input: ApprovedTotalsInput) {
  return queryOptions({
    queryKey: [ROOT, 'totals', snapshot, input] as const,
    queryFn: ({ signal }) => guarded(client, () => fetchApprovedTotals(input, snapshot, signal)),
    staleTime: STALE,
    retry,
  })
}

export function approvedSeriesOptions(client: QueryClient, snapshot: string, input: ApprovedSeriesInput) {
  return queryOptions({
    queryKey: [ROOT, 'approved-series', snapshot, input] as const,
    queryFn: ({ signal }) => guarded(client, () => fetchApprovedSeries(input, snapshot, signal)),
    staleTime: STALE,
    retry,
  })
}

export function approvedRecordsOptions(client: QueryClient, snapshot: string, input: ApprovedRecordsInput, view: LawView = 'all') {
  return queryOptions({
    queryKey: [ROOT, 'records', snapshot, input, view] as const,
    queryFn: ({ signal }) => guarded(client, async () => {
      const result = await fetchApprovedRecords(input, snapshot, signal)
      return { ...result, rows: rowsForLawView(result.rows, view) }
    }),
    staleTime: STALE,
    retry,
  })
}

/** The lane snapshots of the catalog, for the reads below. */
function useSnapshots() {
  return useNationalCatalog().snapshots
}

export function useExecutionGrid(input: ExecutionGridInput) {
  const client = useQueryClient()
  return useSuspenseQuery(executionGridOptions(client, useSnapshots().execution, input)).data
}

export function useApprovedTotals(input: ApprovedTotalsInput) {
  const client = useQueryClient()
  return useSuspenseQuery(approvedTotalsOptions(client, useSnapshots().approved, input)).data
}

export function useApprovedSeries(input: ApprovedSeriesInput) {
  const client = useQueryClient()
  return useSuspenseQuery(approvedSeriesOptions(client, useSnapshots().approved, input)).data
}

export function useApprovedRecords(input: ApprovedRecordsInput, view: LawView = 'all') {
  const client = useQueryClient()
  return useSuspenseQuery(approvedRecordsOptions(client, useSnapshots().approved, input, view)).data
}

// A chapter total and a revenue total have different shapes in the early annexes.
// 0001 carries the fund in subcapitol, so read it separately from the top-level rows.
function printedQueries(client: QueryClient, snapshot: string, edition: BudgetApprovedEdition, fund: LawFund) {
  const base = { editionId: edition.id, form: SYNTHESIS_OF[fund], rowRoles: ['DESCRIPTOR'] } as const
  return [
    approvedRecordsOptions(client, snapshot, { ...base, chapterLevelOnly: true }, 'chapters'),
    approvedRecordsOptions(client, snapshot, { ...base, capitols: ['0001'] }),
  ] as const
}

export function usePrintedAnnex(edition: BudgetApprovedEdition, fund: LawFund) {
  const client = useQueryClient()
  const snapshot = useSnapshots().approved
  const [chapters, revenue] = useSuspenseQueries({ queries: printedQueries(client, snapshot, edition, fund) })
  return printedAnnex(edition, fund, [...chapters.data.rows, ...revenue.data.rows])
}

export function usePrintedFunds(edition: BudgetApprovedEdition) {
  const client = useQueryClient()
  const snapshot = useSnapshots().approved
  const results = useSuspenseQueries({ queries: LAW_FUNDS.flatMap((fund) => printedQueries(client, snapshot, edition, fund)) })
  return LAW_FUNDS.map((fund, i) => ({
    fund,
    annex: printedAnnex(edition, fund, [...results[2 * i]!.data.rows, ...results[2 * i + 1]!.data.rows]),
  }))
}

// One shared result for search, headings, figures and the ranking. The two
// independent source reads must share the same approved snapshot.
export function printedAuthorityOptions(client: QueryClient, snapshot: string, edition: BudgetApprovedEdition | null) {
  return queryOptions({
    queryKey: [ROOT, 'printed-authorities', snapshot, edition?.id] as const,
    queryFn: ({ signal }) => guarded(client, async () => {
      if (!edition || edition.hasConflictingInterpretations) return null
      const base = { editionId: edition.id, rowRoles: ['DESCRIPTOR'], chapterLevelOnly: true } as const
      const [state, detail] = await Promise.all([
        fetchApprovedRecords({ ...base, form: SYNTHESIS_OF.stat }, snapshot, signal),
        fetchApprovedRecords({ ...base, form: 'STATE_BUDGET_AUTHORITY_DETAIL', capitols: ['5001'] }, snapshot, signal),
      ])
      return printedAuthorities(edition, printedAnnex(edition, 'stat', state.rows), detail.rows)
    }),
    staleTime: STALE,
    retry,
  })
}

export function usePrintedAuthorities(edition: BudgetApprovedEdition) {
  const client = useQueryClient()
  return useSuspenseQuery(printedAuthorityOptions(client, useSnapshots().approved, edition)).data
}

/** One value's evidence, read when its popover opens (not during the page's render). */
export function useSeriesEvidence(
  input: { readonly itemId: string; readonly basis: BudgetSeriesBasis; readonly type: PeriodType; readonly date: string },
  enabled: boolean,
) {
  const client = useQueryClient()
  const snapshot = useSnapshots().execution
  return useQuery({
    queryKey: [ROOT, 'evidence', snapshot, input] as const,
    queryFn: ({ signal }) => guarded(client, () => fetchSeriesEvidence(input, snapshot, signal)),
    staleTime: STALE,
    retry,
    enabled,
  })
}
