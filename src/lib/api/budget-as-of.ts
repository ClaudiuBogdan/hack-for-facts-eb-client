import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'

const BUDGET_AS_OF_QUERY = /* GraphQL */ `
  query BudgetAsOf {
    budgetAsOf { latestCompleteYear }
  }
`
const BudgetAsOfSchema = z.object({ budgetAsOf: z.object({ latestCompleteYear: z.number().int().nullish() }).nullish() })

/**
 * The newest year whose twelve months are loaded and checked, the same for every institution and selection; null when
 * the API does not say. A later year is partial (`isPartialYear`), also in January, until its December reports are in.
 */
export function latestCompleteYearQueryOptions() {
  return queryOptions({
    queryKey: ['budget-as-of', 'latest-complete-year'],
    queryFn: async ({ signal }) => BudgetAsOfSchema.parse(await graphqlQuery<unknown>(BUDGET_AS_OF_QUERY, {}, { signal, auth: 'none' })).budgetAsOf?.latestCompleteYear ?? null,
    staleTime: 30 * 60_000,
  })
}
