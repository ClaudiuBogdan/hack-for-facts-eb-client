import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import {
  fetchProcurementHomeAwards,
  fetchProcurementHomeCategories,
  fetchProcurementHomeNational,
  fetchProcurementHomeRecentDirect,
  type HomeCategoriesRead,
} from '../api/procurement-home-api'
import { HOME_LARGEST_AWARDS, type HomeAwards } from '../lib/home-awards'
import type { NationalRead } from '../lib/home-model'

/**
 * The front door's reads, each its own query so a failure stays in its band.
 * The route loader reads the first three on the server and seeds them here,
 * so the server and the first client render agree; the newest records wait
 * for the national read's cutoff month and are read in the browser.
 */

/** How many records of the newest month „Cele mai noi" lists. */
export const HOME_RECENT_RECORDS = 8

export const procurementHomeKeys = {
  all: ['procurement', 'home'] as const,
  national: (year: number) => [...procurementHomeKeys.all, 'national', year] as const,
  categories: (year: number) => [...procurementHomeKeys.all, 'categories', year] as const,
  /** A year's largest contract awards. */
  awards: (year: number, limit: number) => [...procurementHomeKeys.all, 'awards', year, limit] as const,
  recent: (grain: 'direct' | 'contract', month: string, limit: number) => [...procurementHomeKeys.all, 'recent', grain, month, limit] as const,
}

export function procurementHomeNationalQueryOptions(year: number, initialData?: NationalRead) {
  return queryOptions({
    queryKey: procurementHomeKeys.national(year),
    // D6: direct purchases' figures.
    ...DA_QUERY_CACHE,
    queryFn: ({ signal }) => fetchProcurementHomeNational(year, signal),
    ...(initialData?.year === year ? { initialData } : {}),
  })
}

export function procurementHomeCategoriesQueryOptions(year: number, initialData?: HomeCategoriesRead) {
  return queryOptions({
    queryKey: procurementHomeKeys.categories(year),
    // D6: direct purchases' categories.
    ...DA_QUERY_CACHE,
    queryFn: ({ signal }) => fetchProcurementHomeCategories(year, signal),
    ...(initialData ? { initialData } : {}),
  })
}

export function procurementHomeAwardsQueryOptions(year: number, initialData?: HomeAwards) {
  return queryOptions({
    queryKey: procurementHomeKeys.awards(year, HOME_LARGEST_AWARDS),
    // Contract awards are no-store at the API (a winner's name or code can be withdrawn without the build moving): kept no longer than a direct purchase's.
    ...DA_QUERY_CACHE,
    queryFn: ({ signal }) => fetchProcurementHomeAwards({ from: `${year}-01`, to: `${year}-12` }, HOME_LARGEST_AWARDS, signal),
    ...(initialData ? { initialData } : {}),
  })
}

export function useProcurementHomeNational(year: number, initialData?: NationalRead) {
  return useQuery(procurementHomeNationalQueryOptions(year, initialData))
}

export function useProcurementHomeCategories(year: number, initialData?: HomeCategoriesRead) {
  return useQuery(procurementHomeCategoriesQueryOptions(year, initialData))
}

export function useProcurementHomeAwards(year: number, initialData?: HomeAwards) {
  return useQuery(procurementHomeAwardsQueryOptions(year, initialData))
}

/**
 * The direct purchases' largest records of their own newest complete month;
 * waits for the month the national read derives, and reads nothing without
 * one, or while the band shows the contracts.
 */
export function useProcurementHomeRecentDirect(month: string | null) {
  return useQuery({
    queryKey: procurementHomeKeys.recent('direct', month ?? '', HOME_RECENT_RECORDS),
    // No fetch function at all, not just a disabled one: a refetch can't read without a month.
    queryFn: month !== null ? ({ signal }) => fetchProcurementHomeRecentDirect(month, HOME_RECENT_RECORDS, signal) : skipToken,
    // D6: the direct purchases' recent records are never kept past their read.
    ...DA_QUERY_CACHE,
  })
}

/**
 * The contract awards' largest of their own newest complete month, as the
 * direct purchases' are; reads nothing without a month, or while the band
 * shows the direct purchases.
 */
export function useProcurementHomeRecentAwards(month: string | null) {
  return useQuery({
    queryKey: procurementHomeKeys.recent('contract', month ?? '', HOME_RECENT_RECORDS),
    queryFn: month !== null ? ({ signal }) => fetchProcurementHomeAwards({ from: month, to: month }, HOME_RECENT_RECORDS, signal) : skipToken,
    // Contract awards are no-store at the API: kept no longer than a direct purchase's.
    ...DA_QUERY_CACHE,
  })
}
