import { GraphQLRequestError, graphqlQuery, type GraphQLQueryOptions } from '@/lib/graphql/graphql-client'

/** The act's whole repeal, read by `mapRepeal` (`lib/act-repeal.ts`). */
export const REPEAL_FIELD = 'repeal { from by { actId displayCitation canonical { den } } }'

/** An API from before `LegalAct.repeal` refused that field at validation, and nothing else. */
const isPreRepealApiError = (error: unknown): boolean =>
  error instanceof GraphQLRequestError && error.graphQLErrors.length > 0 && error.graphQLErrors.every((entry) => /^Cannot query field "repeal" on type "LegalAct"\./u.test(entry.message))

/**
 * A read of acts with their repeal. An API that does not serve the field (a release under way, or one rolled back) is
 * asked again without it: the page works and says no repeal line. Such an API also serves the old status of Legea
 * 50/1991 and Legea 350/2001, so a server rolled back that far takes the client back with it.
 */
export async function queryActsWithRepeal<T>(query: string, variables: Record<string, unknown>, options: GraphQLQueryOptions): Promise<T> {
  try {
    return await graphqlQuery<T>(query, variables, options)
  } catch (error) {
    if (!isPreRepealApiError(error)) throw error
    return graphqlQuery<T>(query.replace(REPEAL_FIELD, ''), variables, options)
  }
}
