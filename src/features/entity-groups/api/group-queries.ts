/**
 * The group page's reads as query options: the route's loader prefetches some on the server and the page reads the
 * same options in the browser, so every key is built from the arguments alone. Every money read takes one filter base
 * (`groupFilter`): a report kind always sent (none makes the API add both), the confirmed members' CUIs
 * (`groupMemberCuis`), the measure, RON, nominal,
 * and the page's one report period (or, for the evolution, its trend period). Every read passes the query's abort
 * signal. Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'

import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import { DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES } from '@/lib/analytics-defaults'
import { getChartAnalytics } from '@/lib/api/charts'
import type { ExecutionLineItem } from '@/lib/api/entities'
import { fetchCompleteAggregatedLineItems, fetchEntityAnalytics } from '@/lib/api/entity-analytics'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { getPeriodLabels } from '@/lib/period-utils'
import type { AnalyticsFilterType, AnalyticsSeries } from '@/schemas/charts'
import { toReportTypeValue, type ReportPeriodInput } from '@/schemas/reporting'
import { MAX_GROUP_MEMBERS } from '../lib/group-address'
import type { GroupMeasure, GroupReportType } from '../lib/group-search'

const STALE_TIME = 5 * 60_000
const KEY = 'entity-group'

// ──────────────────────────────────────────────────────── the filter ──

export type GroupFilterBase = { readonly cuis: readonly string[]; readonly reportType: GroupReportType; readonly measure: GroupMeasure }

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

/**
 * One rule for every read: between one and `MAX_GROUP_MEMBERS` codes. The identity and member reads ask for at most
 * that many rows, so a longer list would come back cut without a sign; the page caps the address before it reads.
 */
function assertGroupSize(cuis: readonly string[]): void {
  if (cuis.length === 0 || cuis.length > MAX_GROUP_MEMBERS) throw new Error(`A group read needs 1 to ${String(MAX_GROUP_MEMBERS)} CUIs, not ${String(cuis.length)}.`)
}

/** The filter values of a key; the query client hashes objects with sorted keys, so the order of building is free. */
const baseKey = (base: GroupFilterBase) => {
  assertGroupSize(base.cuis)
  return { cuis: base.cuis.join('-'), reportType: base.reportType, measure: base.measure }
}

// ──────────────────────────────────────────────────────────── identity ──

const nullableText = z.string().nullish().transform((value) => value ?? null)

const IdentityNodeSchema = z
  .object({
    cui: z.string(),
    name: z.string(),
    isUat: z.boolean().nullish().transform((value) => value ?? null),
    /** „uat_commune", „uat_sector", „uat_county", „health_hospital"…: an open set. */
    category: nullableText,
    /** The territory's SIRUTA code: the key of the UAT GeoJSON (`natcode`). A hospital carries its town's. */
    territorialSirutaCode: z.union([z.string(), z.number()]).nullish().transform((value) => (value === null || value === undefined ? null : String(value).trim() || null)),
    territory: z.object({ name: nullableText, countyName: nullableText }).nullish(),
  })
  .transform(({ territory, ...identity }) => ({ ...identity, localityName: territory?.name ?? null, countyName: territory?.countyName ?? null }))
const IdentityResponseSchema = z.object({
  referencePublicEntities: z.object({ edges: z.array(z.object({ node: IdentityNodeSchema })) }),
})

export type GroupIdentity = {
  readonly cui: string
  readonly name: string
  readonly isUat: boolean | null
  readonly category: string | null
  readonly territorialSirutaCode: string | null
  /** The territory's names as the public list spells them („FLOREȘTI", „CLUJ"). */
  readonly localityName: string | null
  readonly countyName: string | null
}

export const GROUP_IDENTITY_QUERY = /* GraphQL */ `
  query EntityGroupIdentity($filter: ReferencePublicEntityFilter!, $limit: Int!) {
    referencePublicEntities(filter: $filter, first: $limit) {
      edges { node { cui name isUat category territorialSirutaCode territory { name countyName } } }
    }
  }
`

/** The identity read's variables: the CUIs, and room for all of them. */
export const groupIdentityVariables = (cuis: readonly string[]) => ({ filter: { cui: { in: [...cuis] } }, limit: MAX_GROUP_MEMBERS })

/** The identity answer, checked; a bad shape fails the read instead of being taken as no institutions. */
export const parseGroupIdentities = (response: unknown): readonly GroupIdentity[] => IdentityResponseSchema.parse(response).referencePublicEntities.edges.map(({ node }) => node)

/** Which of the CUIs are public institutions. A company or an unknown code is simply absent from the answer. */
export const groupIdentityQueryOptions = (cuis: readonly string[]) => {
  assertGroupSize(cuis)
  return queryOptions({
    queryKey: [KEY, 'identity', cuis.join('-')],
    queryFn: async ({ signal }): Promise<readonly GroupIdentity[]> =>
      parseGroupIdentities(await graphqlQuery<unknown>(GROUP_IDENTITY_QUERY, groupIdentityVariables(cuis), { signal, auth: 'none' })),
    staleTime: STALE_TIME,
  })
}

