import type { ReferendumValidity } from '../lib/referendums'
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'
import { electionsAnalyticsKeys } from '../../lib/elections-catalog-keys'
import { quietImport } from '@/lib/chunk-recovery'
import type { ElectionEventPage } from '@/schemas/elections-catalog'
import type { MayoraltyYear } from '../lib/mayoralties'
import { mayoraltyEditionQueryOptions, fetchLocalityTable, type UatSelection, fetchCountyCouncil, fetchCountyMayorRaces, fetchCountyTurnout, fetchLocalMandates, fetchMapCounties, fetchMayoralties, fetchPartyHistory, fetchPresidentMap, fetchReferendumCounties, fetchReferendums, fetchPartyResults, fetchPlaceTurnout, fetchPresident2025, fetchTurnoutDays } from '../api/elections-analytics-api'
import { isAvailableMayoraltyPair, type ElectionsCurseYear, type ElectionsReferendumKey, type MayoraltyPair } from '@/schemas/elections-search'
import { CURSE_YEAR_OCCURRENCE, isRankedYear } from '../lib/races'
import type { PartyBallot, PresidentBallot } from '../lib/party-map'
import { fetchElectionEventsPage } from '../../api/elections-catalog-api'
import { LOCAL_2024, type LocalMandates } from '../lib/mandates'
import type { PartyResults } from '../lib/parties'
import { ANNULLED_DAYS, TURNOUT_DAY_SPECS, type TurnoutDayKey } from '../lib/turnout-days'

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

/** The Partide view's six national results, read in the browser (the view's addresses are not indexed); the front door seeds them from its server read. */
export function partyResultsQueryOptions() {
  return queryOptions({ queryKey: electionsAnalyticsKeys.partyResults(), queryFn: ({ signal }) => fetchPartyResults(signal), staleTime: STALE_TIME })
}

export function usePartyResults(enabled = true, initialData?: PartyResults) {
  return useQuery({ ...partyResultsQueryOptions(), ...(initialData ? { initialData } : {}), enabled })
}

/**
 * Every election event in one read (the API serves 50; a page holds up to 100): the sources line dates each election a
 * view draws, and Prezență marks an annulled round, whatever page of the catalogue the event falls on.
 */
export function allElectionEventsQueryOptions() {
  return queryOptions({ queryKey: electionsAnalyticsKeys.allEvents(), queryFn: ({ signal }) => fetchElectionEventsPage(1, 100, signal), staleTime: STALE_TIME })
}

/** Every election event, seeded from the server's read when it succeeded (the front door). */
export function useAllElectionEvents(initialData?: ElectionEventPage) {
  return useQuery({ ...allElectionEventsQueryOptions(), ...(initialData ? { initialData } : {}) })
}

export type ValidityRead = { readonly of: (occurrence: string) => ReferendumValidity | null; readonly status: 'pending' | 'error' | 'success'; readonly refetch: () => unknown }

/** The validity of each ballot day, from the events' list the page already reads; its state, so loading is not missing. */
export function useReferendumValidity(): ValidityRead {
  const events = useAllElectionEvents()
  return {
    status: events.status,
    refetch: () => void events.refetch(),
    of: (occurrence) => {
      for (const event of events.data?.items ?? []) {
        const found = event.occurrences.find((item) => item.occurrenceKey === occurrence)
        if (found) return found.referendumValidity ?? null
      }
      return null
    },
  }
}

/** The days whose round is annulled: the known ones, and any round the events name annulled later. */
export function useAnnulledDays(): ReadonlySet<TurnoutDayKey> {
  const events = useAllElectionEvents()
  const annulled = new Set((events.data?.items ?? []).flatMap((event) => event.occurrences.filter((occurrence) => occurrence.status === 'annulled').map((occurrence) => occurrence.occurrenceKey)))
  return new Set(TURNOUT_DAY_SPECS.filter((spec) => ANNULLED_DAYS.includes(spec.key) || annulled.has(spec.occurrence)).map((spec) => spec.key))
}

/** The president's 2025 rounds and runoff by county (the front door): ballot names, so read in the browser alone. */
export function usePresident2025(enabled = true) {
  return useQuery({ queryKey: electionsAnalyticsKeys.president2025(), queryFn: ({ signal }) => fetchPresident2025(signal), enabled, staleTime: STALE_TIME })
}

