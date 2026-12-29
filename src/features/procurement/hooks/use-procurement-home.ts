import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { DA_QUERY_CACHE } from '../lib/disclosure-cache'
import {
  fetchProcurementHomeAwards,
  fetchProcurementHomeCategories,
  fetchProcurementHomeMarks,
  fetchProcurementHomeNational,
  type HomeCategoriesRead,
} from '../api/procurement-home-api'
import { HOME_LARGEST_AWARDS, type HomeAwards } from '../lib/home-awards'
import type { NationalRead } from '../lib/home-model'

/**
 * The front door's reads, each its own query so a failure stays in its band.
 * The route loader reads the first three on the server and seeds them here,
 * so the server and the first client render agree. The year's drawing and the
 * newest month's largest contracts are read in the browser, each only while
 * the page shows it.
 */

export const procurementHomeKeys = {
  all: ['procurement', 'home'] as const,
  national: (year: number) => [...procurementHomeKeys.all, 'national', year] as const,
  categories: (year: number) => [...procurementHomeKeys.all, 'categories', year] as const,
  /** A year's largest contract awards. */
  awards: (year: number, limit: number) => [...procurementHomeKeys.all, 'awards', year, limit] as const,
  /** The year's largest contract awards as a drawing. */
  marks: (year: number) => [...procurementHomeKeys.all, 'marks', year] as const,
  /** A month's largest contract awards. */
  month: (month: string, limit: number) => [...procurementHomeKeys.all, 'month', month, limit] as const,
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

/** The year's largest contract awards as a drawing; asked only while the page shows the year. */
export function useProcurementHomeMarks(year: number, shown: boolean) {
  return useQuery({
    queryKey: procurementHomeKeys.marks(year),
    queryFn: ({ signal }) => fetchProcurementHomeMarks(year, signal),
    enabled: shown,
    ...DA_QUERY_CACHE,
  })
}

/** The largest contract awards of one month; reads nothing without a month, or while the page shows the year. */
export function useProcurementHomeMonthAwards(month: string | null) {
  return useQuery({
    queryKey: procurementHomeKeys.month(month ?? '', HOME_LARGEST_AWARDS),
    // No fetch function at all, not just a disabled one: a refetch can't read without a month.
    queryFn: month !== null ? ({ signal }) => fetchProcurementHomeAwards({ from: month, to: month }, HOME_LARGEST_AWARDS, signal) : skipToken,
    // Contract awards are no-store at the API: kept no longer than a direct purchase's.
    ...DA_QUERY_CACHE,
  })
}