/** The members in the address's order; a CUI the identity read did not return is no member. */
export function splitMembers(identities: readonly GroupIdentity[], cuis: readonly string[]): { readonly members: readonly GroupIdentity[]; readonly unknownCuis: readonly string[] } {
  const byCui = new Map(identities.map((identity) => [identity.cui, identity]))
  const members: GroupIdentity[] = []
  const unknownCuis: string[] = []
  for (const cui of cuis) {
    const identity = byCui.get(cui)
    if (identity === undefined) unknownCuis.push(cui)
    else members.push(identity)
  }
  return { members, unknownCuis }
}

/**
 * The CUI list of every money read: the confirmed members, in the address's (ascending) order. Never the address's
 * own list: the API refuses the whole scope per inhabitant when one code is unknown, and sums a reporting code that has
 * no reference row while the page calls it left out. The loader and the page both build it here, so the keys match.
 */
export const groupMemberCuis = (identities: readonly GroupIdentity[], cuis: readonly string[]): readonly string[] =>
  splitMembers(identities, cuis).members.map((member) => member.cui)

// ──────────────────────────────────────────────── key figures, trends ──

/** The trend series; the period's figures are read from them. */
export type GroupKeyFigures = { readonly income: AnalyticsSeries; readonly expense: AnalyticsSeries }

/** A series' points by period label, without the periods the API says are missing. */
export const answeredPoints = (series: AnalyticsSeries): ReadonlyMap<string, number> => {
  const missing = new Set(series.missingPeriods ?? [])
  return new Map(series.data.flatMap((point) => (missing.has(String(point.x)) ? [] : [[String(point.x), point.y] as const])))
}

