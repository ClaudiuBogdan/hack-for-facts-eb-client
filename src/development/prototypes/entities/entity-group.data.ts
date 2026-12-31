/**
 * The group page prototype's reads, through the app's own API functions and TanStack Query. Every money read takes
 * one filter base (`groupFilter`): a report kind always sent (none makes the API add both), the valid CUIs, the
 * measure, RON, nominal, and the page's one report period (or, for the evolution, its trend period). Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { useQuery } from '@tanstack/react-query'

import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import { getChartAnalytics } from '@/lib/api/charts'
import { fetchCompleteAggregatedLineItems, fetchEntityAnalytics } from '@/lib/api/entity-analytics'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { getPeriodLabels } from '@/lib/period-utils'
import type { AnalyticsSeries } from '@/schemas/charts'
import type { ReportPeriodInput } from '@/schemas/reporting'
import { periodAnchor, valueAt } from '@/components/entities/period-trend'
import {
  answeredPoints,
  combinedPopulation,
  GROUP_IDENTITY_QUERY,
  groupFilter,
  groupIdentityVariables,
  parseGroupIdentities,
  shapeSeries,
  toGroupMemberAmounts,
  type GroupFilterBase,
  type GroupIdentity,
  type GroupMemberAmount,
} from '@/features/entity-groups/api/group-queries'
import { MAX_GROUP_MEMBERS } from '@/features/entity-groups/lib/group-address'

// The pure parts are the real page's (one copy); the prototype keeps its own hooks, which pass no abort signal.
export { groupFilter, isTransferRow, toLineItems, transferFigures } from '@/features/entity-groups/api/group-queries'
export { periodAnchor, trendAt, valueAt } from '@/components/entities/period-trend'
export type { GroupFilterBase, GroupIdentity, GroupMemberAmount } from '@/features/entity-groups/api/group-queries'

export { PROTOTYPE_MARKER } from './entity-group.state'

const STALE_TIME = 5 * 60_000
const KEY = ['development', 'entity-group'] as const

/** Every part reads one of three ways: still reading, not read (said, never a zero), or read. */
export type ReadState<T> = { readonly kind: 'loading' } | { readonly kind: 'error'; readonly retry: () => void } | { readonly kind: 'ready'; readonly data: T }

function toReadState<T>(query: { readonly isError: boolean; readonly isPending: boolean; readonly data: T | undefined; readonly refetch: () => unknown }): ReadState<T> {
  if (query.isError) return { kind: 'error', retry: () => void query.refetch() }
  if (query.isPending || query.data === undefined) return { kind: 'loading' }
  return { kind: 'ready', data: query.data }
}

// ──────────────────────────────────────────────────────── the filter ──

const baseKey = (base: GroupFilterBase) => [base.cuis.join('-'), base.reportType, base.measure] as const
const periodKey = (period: ReportPeriodInput) => JSON.stringify(period)

// ──────────────────────────────────────────────────────────── identity ──

/** Which of the CUIs are public institutions. A company or an unknown code is simply absent from the answer. */
// Prototype only: the reads do not take the query's abort signal. On the dev server a cancelled proxied request raises
// Vite's error overlay over the page; the real page passes the signal, as the entity page does.
export function useGroupIdentity(cuis: readonly string[], enabled: boolean): ReadState<readonly GroupIdentity[]> {
  const query = useQuery({
    queryKey: [...KEY, 'identity', cuis.join('-')],
    queryFn: async () => parseGroupIdentities(await graphqlQuery<unknown>(GROUP_IDENTITY_QUERY, groupIdentityVariables(cuis), { auth: 'none' })),
    enabled,
    staleTime: STALE_TIME,
  })
  return toReadState(query)
}

// ──────────────────────────────────────────────── key figures, trends ──

export type GroupSeries = {
  readonly incomeTrend: AnalyticsSeries
  readonly expenseTrend: AnalyticsSeries
  readonly balanceTrend: AnalyticsSeries
}

/**
 * Income and expenses over the trend period in the measure (the years; or the selected year's quarters or months, as
 * `buildChallengeEntityAnalysisTrendPeriod` gives them); the balance is income − expenses, only where both answer.
 */
