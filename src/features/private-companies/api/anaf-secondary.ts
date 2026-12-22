import { graphqlQuery, GRAPHQL_INVALID_INPUT_CODE, isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'
import { anafSecondarySchema, type AnafLink } from '@/schemas/company-anaf-secondary'

export const ANAF_PAGE_SIZE = 20

const QUERY = /* GraphQL */ `
  query CompanyAnafSecondaryLinks($cui: CUI!, $effectiveDate: Date, $first: Int!, $after: String) {
    companyAnafSecondaryLinks(cui: $cui, effectiveDate: $effectiveDate, first: $first, after: $after) {
      availableEditions { effectiveDate taxpayerClass }
      selectedEditions { effectiveDate taxpayerClass }
      asSecondary { ...AnafLink }
      asCentral {
        visibleObservationCount
        pageInfo { hasNextPage endCursor }
        edges { node { ...AnafLink } }
      }
    }
  }
  fragment AnafLink on CompanyAnafSecondaryLink {
    branchCui parentCui
    edition { effectiveDate taxpayerClass }
    pdf { sourceUrl page }
  }
`

type Request = {
  readonly cui: string
  readonly effectiveDate?: string
  readonly after?: string
  readonly signal?: AbortSignal
}

export function mapAnafPage(raw: unknown, { cui, effectiveDate }: Request) {
  const { availableEditions, selectedEditions, asSecondary, asCentral } = anafSecondarySchema.parse(raw).companyAnafSecondaryLinks
  const branches = asCentral.edges.map(({ node }) => node)
  const { visibleObservationCount: total, pageInfo } = asCentral
  const selected = (link: AnafLink) => selectedEditions.some((edition) =>
    edition.effectiveDate === link.edition.effectiveDate && edition.taxpayerClass === link.edition.taxpayerClass,
  )
  if (
    (effectiveDate && selectedEditions.some((edition) => edition.effectiveDate !== effectiveDate)) ||
    asSecondary.some((link) => link.branchCui !== cui || !selected(link)) ||
    branches.some((link) => link.parentCui !== cui || !selected(link)) ||
    (pageInfo.hasNextPage && !pageInfo.endCursor) ||
    total < branches.length || (total > 0 && !branches.length)
  ) throw new Error('Inconsistent ANAF secondary establishment page')

  return {
    dates: [...new Set(availableEditions.map((edition) => edition.effectiveDate))],
    earlierDates: [...new Set(availableEditions.filter((edition) => !selectedEditions.some((selected) =>
      selected.effectiveDate === edition.effectiveDate && selected.taxpayerClass === edition.taxpayerClass,
    )).map((edition) => edition.effectiveDate))],
    selectedEditions,
    parents: asSecondary,
    branches,
    total,
    next: pageInfo.hasNextPage ? pageInfo.endCursor : null,
    effectiveDate,
  }
}

export type AnafPage = ReturnType<typeof mapAnafPage>
export type AnafEvidence = { readonly page: AnafPage; readonly historical: boolean }

export async function fetchAnafPage({ signal, ...request }: Request) {
  const data = await graphqlQuery<unknown>(QUERY, { ...request, first: ANAF_PAGE_SIZE }, {
    signal, operationName: 'CompanyAnafSecondaryLinks', expectedErrorCodes: [GRAPHQL_INVALID_INPUT_CODE],
  })
  return mapAnafPage(data, request)
}

/**
 * The undated read selects the latest edition independently for each class. Only a code without a profile looks back
 * through the earlier ones: most companies are in no list, and their pages ask once.
 */
export async function findAnafEvidence(cui: string, signal?: AbortSignal, lookBack = true): Promise<AnafEvidence | null> {
  let latest: AnafPage
  try {
    latest = await fetchAnafPage({ cui, signal })
  } catch (error) {
    if (isGraphQLInvalidInput(error) && error.graphQLErrors.every((entry) => entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE)) return null
    throw error
  }
  if (latest.parents.length || latest.branches.length) return { page: latest, historical: false }
  if (!lookBack) return null
  const earlier = await Promise.all(latest.earlierDates.map((effectiveDate) => fetchAnafPage({ cui, effectiveDate, signal })))
  const page = earlier.find(({ parents, branches }) => parents.length || branches.length)
  return page ? { page, historical: true } : null
}

export function groupAnafBranches(branches: readonly AnafLink[]) {
  const groups = new Map<string, AnafLink[]>()
  for (const link of branches) {
    const key = `${link.edition.effectiveDate}-${link.edition.taxpayerClass}`
    const group = groups.get(key) ?? []
    group.push(link)
    groups.set(key, group)
  }
  return [...groups.values()]
}
