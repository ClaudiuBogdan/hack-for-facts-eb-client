import { queryOptions } from '@tanstack/react-query'
import { AnalyticsFilterSchema, createDefaultExecutionYearReportPeriod } from '@/schemas/charts'
import type { AnalyticsFilterType, Currency } from '@/schemas/charts'
import { parseSearchParamJson } from '@/lib/router-search'
import { generateHash } from '@/lib/utils'
import { fetchEntityAnalytics, entityRankingFilter } from '@/lib/api/entity-analytics'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { z } from 'zod'

export const defaultEntityAnalyticsFilter: AnalyticsFilterType = {
  account_category: 'ch',
  report_period: createDefaultExecutionYearReportPeriod(),
  normalization: 'total',
  report_type: 'Executie bugetara agregata la nivel de ordonator principal',
}

/**
 * A ranking is always of a period the page names (ENT-004). Without one, taken out in the filters or never in the link, the
 * request would add up every year from 2016 on: the page reads the year it opens on instead, or an older link's `reporting_years`.
 * Only on reading: the address keeps what the reader left in it.
 */
function withPeriod(filter: AnalyticsFilterType): AnalyticsFilterType {
  const selection = filter.report_period?.selection
  if (selection?.interval || selection?.dates?.length) return filter
  const years = filter.reporting_years ?? []
  return {
    ...filter,
    report_period: years.length > 0 ? ({ type: 'YEAR', selection: { dates: years.map(String) } } as AnalyticsFilterType['report_period']) : defaultEntityAnalyticsFilter.report_period,
  }
}

export const entityAnalyticsFilterSchema = z.preprocess(parseSearchParamJson, AnalyticsFilterSchema).transform(withPeriod)

/**
 * `/entity-analytics`'s URL state. Here rather than in the route file, which
 * every page loads: the route imports this module when it is matched, so the
 * chart schemas it is built from load with it (docs/route-contracts.md).
 */
export const entityAnalyticsSearchSchema = z.object({
  view: z.enum(['table', 'chart', 'line-items']).default('table'),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().default(1),
  pageSize: z.coerce.number().default(25),
  filter: entityAnalyticsFilterSchema.default(defaultEntityAnalyticsFilter),
})

export type EntityAnalyticsUrlState = z.infer<typeof entityAnalyticsSearchSchema>

/** Every key of the address: the ranking's, and those of the breakdown under it. */
const entityAnalyticsAddressSchema = entityAnalyticsSearchSchema.extend({
  treemapPrimary: z.enum(['fn', 'ec']).optional(),
  treemapDepth: z.enum(['chapter', 'subchapter', 'paragraph']).optional(),
  treemapPath: z.string().optional(),
  transferFilter: z.enum(['all', 'no-transfers', 'transfers-only']).optional().default('all'),
})

export type EntityAnalyticsAddressState = z.infer<typeof entityAnalyticsAddressSchema>

/**
 * The address without the keys whose value cannot be read (`page=abc`, a link cut inside its `filter`); null when all
 * can. A filter goes as a whole: without the one condition nobody could read, the rest would be another question.
 */
export function entityAnalyticsAddressWithoutUnread(search: Record<string, unknown>): Record<string, unknown> | null {
  const read = entityAnalyticsAddressSchema.safeParse(search)
  if (read.success) return null
  const unread = new Set(read.error.issues.map(({ path }) => String(path[0])))
  return Object.fromEntries(Object.entries(search).filter(([key]) => !unread.has(key)))
}

/** The address as the pages read it: a value that cannot be read counts as absent. The routes also move to the address without it. */
export function readEntityAnalyticsAddress(search: Record<string, unknown>): EntityAnalyticsAddressState {
  return entityAnalyticsAddressSchema.parse(entityAnalyticsAddressWithoutUnread(search) ?? search)
}

export function resolveEntityAnalyticsFilter(
  filter: AnalyticsFilterType,
  preferences: { currency: Currency; inflationAdjusted: boolean },
): AnalyticsFilterType {
  const raw = filter.normalization ?? 'total'
  const euroAlias = raw === 'total_euro' || raw === 'per_capita_euro'
  const normalization = raw === 'total_euro' ? 'total' : raw === 'per_capita_euro' ? 'per_capita' : raw
  return {
    ...filter,
    normalization,
    currency: euroAlias ? 'EUR' : (filter.currency ?? preferences.currency),
    inflation_adjusted: normalization === 'percent_gdp' ? false : (filter.inflation_adjusted ?? preferences.inflationAdjusted),
  }
}

/**
 * One page of the ranking (`/entity-analytics`, `/public-institutions`). The
 * first page is everyone's; a later one a signed-in visitor's (owner,
 * 1 December 2026), so its answer is dropped when the identity changes.
 */
export function entityAnalyticsQueryOptions(input: {
  filter: AnalyticsFilterType; sortBy?: string; sortOrder: 'asc' | 'desc'; page: number; pageSize: number;
}) {
  const { filter, sortBy, sortOrder, page, pageSize } = input
  return queryOptions({
    queryKey: ['native-entity-analytics', generateHash(JSON.stringify(filter)), sortBy, sortOrder, page, pageSize],
    meta: page > 1 ? AUTH_SCOPED_META : undefined,
    queryFn: ({ signal }) => fetchEntityAnalytics({
      signal,
      filter: entityRankingFilter(filter),
      sort: sortBy ? { by: sortBy === 'county_name' ? 'county_code' : sortBy, order: sortOrder } : undefined,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  })
}
