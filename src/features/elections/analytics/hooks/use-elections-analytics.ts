import { queryOptions, useQuery } from '@tanstack/react-query'
import { electionsAnalyticsKeys } from '../../lib/elections-catalog-keys'
import type { UatMapGeometry } from '@/features/statistics/lib/uat-map-snapshot'
import { quietImport } from '@/lib/chunk-recovery'
import { fetchCountyCouncil, fetchCountyMayorRaces, fetchCountyTurnout, fetchLocalMandates, fetchPartyResults, fetchPlaceTurnout, fetchTurnoutDays } from '../api/elections-analytics-api'
import { LOCAL_2024, type LocalMandates } from '../lib/mandates'

/** The figures move only with a new publication; ten minutes keeps a return visit from reading again. */
const STALE_TIME = 10 * 60 * 1000

export function localMandatesQueryOptions() {
  return queryOptions({
    queryKey: electionsAnalyticsKeys.localMandates(LOCAL_2024),
    queryFn: ({ signal }) => fetchLocalMandates(signal),
    staleTime: STALE_TIME,
  })
}

/** The local mandates, seeded from the server's read when it succeeded; idle when `enabled` is false (another view). */
export function useLocalMandates(initialData?: LocalMandates, enabled = true) {
  return useQuery({ ...localMandatesQueryOptions(), ...(initialData ? { initialData } : {}), enabled })
}

/** The Partide view's six national results, read in the browser (the view's addresses are not indexed). */
export function usePartyResults(enabled = true) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.partyResults(),
    queryFn: ({ signal }) => fetchPartyResults(signal),
    enabled,
    staleTime: STALE_TIME,
  })
}

/** One county's mayor races; idle without a county. */
export function useCountyMayorRaces(county: string | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.countyMayorRaces(LOCAL_2024, county ?? ''),
    queryFn: ({ signal }) => fetchCountyMayorRaces(county ?? '', signal),
    enabled: county !== undefined,
    staleTime: STALE_TIME,
  })
}

/** The Prezență view's days, national and abroad, read in the browser. */
export function useTurnoutDays(enabled = true) {
  return useQuery({ queryKey: electionsAnalyticsKeys.turnoutDays(), queryFn: ({ signal }) => fetchTurnoutDays(signal), enabled, staleTime: STALE_TIME })
}

/** The counties' turnout on the five days that serve it. */
export function useCountyTurnout(enabled = true) {
  return useQuery({ queryKey: electionsAnalyticsKeys.countyTurnout(), queryFn: ({ signal }) => fetchCountyTurnout(signal), enabled, staleTime: STALE_TIME })
}

/** One county's localities at the Chamber, 2020 and 2024; idle without a county. */
export function usePlaceTurnout(county: string | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.placeTurnout(county ?? ''),
    queryFn: ({ signal }) => fetchPlaceTurnout(county ?? '', signal),
    enabled: county !== undefined,
    staleTime: STALE_TIME,
  })
}

/**
 * Each place's type by SIRUTA (`resedinta`, `municipiu`, `oras`, `comuna`), from the INS hub's map data: today's
 * nomenclature, not the electoral source. Loaded in the browser only when a section asks for it (the file is about
 * 470 KB, the INS map's own chunk); a failed load is the section's to show (`quietImport`), never a reload.
 */
export function usePlaceKinds(enabled: boolean) {
  return useQuery({
    queryKey: ['elections-analytics', 'place-kinds'],
    queryFn: async (): Promise<ReadonlyMap<string, string>> => {
      const geometry = (await quietImport(() => import('@/features/statistics/data/uat-map-geometry.json'))).default as unknown as UatMapGeometry
      return new Map(geometry.siruta.map((code, index) => [code, geometry.kind[index] ?? '']))
    },
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

/** One county's council; idle without a county, and for București, whose General Council is not in the figures. */
export function useCountyCouncil(county: string | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.countyCouncil(LOCAL_2024, county ?? ''),
    queryFn: ({ signal }) => fetchCountyCouncil(county ?? '', signal),
    enabled: county !== undefined && county !== 'B',
    staleTime: STALE_TIME,
  })
}
