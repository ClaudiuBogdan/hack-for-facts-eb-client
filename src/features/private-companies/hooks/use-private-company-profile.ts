import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { procurementSupplierSliceQueryOptions } from '@/features/procurement/hooks/use-procurement-data'
import { fetchCompanyPublicMoney, fetchPrivateCompanyProfile } from '../api/private-company-api'
import { readsAgainOnMount } from '../lib/prefetch-on-mount'

export function privateCompanyProfileQueryKey(cui: string) {
  return ['private-company', cui] as const
}

/**
 * Exported as options rather than inlined in the hook so the route loader can
 * prefetch the *same* cache entry the page reads. Key drift between loader and
 * hook would silently fetch the profile twice.
 *
 * Every completed read is its own answer object, even when it equals the last
 * one (`structuralSharing: false`): the page withdraws an answer by identity
 * when a dependent read finds the company gone, and a fresh read that finds
 * it again must not come back as the withdrawn object.
 *
 * The full profile, public money included: a public enterprise's page reads it so. The company page and the
 * supplier's read it without the money (`companyPageProfileQueryOptions`).
 */
export function privateCompanyProfileQueryOptions(cui: string) {
  return queryOptions({
    queryKey: privateCompanyProfileQueryKey(cui),
    queryFn: () => fetchPrivateCompanyProfile(cui),
    structuralSharing: false,
    // D6 (root, scope B): its public money carries the company's incoming direct purchases.
    ...DA_QUERY_CACHE,
  })
}

export function usePrivateCompanyProfile(cui: string) {
  return useQuery({
    ...privateCompanyProfileQueryOptions(cui),
    enabled: cui.length > 0,
  })
}

/**
 * The company page's profile: everything but the public money (null in it), which takes seconds to add up on a
 * company paid hundreds of thousands of times and which the page reads on its own (`companyPublicMoneyQueryOptions`),
 * so its server render and its header never wait for it (owner, 11 December 2026). Its own key: a full profile
 * cached by another page is never taken for this one, nor this one for a full profile. Kept as the profile's (D6,
 * identity per answer), as the page's answers always were.
 */
export function companyPageProfileQueryKey(cui: string) {
  return ['private-company', cui, 'without-money'] as const
}

export function companyPageProfileQueryOptions(cui: string) {
  return queryOptions({
    queryKey: companyPageProfileQueryKey(cui),
    queryFn: () => fetchPrivateCompanyProfile(cui, undefined, { publicMoney: false }),
    structuralSharing: false,
    ...DA_QUERY_CACHE,
  })
}

export function useCompanyPageProfile(cui: string) {
  return useQuery({
    ...companyPageProfileQueryOptions(cui),
    enabled: cui.length > 0,
  })
}

/**
 * The company's public money, read beside the company page's profile and shown when it arrives. D6 (root, scope
 * B): it carries the company's incoming direct purchases, so it is kept as every direct-purchase read is (watched
 * under `private-company`, gone with its page).
 */
export function companyPublicMoneyQueryOptions(cui: string) {
  return queryOptions({
    queryKey: ['private-company', cui, 'public-money'] as const,
    queryFn: ({ signal }) => fetchCompanyPublicMoney(cui, signal),
    ...DA_QUERY_CACHE,
  })
}

/**
 * The company page's read of its public money. On its first mount it takes the answer its loader prefetched
 * (`readsAgainOnMount`), and every later mount reads again. It is read from the page's mount, the company shown or
 * not yet: a withdrawn company's money stays unshown, and goes with the page.
 */
export function useCompanyPublicMoney(cui: string) {
  return useQuery({
    ...companyPublicMoneyQueryOptions(cui),
    refetchOnMount: readsAgainOnMount,
    enabled: cui.length > 0,
  })
}

/**
 * The company page's SEAP read (the procurement slice, the NGO page's key too). On the page's first mount it takes
 * the answer its loader prefetched (`readsAgainOnMount`); everything else is the slice's own options.
 */
export function useCompanySupplierSlice(cui: string) {
  return useQuery({
    ...procurementSupplierSliceQueryOptions(cui),
    refetchOnMount: readsAgainOnMount,
    enabled: cui.length > 0,
  })
}

/**
 * Reads the company's profile again: the company page's read (without the money) and the full one a public
 * enterprise's page reads. Exact keys: never the public money, never another company's. A supplier's page keeps its own
 * (`use-scoped-company-record.ts`).
 */
export function invalidateCompanyProfile(client: QueryClient, cui: string): Promise<unknown> {
  return Promise.all([
    client.invalidateQueries({ queryKey: companyPageProfileQueryKey(cui), exact: true }),
    client.invalidateQueries({ queryKey: privateCompanyProfileQueryKey(cui), exact: true }),
  ])
}

