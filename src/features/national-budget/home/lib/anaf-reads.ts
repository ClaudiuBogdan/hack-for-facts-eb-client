import { prepareFilterForServer } from '@/lib/filterUtils'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { AnalyticsFilterType } from '@/schemas/charts'

// Keep the same grouping as the explorer. Only ask for the two fields needed
// to sum chapters, rather than thousands of repeated classification names.
const CHAPTERS = /* GraphQL */ `
  query BudgetNationalChapters($filter: AnalyticsFilterInput!, $limit: Int) {
    aggregatedLineItems(filter: $filter, limit: $limit) {
      nodes { fn_c: functional_code amount }
      pageInfo { totalCount hasNextPage }
    }
  }
`
const AUTHORITIES = /* GraphQL */ `
  query BudgetNationalAuthorities($filter: AnalyticsFilterInput!, $limit: Int, $sort: SortOrder) {
    entityAnalytics(filter: $filter, limit: $limit, sort: $sort) {
      nodes { entity_cui entity_name amount }
      pageInfo { totalCount hasNextPage }
    }
  }
`

type Chapter = { readonly fn_c: string | null; readonly amount: number }
type Authority = { readonly entity_cui: string; readonly entity_name: string; readonly amount: number }
type Page<T> = {
  readonly nodes: readonly T[]
  readonly pageInfo: { readonly hasNextPage: boolean; readonly totalCount: number }
}

function complete<T extends { readonly amount: number }>(page: Page<T>) {
  if (page.pageInfo.hasNextPage || page.nodes.length !== page.pageInfo.totalCount) throw new Error('Incomplete budget distribution')
  if (page.nodes.some((node) => !Number.isFinite(node.amount))) throw new Error('Unavailable budget amount')
  return page.nodes
}

export async function readChapterRows(filter: AnalyticsFilterType, signal?: AbortSignal) {
  const page = await graphqlQuery<{ aggregatedLineItems: Page<Chapter> }>(
    CHAPTERS, { filter: prepareFilterForServer(filter), limit: 100_000 }, { auth: 'none', signal },
  )
  return complete(page.aggregatedLineItems)
}

export async function readAuthorities(filter: AnalyticsFilterType, limit: number, signal?: AbortSignal) {
  const page = await graphqlQuery<{ entityAnalytics: Page<Authority> }>(
    AUTHORITIES,
    { filter: prepareFilterForServer(filter), limit, sort: { by: 'amount', order: 'DESC' } },
    { auth: 'none', signal },
  )
  return complete(page.entityAnalytics)
}
