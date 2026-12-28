import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { AUTH_SCOPED_META, type AuthScope } from '@/lib/auth/auth-scope'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { canSearch, type AuditSearch } from '../search'

export const PAGE_SIZE = 20

const reportSchema = z.object({
  id: z.string(),
  isFollowUp: z.boolean(),
  auditType: z.enum(['financial', 'compliance', 'performance', 'other']),
  reportNumber: z.string().nullable(),
  date: z.iso.date(),
  dateKind: z.enum(['report', 'follow_up', 'catalogue']),
  followedReportNumber: z.string().nullable(),
  followedReportDate: z.iso.date().nullable(),
  title: z.string(),
  auditedBody: z.string().nullable(),
  county: z.string().nullable(),
  entityCui: z.string().nullable(),
  entityName: z.string().nullable(),
  documents: z.array(z.object({
    role: z.enum(['main_report', 'follow_up', 'annex', 'summary']),
    url: z.string(),
  })),
  sourceUrl: z.string(),
})

const count = z.number().int().nonnegative()

const responseSchema = z.object({
  courtAuditReports: z.object({
    items: z.array(reportSchema),
    page: z.number().int().positive(),
    total: count,
    counts: z.object({ all: count, financial: count, compliance: count, performance: count, other: count, followUp: count }),
    // Null when nothing is loaded: no list to speak of, so the read counts as failed.
    catalogueReadOn: z.iso.date(),
  }),
})

export type AuditReport = z.infer<typeof reportSchema>
export type AuditPage = z.infer<typeof responseSchema>['courtAuditReports']

const REPORTS_QUERY = `query CourtAuditReports($filter: CourtAuditReportsFilter, $page: Int!, $pageSize: Int!) {
  courtAuditReports(filter: $filter, page: $page, pageSize: $pageSize) {
    page total catalogueReadOn
    counts { all financial compliance performance other followUp }
    items {
      id isFollowUp auditType reportNumber date dateKind followedReportNumber followedReportDate
      title auditedBody county entityCui entityName sourceUrl documents { role url }
    }
  }
}`

export function reportsQuery(
  { q, kind, year, county, page = 1, entityCui }: AuditSearch & { readonly entityCui?: string },
  scope?: AuthScope,
) {
  const filter = {
    ...(canSearch(q) && { q: { contains: q } }),
    ...(kind === 'follow-up' ? { followUp: { eq: true } } : kind && { followUp: { eq: false }, auditType: { eq: kind } }),
    ...(year && { year: { eq: year } }),
    ...(county && { county: { eq: county } }),
    ...(entityCui && { entityCui: { eq: entityCui } }),
  }
  const variables = { filter, page, pageSize: entityCui ? 100 : PAGE_SIZE }
  return queryOptions({
    queryKey: ['court-audits', variables, page > 1 ? scope : 'public'],
    ...(page > 1 && { meta: AUTH_SCOPED_META }),
    queryFn: async ({ signal }) => {
      const response = await graphqlQuery<unknown>(REPORTS_QUERY, variables, {
        operationName: 'CourtAuditReports',
        auth: page > 1 ? 'gated' : 'none',
        signal: withDeadline(signal, import.meta.env.SSR ? 4000 : undefined) ?? signal,
      })
      return responseSchema.parse(response).courtAuditReports
    },
    // The catalogue is read by hand, months apart.
    staleTime: 60 * 60_000,
    retry: false,
    retryOnMount: false,
  })
}