/** As `toAnalyticsSeries` in entities-redesign shapes a trend: x the period label, in the period's order, only what answered. */
export function shapeSeries(id: string, unit: string, period: ReportPeriodInput, labels: readonly string[], values: ReadonlyMap<string, number>): AnalyticsSeries {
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
 * Income and expenses over the trend period in the measure (the years; or the selected year's quarters or months).
 * The balance is the page's: income − expenses, only where both answer.
 */
export const groupSeriesQueryOptions = (base: GroupFilterBase, trendPeriod: ReportPeriodInput) =>
  queryOptions({
    queryKey: [KEY, 'series', baseKey(base), trendPeriod],
    queryFn: async ({ signal }): Promise<GroupKeyFigures> => {
      const answer = await getChartAnalytics(
        [
          { seriesId: 'income', filter: groupFilter(base, 'vn', trendPeriod) },
          { seriesId: 'expense', filter: groupFilter(base, 'ch', trendPeriod) },
        ],
        signal,
      )
      const income = answer.find((series) => series.seriesId === 'income')
      const expense = answer.find((series) => series.seriesId === 'expense')
      if (!income || !expense) throw new Error('The analytics answer lacks a series.')
      const unit = base.measure === 'per_capita' ? 'RON/capita' : 'RON'
      const labels = getPeriodLabels(trendPeriod)
      return {
        income: shapeSeries('income', unit, trendPeriod, labels, answeredPoints(income)),
        expense: shapeSeries('expense', unit, trendPeriod, labels, answeredPoints(expense)),
      }
    },
    staleTime: STALE_TIME,
  })

/** The report period's label: „2025", „2025-Q2", „2025-03". */
export const periodAnchor = (period: ReportPeriodInput): string => String(period.selection.interval?.start ?? period.selection.dates?.[0] ?? '')

/** A period's value in a series; null when it did not answer or the API marks it missing (never a zero). */
export function valueAt(series: AnalyticsSeries, label: string): number | null {
  if (series.missingPeriods?.includes(label)) return null
  const point = series.data.find((entry) => String(entry.x) === label)
  return point === undefined ? null : point.y
}

/** The period just before: „2024" for „2025", „2025-Q1" for „2025-Q2", „2024-12" for „2025-01"; null for another label. */
export function previousPeriodLabel(label: string): string | null {
  const year = /^(\d{4})$/u.exec(label)
  if (year) return String(Number(year[1]) - 1)
  const quarter = /^(\d{4})-Q([1-4])$/u.exec(label)
  if (quarter) return Number(quarter[2]) > 1 ? `${quarter[1]}-Q${String(Number(quarter[2]) - 1)}` : `${String(Number(quarter[1]) - 1)}-Q4`
  const month = /^(\d{4})-(0[1-9]|1[0-2])$/u.exec(label)
  if (month) return Number(month[2]) > 1 ? `${month[1]}-${String(Number(month[2]) - 1).padStart(2, '0')}` : `${String(Number(month[1]) - 1)}-12`
  return null
}

/**
 * The period and the one just before it, for the change badge. By label, never by position: across a gap (2024
 * missing) 2025 has no badge, rather than one against 2023.
 */
export function trendAt(series: AnalyticsSeries, label: string): { previousValue: number; currentValue: number } | undefined {
  const previousLabel = previousPeriodLabel(label)
  const currentValue = valueAt(series, label)
  const previousValue = previousLabel === null ? null : valueAt(series, previousLabel)
  return currentValue === null || previousValue === null ? undefined : { previousValue, currentValue }
}

// ─────────────────────────────────────────────────────────── population ──

/** A positive, finite figure: a total or a per-inhabitant amount a population can be derived from. */
const usable = (value: number | null): value is number => value !== null && Number.isFinite(value) && value > 0

/**
 * The combined population, derived: the period's expenses in total ÷ the same per inhabitant. The API divides by the
 * group's territory, so this is never the members' rows added up (Bucharest's seven would count the city twice).
 */
export function combinedPopulation(total: number | null, perInhabitant: number | null): number | null {
  if (!usable(total) || !usable(perInhabitant)) return null
  const population = Math.round(total / perInhabitant)
  return Number.isFinite(population) && population > 0 ? population : null
}

/** Independent of the measure shown, so it does not reread on the per-inhabitant toggle. */
export const groupPopulationQueryOptions = (base: GroupFilterBase, reportPeriod: ReportPeriodInput) => {
  assertGroupSize(base.cuis)
  return queryOptions({
    queryKey: [KEY, 'population', { cuis: base.cuis.join('-'), reportType: base.reportType }, reportPeriod],
    queryFn: async ({ signal }): Promise<number | null> => {
      const answer = await getChartAnalytics(
        [
          { seriesId: 'total', filter: groupFilter(base, 'ch', reportPeriod, 'total') },
          { seriesId: 'per-capita', filter: groupFilter(base, 'ch', reportPeriod, 'per_capita') },
        ],
        signal,
      )
      const read = (id: string) => {
        const series = answer.find((entry) => entry.seriesId === id)
        return series === undefined ? null : valueAt(series, periodAnchor(reportPeriod))
      }
      return combinedPopulation(read('total'), read('per-capita'))
    },
    staleTime: STALE_TIME,
  })
}

// ──────────────────────────────────────────────────────────── breakdown ──

/** One account category's classification rows for the report period, complete or failed (never truncated). */
export const groupBreakdownQueryOptions = (base: GroupFilterBase, reportPeriod: ReportPeriodInput, accountCategory: 'ch' | 'vn') =>
  queryOptions({
    queryKey: [KEY, 'breakdown', baseKey(base), reportPeriod, accountCategory],
    queryFn: async ({ signal }): Promise<readonly AggregatedNode[]> => (await fetchCompleteAggregatedLineItems(groupFilter(base, accountCategory, reportPeriod), signal)).nodes,
    staleTime: STALE_TIME,
  })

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

export type GroupMemberFigures = {
  readonly cui: string
  readonly population: number | null
  /** In lei; null when the API has none (unknown, never 0). */
  readonly totalAmount: number | null
  /** Per inhabitant; null for a body with no population. */
  readonly perCapitaAmount: number | null
}

type EntityAnalyticsNode = Awaited<ReturnType<typeof fetchEntityAnalytics>>['nodes'][number]

const knownNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)

/** One member's row of the entity analytics answer. */
export const toGroupMemberFigures = (nodes: readonly EntityAnalyticsNode[]): readonly GroupMemberFigures[] =>
  nodes.map((node) => ({
    cui: String(node.entity_cui),
    population: knownNumber(node.population),
    totalAmount: knownNumber(node.total_amount),
    perCapitaAmount: knownNumber(node.per_capita_amount),
  }))

/** The approved prototype's row, kept as it was (the prototype is not edited): its total reads an unknown one as 0. */
export type GroupMemberAmount = { readonly cui: string; readonly population: number | null; readonly amount: number | null; readonly totalAmount: number }

/** The prototype's reading of the answer; the page reads `toGroupMemberFigures`, where an unknown total stays unknown. */
export const toGroupMemberAmounts = (nodes: readonly EntityAnalyticsNode[]): readonly GroupMemberAmount[] =>
  nodes.map((node) => ({ cui: String(node.entity_cui), population: knownNumber(node.population), amount: knownNumber(node.amount), totalAmount: knownNumber(node.total_amount) ?? 0 }))

/**
 * The members' expenses. A member with no report of the kind is not in the answer. Asked in total for both measures: each
 * row carries both amounts, and asked per inhabitant the API leaves out every body with no population of its own.
 */
export const groupMemberAmountsQueryOptions = ({ cuis, reportType }: GroupFilterBase, reportPeriod: ReportPeriodInput) => {
  const base: GroupFilterBase = { cuis, reportType, measure: 'total' }
  return queryOptions({
    queryKey: [KEY, 'members', baseKey(base), reportPeriod],
    queryFn: async ({ signal }): Promise<readonly GroupMemberFigures[]> => {
      const answer = await fetchEntityAnalytics({
        filter: groupFilter(base, 'ch', reportPeriod),
        sort: { by: 'total_amount', order: 'DESC' },
        limit: MAX_GROUP_MEMBERS,
        signal,
      })
      return toGroupMemberFigures(answer.nodes)
    },
    staleTime: STALE_TIME,
  })
}