/** The Partide view's older elections (1992–2019), read in the browser when a section draws them. */
export function usePartyHistory(enabled = true) {
  return useQuery({ queryKey: electionsAnalyticsKeys.partyHistory(), queryFn: ({ signal }) => fetchPartyHistory(signal), enabled, staleTime: STALE_TIME })
}

/** One county's mayor races; idle without a county. */
export function useCountyMayorRaces(county: string | undefined, year: ElectionsCurseYear = 2024) {
  const occurrence = CURSE_YEAR_OCCURRENCE[year]
  return useQuery({
    queryKey: electionsAnalyticsKeys.countyMayorRaces(occurrence, county ?? ''),
    queryFn: ({ signal }) => fetchCountyMayorRaces(county ?? '', occurrence, signal),
    // A year the source does not rank reads nothing: its sections say so (owner, 1 December 2026).
    enabled: county !== undefined && isRankedYear(year),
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

async function loadUatGeometry() {
  const { UAT_MAP_GEOMETRY } = await quietImport(() => import('@/components/maps/uat/uat-map-geometry'))
  return UAT_MAP_GEOMETRY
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
      const geometry = await loadUatGeometry()
      return new Map(geometry.siruta.map((code, index) => [code, geometry.kind[index] ?? '']))
    },
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

/** One election's votes by county, folded into party lines (the Hartă view); idle without an election. */
export function useMapCounties(ballot: PartyBallot | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.mapCounties(ballot ?? ''),
    queryFn: ({ signal }) => fetchMapCounties(ballot ?? 'c2024', signal),
    enabled: ballot !== undefined,
    staleTime: STALE_TIME,
  })
}

/** Every national referendum question's wording and national result (the Referendumuri view). */
export function useReferendums(enabled = true) {
  return useQuery({ queryKey: electionsAnalyticsKeys.referendums(), queryFn: ({ signal }) => fetchReferendums(signal), enabled, staleTime: STALE_TIME })
}

/** One referendum question's counties; idle without a question. */
export function useReferendumCounties(key: ElectionsReferendumKey | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.referendumCounties(key ?? ''),
    queryFn: ({ signal }) => fetchReferendumCounties(key ?? 'r2019a', signal),
    enabled: key !== undefined,
    staleTime: STALE_TIME,
  })
}

/** A presidential round by county, by candidate (the Hartă view; the browser's read); idle without a round. */
export function usePresidentMap(ballot: PresidentBallot | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.presidentMap(ballot ?? ''),
    queryFn: ({ signal }) => fetchPresidentMap(ballot ?? 'p2025b', signal),
    enabled: ballot !== undefined,
    staleTime: STALE_TIME,
  })
}

export function useLocalityTable(selection: UatSelection | undefined) {
  return useQuery({
    queryKey: [...electionsAnalyticsKeys.all, 'locality-table', selection ?? null],
    queryFn: ({ signal }) => fetchLocalityTable(selection!, signal),
    enabled: selection !== undefined,
    staleTime: STALE_TIME,
  })
}

/**
 * The INS hub's locality shapes (about 170 KB compressed, the same chunk the place kinds load), read in the browser
 * when a map asks for them; a failed load is the map's to show, never a reload.
 */
export function useMapGeometry(enabled = true) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.mapGeometry(),
    queryFn: loadUatGeometry,
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

/** The county council or Bucharest General Council at its own jurisdiction. */
export function useCountyCouncil(county: string | undefined) {
  return useQuery({
    queryKey: electionsAnalyticsKeys.countyCouncil(LOCAL_2024, county ?? ''),
    queryFn: ({ signal }) => fetchCountyCouncil(county ?? '', signal),
    enabled: county !== undefined,
    staleTime: STALE_TIME,
  })
}

/** Browser read shared by Primării and Fluxuri. Unsupported 2020 pairs have no queries. */
export function useMayoralties(pair: MayoraltyPair, county: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...electionsAnalyticsKeys.all, 'mayoralties', pair, county ?? null],
    queryFn: ({ signal, client }) => fetchMayoralties(pair, county, signal, client),
    enabled: enabled && isAvailableMayoraltyPair(pair),
    // The app's default retry: a shared edition read can lose its own retry when another reader's observers leave
    // (review round 2), so the pair keeps one. A lasting failure is read up to four times.
    staleTime: STALE_TIME,
  })
}

export function useMayoraltyEditions(years: readonly MayoraltyYear[], county?: string) {
  return useQueries({ queries: years.map(year => mayoraltyEditionQueryOptions(year, county)) })
}