export function useGroupSeries(base: GroupFilterBase, trendPeriod: ReportPeriodInput, enabled: boolean): ReadState<GroupSeries> {
  const query = useQuery({
    queryKey: [...KEY, 'series', ...baseKey(base), periodKey(trendPeriod)],
    queryFn: async () => {
      const answer = await getChartAnalytics(
        [
          { seriesId: 'income', filter: groupFilter(base, 'vn', trendPeriod) },
          { seriesId: 'expense', filter: groupFilter(base, 'ch', trendPeriod) },
        ],
      )
      const income = answer.find((series) => series.seriesId === 'income')
      const expense = answer.find((series) => series.seriesId === 'expense')
      if (!income || !expense) throw new Error('The analytics answer lacks a series.')
      const unit = base.measure === 'per_capita' ? 'RON/capita' : 'RON'
      const labels = getPeriodLabels(trendPeriod)
      const incomeValues = answeredPoints(income)
      const expenseValues = answeredPoints(expense)
      const balanceValues = new Map(labels.flatMap((label) => {
        const a = incomeValues.get(label)
        const b = expenseValues.get(label)
        return a === undefined || b === undefined ? [] : [[label, a - b] as const]
      }))
      return {
        incomeTrend: shapeSeries('income', unit, trendPeriod, labels, incomeValues),
        expenseTrend: shapeSeries('expense', unit, trendPeriod, labels, expenseValues),
        balanceTrend: shapeSeries('balance', unit, trendPeriod, labels, balanceValues),
      } satisfies GroupSeries
    },
    enabled,
    staleTime: STALE_TIME,
  })
  return toReadState(query)
}

// ─────────────────────────────────────────────────────────── population ──

/**
 * The combined population, derived: the period's expenses in total ÷ the same per inhabitant. The API divides by the
 * group's territory (never the members' rows added up: Bucharest's seven would count the city twice). Independent of
 * the measure shown, so it does not reread on the per-inhabitant toggle. Null when the division is not finite.
 */
export function useGroupPopulation(base: GroupFilterBase, reportPeriod: ReportPeriodInput, enabled: boolean): ReadState<number | null> {
  const query = useQuery({
    queryKey: [...KEY, 'population', base.cuis.join('-'), base.reportType, periodKey(reportPeriod)],
    queryFn: async () => {
      const answer = await getChartAnalytics(
        [
          { seriesId: 'total', filter: groupFilter(base, 'ch', reportPeriod, 'total') },
          { seriesId: 'per-capita', filter: groupFilter(base, 'ch', reportPeriod, 'per_capita') },
        ],
      )
      const read = (id: string) => {
        const series = answer.find((entry) => entry.seriesId === id)
        return series === undefined ? null : valueAt(series, periodAnchor(reportPeriod))
      }
      return combinedPopulation(read('total'), read('per-capita'))
    },
    enabled,
    staleTime: STALE_TIME,
  })
  return toReadState(query)
}

// ──────────────────────────────────────────────────────────── breakdown ──

/** One account category's classification rows for the report period, complete or failed (never truncated). */
export function useGroupBreakdown(base: GroupFilterBase, reportPeriod: ReportPeriodInput, accountCategory: 'ch' | 'vn', enabled: boolean): ReadState<readonly AggregatedNode[]> {
  const query = useQuery({
    queryKey: [...KEY, 'breakdown', ...baseKey(base), periodKey(reportPeriod), accountCategory],
    queryFn: async () => (await fetchCompleteAggregatedLineItems(groupFilter(base, accountCategory, reportPeriod))).nodes,
    enabled,
    staleTime: STALE_TIME,
  })
  return toReadState(query)
}

// ───────────────────────────────────────────────────────────── members ──

/** The members' expenses in the selected measure. A member with no report of the kind is not in the answer. */
export function useGroupMemberAmounts(base: GroupFilterBase, reportPeriod: ReportPeriodInput, enabled: boolean): ReadState<readonly GroupMemberAmount[]> {
  const query = useQuery({
    queryKey: [...KEY, 'members', ...baseKey(base), periodKey(reportPeriod)],
    queryFn: async () => {
      const answer = await fetchEntityAnalytics({
        filter: groupFilter(base, 'ch', reportPeriod),
        sort: { by: 'total_amount', order: 'DESC' },
        limit: MAX_GROUP_MEMBERS,
      })
      return toGroupMemberAmounts(answer.nodes)
    },
    enabled,
    staleTime: STALE_TIME,
  })
  return toReadState(query)
}
