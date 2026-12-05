/**
 * The group page prototype's reads, through the app's own API functions and TanStack Query. Every money read takes
 * one filter base (`groupFilter`): a report kind always sent (none makes the API add both), the valid CUIs, the
 * measure, RON, nominal, and the page's one report period (or, for the evolution, its trend period). Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import type { ExecutionLineItem } from '@/lib/api/entities'
import { getChartAnalytics } from '@/lib/api/charts'
import { fetchCompleteAggregatedLineItems, fetchEntityAnalytics } from '@/lib/api/entity-analytics'
import { DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES } from '@/lib/analytics-defaults'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { getPeriodLabels } from '@/lib/period-utils'
import type { AnalyticsFilterType, AnalyticsSeries } from '@/schemas/charts'
import { toReportTypeValue, type ReportPeriodInput } from '@/schemas/reporting'
import type { GroupMeasure, GroupReportType } from './entity-group.state'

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

export type GroupFilterBase = {
  readonly cuis: readonly string[]
  readonly reportType: GroupReportType
  readonly measure: GroupMeasure
}

/** The one filter base of every money read. `report_type` takes the long form; `prepareFilterForServer` maps it back. */
export function groupFilter(base: GroupFilterBase, accountCategory: 'ch' | 'vn', period: ReportPeriodInput, measure: GroupMeasure = base.measure): AnalyticsFilterType {
  return {
    account_category: accountCategory,
    report_type: toReportTypeValue(base.reportType),
    entity_cuis: [...base.cuis],
    normalization: measure,
    currency: 'RON',
    inflation_adjusted: false,
    report_period: period,
  }
}

const baseKey = (base: GroupFilterBase) => [base.cuis.join('-'), base.reportType, base.measure] as const
const periodKey = (period: ReportPeriodInput) => JSON.stringify(period)

// ──────────────────────────────────────────────────────────── identity ──

const IdentityNodeSchema = z.object({
  cui: z.string(),
  name: z.string(),
  entityType: z.string().nullable(),
  isUat: z.boolean().nullable(),
  /** „uat_commune", „uat_sector", „uat_county", „health_hospital"…: an open set. */
  category: z.string().nullish(),
  /** The territory's SIRUTA code: the key of the UAT GeoJSON (`natcode`). A hospital carries its town's. */
  territorialSirutaCode: z.union([z.string(), z.number()]).nullish().transform((value) => (value === null || value === undefined ? null : String(value).trim() || null)),
})
const IdentityResponseSchema = z.object({
  referencePublicEntities: z.object({ edges: z.array(z.object({ node: IdentityNodeSchema })) }),
})

export type GroupIdentity = z.infer<typeof IdentityNodeSchema>

const IDENTITY_QUERY = /* GraphQL */ `
  query EntityGroupIdentity($filter: ReferencePublicEntityFilter!, $limit: Int!) {
    referencePublicEntities(filter: $filter, first: $limit) {
      edges { node { cui name entityType isUat category territorialSirutaCode } }
    }
  }
`

