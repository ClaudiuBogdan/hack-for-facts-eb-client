import { queryOptions, useQuery } from '@tanstack/react-query'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import { fetchCompanyProcurement } from '../api/procurement-company-read'

const PROCUREMENT_QUERY_KEY = ['procurement'] as const

/**
 * Options rather than an inlined query so the company profile's loader can
 * start the *same* cache entry the page reads, alongside the profile.
 */
export function procurementSupplierSliceQueryOptions(cui: string) {
  return queryOptions({
    // The company profile's band (PROC-001): direct purchases and contract awards, each read on its own.
    queryKey: [...PROCUREMENT_QUERY_KEY, 'company-procurement', cui] as const,
    queryFn: ({ signal }) => fetchCompanyProcurement(cui, signal),
    // D6: direct-purchase reads and a winner's contract awards are kept only while shown.
    ...DA_QUERY_CACHE,
  })
}

export function useProcurementSupplierSlice(cui: string) {
  return useQuery({
    ...procurementSupplierSliceQueryOptions(cui),
    enabled: Boolean(cui),
  })
}
