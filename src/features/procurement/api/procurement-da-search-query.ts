import { GraphQLRequestError, graphqlQuery, type GraphQLQueryOptions } from '@/lib/graphql/graphql-client'
import { PURCHASE_RECORDS_IN_SEARCH } from '../lib/purchase-records-search'

/** An older API can still serve the reader. Only retry an unsupported selection, never an execution error. */
export async function readPurchaseQuery(
  document: (withIndexing: boolean) => string,
  variables: Record<string, unknown>,
  options: GraphQLQueryOptions,
) {
  const read = async (withIndexing: boolean) => ({ raw: await graphqlQuery<unknown>(document(withIndexing), variables, options), withIndexing })
  if (!PURCHASE_RECORDS_IN_SEARCH) return read(false)
  try {
    return await read(true)
  } catch (error) {
    if (options.signal?.aborted || !(error instanceof GraphQLRequestError) || !error.graphQLErrors.length) throw error
    const unsupported = error.graphQLErrors.every(
      (entry) => !entry.path && (/^Cannot query field "indexing(?:Key)?" on type "ProcurementDaPurchase"\./u).test(entry.message),
    )
    if (!unsupported) throw error
    return read(false)
  }
}
