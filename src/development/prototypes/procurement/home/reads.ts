import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { MARK_FIELDS, marksOf, marksSchema } from '../shared/award-rows'

const PAGE = 50

/** The country's largest contracts and orders of a year, up to 50, with how many there are. */
export function useNationalMarks(year: number) {
  return useQuery({
    queryKey: ['prototype', 'home', 'marks', year],
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }) =>
      marksOf(
        z
          .object({ marks: marksSchema })
          .parse(
            await graphqlQuery(`query PrototypeNationalMarks($scope: ProcurementAnalysisScopeInput!, $size: Int) { marks: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) { ${MARK_FIELDS} } }`, { scope: { grain: 'contract', year }, size: PAGE }, { operationName: 'PrototypeNationalMarks', signal }),
          ).marks,
      ),
  })
}
