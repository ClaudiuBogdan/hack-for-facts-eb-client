import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { judicialAggregateSchema } from '@/schemas/judicial'
import type { SourceDates } from '../lib/analysis-notes'
import { NO_CASES, type Caseload, type CaseloadRead } from '../lib/analysis-plans'
import { JUSTICE_LAST_CAPTURE_YEAR } from '../lib/hub-years'

/**
 * The analysis page's reads (design.md §15): `judicialCaseload` by a
 * grouping and a filter, as `analysis-plans.ts` plans them — counts only, a
 * group's key and its count, and the filtered set's total — and how recent
 * the sources behind them are.
 */

export const ANALYSIS_CASELOAD_QUERY = `query JusticeAnalysisCaseload($groupBy: JudicialAggregateGroupBy!, $filter: JudicialCasesFilter) {
  judicialCaseload(groupBy: $groupBy, filter: $filter) { denominator groups { key caseCount } }
}`

export function caseloadOf(data: unknown): Caseload {
  const parsed = judicialAggregateSchema.parse((data as { readonly judicialCaseload?: unknown } | null)?.judicialCaseload)
  return { total: parsed.denominator, groups: parsed.groups.map((group) => ({ key: group.key, count: group.caseCount })) }
}

/** A read; one with nothing to read answers zero without asking. */
export async function fetchCaseload(read: CaseloadRead, signal?: AbortSignal): Promise<Caseload> {
  if (read.filter === null) return NO_CASES
  const data = await graphqlQuery<unknown>(ANALYSIS_CASELOAD_QUERY, { groupBy: read.groupBy, filter: read.filter }, { operationName: 'JusticeAnalysisCaseload', signal })
  return caseloadOf(data)
}

export const SOURCE_DATES_QUERY = `query JusticeSourceDates($portal: JudicialCasesFilter, $iccj: JudicialCasesFilter) {
  portal: judicialCases(filter: $portal, sort: modifiedAt, dir: DESC, first: 1) { edges { node { latestSourceModifiedAt } } }
  iccj: judicialCases(filter: $iccj, sort: openedAt, dir: DESC, first: 1) { edges { node { sourceOpenedAt } } }
}`

/**
 * The newest cases' date in each source. The Portal's is looked for among the last two years' cases only: the newest
 * change is a recent case's (in January's first days one of the year before), and over every year the API takes twice as
 * long. The ÎCCJ's archive stores no modification, so its cases answer for themselves.
 */
const SOURCE_DATES_FILTERS = { portal: { year: { gte: JUSTICE_LAST_CAPTURE_YEAR - 1 } }, iccj: { courtLevel: { in: ['inalta_curte'] } } }

const sourceDatesSchema = z.object({
  portal: z.object({ edges: z.array(z.object({ node: z.object({ latestSourceModifiedAt: z.string().nullable() }) })) }),
  iccj: z.object({ edges: z.array(z.object({ node: z.object({ sourceOpenedAt: z.string().nullable() }) })) }),
})

export async function fetchSourceDates(signal?: AbortSignal): Promise<SourceDates> {
  const data = sourceDatesSchema.parse(await graphqlQuery<unknown>(SOURCE_DATES_QUERY, SOURCE_DATES_FILTERS, { operationName: 'JusticeSourceDates', signal }))
  return { portal: data.portal.edges[0]?.node.latestSourceModifiedAt ?? null, iccj: data.iccj.edges[0]?.node.sourceOpenedAt ?? null }
}
