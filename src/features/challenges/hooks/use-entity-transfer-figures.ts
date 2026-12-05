/**
 * Transfers between public budgets for a list of CUIs, one report type and one period, in the page's units: one
 * `executionAnalytics` request. The entity page sums its own figures from the line items it already shows
 * (`transferTotals`); this read serves what the page has not loaded (the other report type, the year before) and
 * the group page, in the same shape.
 */
import { useQuery } from '@tanstack/react-query'

import { DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES } from '@/lib/analytics-defaults'
import { getChartAnalytics } from '@/lib/api/charts'
import type { NormalizationOptions } from '@/lib/normalization'
import type { AnalyticsFilterType, AnalyticsInput } from '@/schemas/charts'
import { toReportTypeValue, type ExecutionGqlReportType, type ReportPeriodInput } from '@/schemas/reporting'
import type { TransferTotals } from '../components/analysis/entity-transfers'

export interface EntityTransferFiguresInput {
  readonly cuis: readonly string[]
  /** Always the page's own: without one the API adds the principal and detailed reports together. */
  readonly reportType: ExecutionGqlReportType
  readonly reportPeriod: ReportPeriodInput
  readonly normalization: NormalizationOptions
  readonly enabled?: boolean
}

export type EntityTransferFigures =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly retry: () => void }
  /** No expenses reported for this report type and period: nothing, never zeros. */
  | { readonly kind: 'none' }
  | { readonly kind: 'ready'; readonly totals: TransferTotals }

type SeriesId = 'expenses' | 'currentTransfers' | 'capitalTransfers' | 'income' | 'incomeTransfers'

const SERIES: readonly { readonly id: SeriesId; readonly filter: Partial<AnalyticsFilterType> }[] = [
  { id: 'expenses', filter: { account_category: 'ch' } },
  { id: 'currentTransfers', filter: { account_category: 'ch', economic_prefixes: ['51.01'] } },
  { id: 'capitalTransfers', filter: { account_category: 'ch', economic_prefixes: ['51.02'] } },
  { id: 'income', filter: { account_category: 'vn' } },
  { id: 'incomeTransfers', filter: { account_category: 'vn', functional_prefixes: [...DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES] } },
]

export function transferFigureInputs({ cuis, reportType, reportPeriod, normalization }: EntityTransferFiguresInput): AnalyticsInput[] {
  const base = {
    entity_cuis: [...cuis],
    // The filter carries the report's source name; `prepareFilterForServer` sends the API's enum.
    report_type: toReportTypeValue(reportType),
    report_period: reportPeriod,
    normalization: normalization.normalization ?? 'total',
    currency: normalization.currency ?? 'RON',
    inflation_adjusted: Boolean(normalization.inflation_adjusted),
  }
  return SERIES.map(({ id, filter }) => ({ seriesId: id, filter: { ...base, ...filter } as AnalyticsFilterType }))
}

type SeriesPoints = { readonly seriesId: string; readonly data: readonly { readonly y: number }[] }

export function toTransferTotals(series: readonly SeriesPoints[]): TransferTotals | null {
  const sum = (id: SeriesId) => {
    const points = series.find(entry => entry.seriesId === id)?.data ?? []
    return points.length === 0 ? null : points.reduce((total, point) => total + point.y, 0)
  }
  const expenses = sum('expenses')
  if (expenses === null) return null
  const currentTransfers = sum('currentTransfers') ?? 0
  const capitalTransfers = sum('capitalTransfers') ?? 0
  return {
    expenses,
    expenseTransfers: currentTransfers + capitalTransfers,
    currentTransfers,
    capitalTransfers,
    income: sum('income') ?? 0,
    incomeTransfers: sum('incomeTransfers') ?? 0,
  }
}

export function useEntityTransferFigures(input: EntityTransferFiguresInput): EntityTransferFigures {
  const cuis = [...input.cuis].sort()
  const query = useQuery({
    queryKey: ['entity-transfer-figures', cuis, input.reportType, input.reportPeriod, input.normalization.normalization ?? 'total',
      input.normalization.currency ?? 'RON', Boolean(input.normalization.inflation_adjusted)],
    queryFn: ({ signal }) => getChartAnalytics(transferFigureInputs({ ...input, cuis }), signal),
    enabled: (input.enabled ?? true) && cuis.length > 0,
    staleTime: 5 * 60_000,
  })
  if (query.isError) return { kind: 'error', retry: () => void query.refetch() }
  if (query.isPending) return { kind: 'loading' }
  const totals = toTransferTotals(query.data)
  return totals === null ? { kind: 'none' } : { kind: 'ready', totals }
}
