import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { DaReleaseOffError, fetchPurchaseForPage } from '../api/procurement-da-release-api'
import { shouldRetryQuery } from '@/lib/queryClient'
import { fetchDirectPurchaseContext } from '../api/procurement-direct-purchase-api'
import { fetchSupplierOwnPage } from '../api/procurement-supplier-own-page'
import { contextInputOf, type DirectPurchase, type DpContext } from '../lib/direct-purchase-model'
import { procurementDirectPurchaseKeys } from '../lib/direct-purchase-keys'
import { supplierOwnPageCodeOf, type SupplierOwnPage } from '../lib/supplier-own-page'

/**
 * A direct purchase page's reads: the purchase, its context once the
 * purchase names the two parties, and the supplier's own page once it names
 * the supplier — each its own query, so a failed one leaves the purchase
 * standing. The route loader reads them on the server and seeds them here.
 */


export { procurementDirectPurchaseKeys }

export function procurementDirectPurchaseQueryOptions(id: string, initialData?: DirectPurchase | null) {
  return queryOptions({
    queryKey: procurementDirectPurchaseKeys.purchase(id),
    // A release id reads direct acquisitions release 1; any other id the legacy surface.
    queryFn: ({ signal }) => fetchPurchaseForPage(id, signal),
    // The release off is the API's current state, not a failure: asking again changes nothing.
    retry: (failureCount, error) => !(error instanceof DaReleaseOffError) && shouldRetryQuery(failureCount, error),
    // D6: the purchase's API type carries no publication yet, so it is kept only while the page shows it.
    ...DA_QUERY_CACHE,
    ...(initialData !== undefined && (initialData === null || initialData.id === id) ? { initialData } : {}),
  })
}

export function procurementDirectPurchaseContextQueryOptions(purchase: DirectPurchase, initialData?: DpContext) {
  const input = contextInputOf(purchase)
  return queryOptions({
    queryKey: procurementDirectPurchaseKeys.context(purchase.id),
    queryFn: ({ signal }) => (input ? fetchDirectPurchaseContext(input, purchase, signal) : Promise.resolve(null)),
    // D6: every read here sends the purchase's supplier code (the analysis reads, and a release purchase's neighbours): kept only while shown.
    ...DA_QUERY_CACHE,
    enabled: input !== null,
    ...(initialData ? { initialData } : {}),
  })
}

export function procurementSupplierOwnPageQueryOptions(purchase: DirectPurchase, initialData?: SupplierOwnPage) {
  const code = supplierOwnPageCodeOf(purchase.supplier)
  return queryOptions({
    queryKey: procurementDirectPurchaseKeys.supplierOwnPage(purchase.id),
    queryFn: ({ signal }) => (code ? fetchSupplierOwnPage(code, signal) : Promise.resolve('none' as const)),
    // D6: this read sends the purchase's supplier code: kept only while shown.
    ...DA_QUERY_CACHE,
    enabled: code !== null,
    ...(initialData ? { initialData } : {}),
  })
}

export function useProcurementDirectPurchase(id: string, initialData?: DirectPurchase | null) {
  return useQuery(procurementDirectPurchaseQueryOptions(id, initialData))
}

/** Called once the purchase is read: the context needs its parties and dates, and waits (disabled) without them. */
export function useProcurementDirectPurchaseContext(purchase: DirectPurchase, initialData?: DpContext) {
  return useQuery(procurementDirectPurchaseContextQueryOptions(purchase, initialData))
}

/** The page the site has about the purchase's supplier; undefined while it is read, when the read failed, and for a supplier never linked (a cached answer included). */
export function useProcurementSupplierOwnPage(purchase: DirectPurchase, initialData?: SupplierOwnPage): SupplierOwnPage | undefined {
  const { data } = useQuery(procurementSupplierOwnPageQueryOptions(purchase, initialData))
  return supplierOwnPageCodeOf(purchase.supplier) === null ? undefined : data
}
