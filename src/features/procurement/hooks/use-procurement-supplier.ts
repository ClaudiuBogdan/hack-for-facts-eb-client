import { queryOptions, useQuery } from '@tanstack/react-query'
import { useHoldLaterPage } from '@/components/auth/use-paging-gate'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { shouldRetryQuery } from '@/lib/queryClient'
import { CaReadSpentError, CaRecordsOffError, CaSnapshotMismatchError, CaTotalsOffError, isRepublished } from '../api/procurement-contract-award-api'
import { fetchSupplierContractAwards, fetchSupplierContractAwardTotals, type SupplierAwardsRequest } from '../api/procurement-supplier-awards'
import { fetchSupplierProcedures } from '../api/procurement-supplier-procedures'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import { SUPPLIER_LARGEST_RECORDS, fetchProcurementSupplier, fetchProcurementSupplierDirect } from '../api/procurement-supplier-api'
import type { RecentRecord } from '../lib/home-model'
import { answersChoice, type PeriodChoice, type ProfilePeriod } from '../lib/profile-period'
import { procurementSupplierKeys } from '../lib/supplier-keys'
import type { SupplierProfile } from '../lib/supplier-model'

/**
 * A firm's page's reads: the profile and the period's largest direct purchases,
 * each its own query so a failure stays in its band. The route loader reads
 * both on the server and seeds them here. Picking another period keeps the
 * profile shown until the new one arrives, instead of blanking the page.
 */

export { procurementSupplierKeys }

export function procurementSupplierQueryOptions(cui: string, choice: PeriodChoice, initialData?: SupplierProfile) {
  return queryOptions({
    queryKey: procurementSupplierKeys.profile(cui, choice),
    queryFn: ({ signal }) => fetchProcurementSupplier(cui, choice, signal),
    // D6: the firm's direct purchases; never kept past their read.
    ...DA_QUERY_CACHE,
    ...(initialData && initialData.cui === cui && answersChoice(initialData.period, choice) ? { initialData } : {}),
  })
}

/** The records carry no firm or period: the caller seeds only the loader's own, for the page's firm and period. */
export function procurementSupplierDirectQueryOptions(cui: string, choice: PeriodChoice, initialData?: readonly RecentRecord[]) {
  return queryOptions({
    queryKey: procurementSupplierKeys.direct(cui, choice, SUPPLIER_LARGEST_RECORDS),
    queryFn: ({ signal }) => fetchProcurementSupplierDirect(cui, choice, SUPPLIER_LARGEST_RECORDS, signal),
    ...DA_QUERY_CACHE,
    ...(initialData ? { initialData } : {}),
  })
}

/** The previous period's read stays shown (`isPlaceholderData`) while another loads — for the same firm only. */
export function useProcurementSupplier(cui: string, choice: PeriodChoice, initialData?: SupplierProfile) {
  return useQuery({
    ...procurementSupplierQueryOptions(cui, choice, initialData),
    placeholderData: (previous) => (previous?.cui === cui ? previous : undefined),
  })
}

/** No placeholder: another period's largest purchases would be the wrong list, so the band waits for its own. */
export function useProcurementSupplierDirect(cui: string, choice: PeriodChoice, initialData?: readonly RecentRecord[], enabled = true) {
  return useQuery({ ...procurementSupplierDirectQueryOptions(cui, choice, initialData), enabled })
}

/** The switch off is the API's current state; a snapshot mismatch or republish was already read twice by the adapter. */
const awardRetry = (failureCount: number, error: unknown) =>
  !(error instanceof CaRecordsOffError || error instanceof CaTotalsOffError || error instanceof CaSnapshotMismatchError || error instanceof CaReadSpentError || isRepublished(error)) &&
  shouldRetryQuery(failureCount, error)

/**
 * The firm's contract awards for the profile shown (PROC-KB0Z step 1), read in
 * the browser only: the server render carries no winner code or name, and a
 * read is kept only while a page shows it (`DA_QUERY_CACHE`). Keyed by the
 * profile's own resolved window, so they never stand under another period's
 * figures. No placeholder: a winner is shown only from the answer that carried
 * it. Null asks nothing.
 */
export function useProcurementSupplierAwards(request: SupplierAwardsRequest | null) {
  // The second page is a signed-in reader's (owner, 1 December 2026): the first page alone on the server, while the
  // browser does not know the reader, and for a reader not signed in. In the key, so a sign-in reads the rest.
  const laterPages = !useHoldLaterPage(true)
  return useQuery({
    queryKey: request
      ? [...procurementSupplierKeys.awards(request.cui, request.from, request.to, request.years.map((entry) => `${entry.year}:${entry.to ?? '-'}`).join(',')), laterPages ? 'all-pages' : 'first-page']
      : [...procurementSupplierKeys.all, 'awards', 'none'],
    queryFn: ({ signal }) => fetchSupplierContractAwards(request!, signal, { laterPages }),
    retry: awardRetry,
    ...DA_QUERY_CACHE,
    // A read past the first page is the signed-in reader's: dropped when the reader changes; still a D6 read.
    ...(laterPages ? { meta: { ...DA_QUERY_CACHE.meta, ...AUTH_SCOPED_META } } : {}),
    enabled: request !== null,
  })
}

/** The firm's contract-award money for the window the awards answered; null asks nothing. */
export function useProcurementSupplierAwardTotals(request: { readonly cui: string; readonly from: string; readonly to: string } | null) {
  return useQuery({
    queryKey: request ? procurementSupplierKeys.awardTotals(request.cui, request.from, request.to) : [...procurementSupplierKeys.all, 'award-totals', 'none'],
    queryFn: ({ signal }) => fetchSupplierContractAwardTotals(request!, signal),
    retry: awardRetry,
    ...DA_QUERY_CACHE,
    enabled: request !== null,
  })
}

/**
 * The period's contract awards by procedure type, read in the browser only and beside the awards (never on the server:
 * the render carries nothing of a firm's contract awards). Keyed by the profile's own resolved period; null asks nothing
 * (another period's profile still shown, or a code the API withholds).
 */
export function useProcurementSupplierProcedures(request: { readonly cui: string; readonly period: ProfilePeriod } | null) {
  return useQuery({
    queryKey: request
      ? procurementSupplierKeys.procedures(request.cui, request.period.from, request.period.through ?? String(request.period.year))
      : [...procurementSupplierKeys.all, 'procedures', 'none'],
    queryFn: ({ signal }) => fetchSupplierProcedures(request!.cui, request!.period, signal),
    ...DA_QUERY_CACHE,
    enabled: request !== null,
  })
}
