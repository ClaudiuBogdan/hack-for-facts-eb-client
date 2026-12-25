import { GraphQLRequestError, graphqlQuery, type GraphQLQueryOptions } from '@/lib/graphql/graphql-client'

/** The act's whole repeal, read by `mapRepeal` (`lib/act-repeal.ts`). */
export const REPEAL_FIELD = 'repeal { from by { actId displayCitation canonical { den } } }'
/** The law by which Parliament rejected an ordinance, read by `mapRejectedBy` (`lib/act-repeal.ts`); null for every other act. */
export const REJECTED_FIELD = 'rejectedBy { actId displayCitation }'
/** Why the act's facts are left out (`lib/act-withheld.ts`); null for almost every act. */
export const WITHHELD_FIELD = 'withheldReason'

/** The fields of `LegalAct` an API of an earlier release does not serve, by the name its refusal gives. */
const NEW_FIELDS: ReadonlyMap<string, string> = new Map([
  ['repeal', REPEAL_FIELD],
  ['rejectedBy', REJECTED_FIELD],
  ['withheldReason', WITHHELD_FIELD],
])

/** The new fields the API refused at validation, or none when it refused anything else too. */
function refusedNewFields(error: unknown): readonly string[] {
  if (!(error instanceof GraphQLRequestError)) return []
  const fields = error.graphQLErrors.map((entry) => NEW_FIELDS.get(/^Cannot query field "(\w+)" on type "LegalAct"\./u.exec(entry.message)?.[1] ?? ''))
  return fields.every((field): field is string => field !== undefined) ? [...new Set(fields)] : []
}

/**
 * A read of acts with their newest fields. An API that does not serve one (a release under way, or one rolled back) is
 * asked again without it: the page works and says nothing of what that field tells. An API from before `repeal` also
 * serves the old status of Legea 50/1991 and Legea 350/2001, so a server rolled back that far takes the client back with it.
 */
export async function queryActs<T>(query: string, variables: Record<string, unknown>, options: GraphQLQueryOptions): Promise<T> {
  try {
    return await graphqlQuery<T>(query, variables, options)
  } catch (error) {
    const refused = refusedNewFields(error)
    if (refused.length === 0) throw error
    return graphqlQuery<T>(refused.reduce((text, field) => text.replace(field, ''), query), variables, options)
  }
}
