import { useQuery } from '@tanstack/react-query'
import { comparedWinners, fetchAwardPairs, fetchAwardYear, fetchCategoryPlace } from '../api/procurement-award-context-api'
import { canReadPairs, canReadYear, isRankable } from '../lib/contract-award-context'
import { procurementContractAwardKeys } from '../lib/contract-award-keys'
import type { ContractAward } from '../lib/contract-award-model'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import { retryContractAwards } from './use-procurement-contract-award'

/**
 * What a contract award's page reads beside the award, in the browser only.
 * Each part is its own read: one that fails says so in its place, and the
 * award stands. A read its award does not allow (`can…`) asks nothing, and
 * its part is not on the page. Kept only while the page shows them, as the
 * award itself is.
 */
export function useAwardContext(award: ContractAward) {
  const id = award.recordId
  const year = useQuery({
    queryKey: procurementContractAwardKeys.around(id, 'year'),
    queryFn: ({ signal }) => fetchAwardYear(award, signal),
    enabled: canReadYear(award),
    retry: retryContractAwards,
    ...DA_QUERY_CACHE,
  })
  const category = useQuery({
    queryKey: procurementContractAwardKeys.around(id, 'category'),
    queryFn: ({ signal }) => fetchCategoryPlace(award, signal),
    enabled: canReadYear(award) && award.cpvCode !== null && isRankable(award),
    retry: retryContractAwards,
    ...DA_QUERY_CACHE,
  })
  const pairs = useQuery({
    // The winners named now: an answer read for one named before is not this query's.
    queryKey: procurementContractAwardKeys.around(id, 'pairs', ...comparedWinners(award).map(({ code }) => code)),
    queryFn: ({ signal }) => fetchAwardPairs(award, signal),
    enabled: canReadPairs(award),
    retry: retryContractAwards,
    ...DA_QUERY_CACHE,
  })
  return { year, category, pairs }
}

export type AwardContext = ReturnType<typeof useAwardContext>