/** Which of the CUIs are public institutions. A company or an unknown code is simply absent from the answer. */
// Prototype only: the reads do not take the query's abort signal. On the dev server a cancelled proxied request raises
// Vite's error overlay over the page; the real page passes the signal, as the entity page does.
export function useGroupIdentity(cuis: readonly string[], enabled: boolean): ReadState<readonly GroupIdentity[]> {
  const query = useQuery({
    queryKey: [...KEY, 'identity', cuis.join('-')],
    queryFn: async () => {
      const response = await graphqlQuery<unknown>(IDENTITY_QUERY, { filter: { cui: { in: [...cuis] } }, limit: 100 }, { auth: 'none' })
      return IdentityResponseSchema.parse(response).referencePublicEntities.edges.map(({ node }) => node)
    },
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

const pointMap = (series: AnalyticsSeries | undefined) => new Map((series?.data ?? []).map((point) => [String(point.x), point.y]))

/** As `toAnalyticsSeries` in entities-redesign shapes a trend: ids `income`/`expense`/`balance`, x the period label. */
function shapeSeries(id: string, unit: string, period: ReportPeriodInput, labels: readonly string[], values: ReadonlyMap<string, number>): AnalyticsSeries {
  return {
    seriesId: id,
    xAxis: { name: 'Period', type: 'STRING', unit: period.type },
    yAxis: { name: 'Amount', type: 'FLOAT', unit },
    data: labels.flatMap((label) => {
      const y = values.get(label)
      return y === undefined ? [] : [{ x: label, y }]
    }),
    missingPeriods: labels.filter((label) => !values.has(label)),
  }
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
      const missing = (series: AnalyticsSeries) => new Set(series.missingPeriods ?? [])
      const incomeValues = new Map([...pointMap(income)].filter(([label]) => !missing(income).has(label)))
      const expenseValues = new Map([...pointMap(expense)].filter(([label]) => !missing(expense).has(label)))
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

/** The report period's label: „2025", „2025-Q2", „2025-03". */
export const periodAnchor = (period: ReportPeriodInput): string => String(period.selection.interval?.start ?? period.selection.dates?.[0] ?? '')

/** A period's value in a series; null when it did not answer (never a zero). */
export function valueAt(series: AnalyticsSeries, label: string): number | null {
  const point = series.data.find((entry) => String(entry.x) === label)
  return point === undefined ? null : point.y
}

/** The period and the point before it, as `toTrendValues` gives the key figures; none for the series' first point. */
export function trendAt(series: AnalyticsSeries, label: string): { readonly previousValue: number; readonly currentValue: number } | undefined {
  const index = series.data.findIndex((entry) => String(entry.x) === label)
  if (index < 1) return undefined
  const previous = series.data[index - 1]
  const current = series.data[index]
  return previous === undefined || current === undefined ? undefined : { previousValue: previous.y, currentValue: current.y }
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
      const total = read('total')
      const perCapita = read('per-capita')
      if (total === null || perCapita === null) return null
      const population = total / perCapita
      return Number.isFinite(population) && population > 0 ? Math.round(population) : null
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

/** A row on a transfer code (51.01, 51.02): the same prefixes as the app's „exclude transfers" option. */
export const isTransferRow = (row: Pick<AggregatedNode, 'ec_c'>): boolean => {
  const code = row.ec_c ?? ''
  return DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES.some((prefix) => code === prefix || code.startsWith(`${prefix}.`))
}

/** The expense rows' sum and the part on transfer codes; no extra read. */
export function transferFigures(rows: readonly AggregatedNode[]): { readonly transfers: number; readonly expenses: number } {
  let transfers = 0
  let expenses = 0
  for (const row of rows) {
    expenses += row.amount
    if (isTransferRow(row)) transfers += row.amount
  }
  return { transfers, expenses }
}

/**
 * One synthetic `ExecutionLineItem` per aggregated row, for the grouped lines. The grouped block and its Markdown
 * export read only `account_category`, the two classifications (code and name) and `amount`; the rest is filled so
 * the type holds and is never read (ytd/quarterly/monthly = amount, no funding source, no expense type).
 */
export function toLineItems(rows: readonly AggregatedNode[], accountCategory: 'ch' | 'vn'): readonly ExecutionLineItem[] {
  return rows.map((row, index) => ({
    line_item_id: `group:${accountCategory}:${String(index)}`,
    account_category: accountCategory,
    funding_source_id: 0,
    functionalClassification: { functional_code: row.fn_c ?? '', functional_name: row.fn_n ?? '' },
    economicClassification: row.ec_c ? { economic_code: row.ec_c, economic_name: row.ec_n ?? '' } : null,
    ytd_amount: row.amount,
    quarterly_amount: row.amount,
    monthly_amount: row.amount,
    amount: row.amount,
  }))
}

// ───────────────────────────────────────────────────────────── members ──

export type GroupMemberAmount = {
  readonly cui: string
  readonly population: number | null
  /** In the selected measure; null when the API has none (per inhabitant for a body with no population). */
  readonly amount: number | null
  /** Always in lei, for the share of the group's expenses. */
  readonly totalAmount: number
}

/** The members' expenses in the selected measure. A member with no report of the kind is not in the answer. */
export function useGroupMemberAmounts(base: GroupFilterBase, reportPeriod: ReportPeriodInput, enabled: boolean): ReadState<readonly GroupMemberAmount[]> {
  const query = useQuery({
    queryKey: [...KEY, 'members', ...baseKey(base), periodKey(reportPeriod)],
    queryFn: async () => {
      const answer = await fetchEntityAnalytics({
        filter: groupFilter(base, 'ch', reportPeriod),
        sort: { by: 'total_amount', order: 'DESC' },
        limit: 100,
      })
      return answer.nodes.map((node) => ({
        cui: String(node.entity_cui),
        population: typeof node.population === 'number' ? node.population : null,
        amount: typeof node.amount === 'number' && Number.isFinite(node.amount) ? node.amount : null,
        totalAmount: Number(node.total_amount ?? 0),
      }))
    },
    enabled,
    staleTime: STALE_TIME,
  })
  return toReadState(query)
}
