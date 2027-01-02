import { GRAPHQL_INVALID_INPUT_CODE, isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'

/** The API refused the party's code itself (`field`: the scope's name for it), not another part of the read (a sort it withholds). */
export function refusesCode(error: unknown, field: 'authorityCui' | 'supplierCui'): boolean {
  return isGraphQLInvalidInput(error) && error.graphQLErrors.some((entry) => entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE && entry.extensions.field === field)
}
