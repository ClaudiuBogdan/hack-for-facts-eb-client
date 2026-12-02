import { useQuery } from '@tanstack/react-query'
import { readAnalyticsCutoff, readConcentration, readRanking, type Concentration } from '../api/procurement-analytics-api'
import { disclosureVersion } from '../api/procurement-da-release-status'
import { fetchProcurementHomeTrends } from '../api/procurement-home-trends-api'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import { sellersOf, type SellersRead } from '../lib/home-trends'
import { supplierBucketName } from '../lib/withheld-party'
import { procurementHomeKeys } from './use-procurement-home'

/**
 * The front door's chart reads, each its own query so a failure stays in
 * its band, with a retry. All of them are read in the browser: none is a
 * server read, so the server render sends nothing new (PROC-004).
 *
 * Two requests a view: the trends (one aliased request) and who wins. The
 * direct purchases' concentration is a third, only while its view is open.
 */

export const procurementHomeTrendKeys = {
  trends: (year: number) => [...procurementHomeKeys.all, 'trends', year] as const,
  sellers: (year: number) => [...procurementHomeKeys.all, 'sellers', year] as const,
  concentration: (year: number) => [...procurementHomeKeys.all, 'concentration', year] as const,
}

/** Each year's procedure mix, the direct purchases' months and their value bands. */
export function useProcurementHomeTrends(year: number) {
  // D6: direct purchases' figures ride in this request.
  return useQuery({ queryKey: procurementHomeTrendKeys.trends(year), queryFn: ({ signal }) => fetchProcurementHomeTrends(year, signal), ...DA_QUERY_CACHE })
}

const awardsScope = (year: number) => ({ grain: 'contract', recordKind: 'contract_award', from: `${year}-01`, to: `${year}-12` })
const directScope = (year: number) => ({ grain: 'direct_acquisition', from: `${year}-01`, to: `${year}-12` })

/**
 * Who wins the year's contract awards, by awarded value: the analytics
 * page's supplier ranking, top 10 and the reserved groups. Asked of the
 * API's current build, as the page's largest awards are (no cutoff read of
 * its own); the read names a supplier only as the API serves it, and refuses
 * an answer served under another disclosure publication than the page's
 * (D6: the shared, kept read of the release state the page already makes).
 */
export function useProcurementHomeSellers(year: number) {
  return useQuery<SellersRead>({
    queryKey: procurementHomeTrendKeys.sellers(year),
    // It names firms: kept as a direct-purchase answer is, never past the page that read it.
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }) =>
      // A bucket is named from the API's own fields alone (DA-009), a reserved group by what it holds.
      sellersOf(await readRanking(awardsScope(year), 'supplier', 10, 'value', null, signal, await disclosureVersion()), (bucket) => supplierBucketName('contract', bucket)),
  })
}

/**
 * How much of the direct purchases' money the largest firms hold (the API's
 * top-1 and top-5 shares); read only while its view is open. Direct
 * purchases' supplier figures are pinned (D6): the cutoff and the disclosure
 * publication are the shared, kept reads, asked here and not on every view.
 */
export function useProcurementHomeDirectConcentration(year: number, enabled: boolean) {
  return useQuery<Concentration | null>({
    queryKey: procurementHomeTrendKeys.concentration(year),
    enabled,
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }) => {
      const cutoff = await readAnalyticsCutoff(year)
      return readConcentration(directScope(year), 'value', cutoff.builds.direct, signal, cutoff.disclosure)
    },
  })
}
