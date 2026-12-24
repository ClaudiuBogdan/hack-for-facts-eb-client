import { isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'

/** The API refused the party's code itself (`field`: the scope's name for it), not another part of the read (a sort it withholds). */
export function refusesCode(error: unknown, field: 'authorityCui' | 'supplierCui'): boolean {
  return isGraphQLInvalidInput(error) && error.graphQLErrors.some((entry) => entry.extensions?.field === field)
}
