import type { ElectionResultTarget } from '../api/elections-catalog-api'
import { ELECTIONS_PAGE_SIZE, type ElectionContestsSearch, type ElectionsCatalogSearch } from '@/schemas/elections-search'

/**
 * The elections pages' query keys, in a module of their own: the routes'
 * eager code (their `head`, their seed guard) reads by them without pulling
 * in the pages' reads.
 *
 * A list's key is everything its read sends — the exact filter values, the
 * page and the page size — in a fixed order, built from the parsed address
 * rather than from the search object, so two addresses that differ only in
 * key order or in an `undefined` left behind share one entry. The ballot
 * day's date is not part of a contests key: the day's own key is. Keys and
 * labels stay whole values inside the array: nothing is joined into a string
 * a comma or a colon could make ambiguous.
 */
const ALL = ['elections-catalog'] as const

export const electionsCatalogKeys = {
  all: ALL,
  events: (search: ElectionsCatalogSearch) => [...ALL, 'events', { page: search.pagina ?? 1, pageSize: ELECTIONS_PAGE_SIZE }] as const,
  event: (eventKey: string) => [...ALL, 'event', eventKey] as const,
  contests: (occurrenceKey: string, search: ElectionContestsSearch) =>
    [
      ...ALL,
      'contests',
      occurrenceKey,
      {
        office: search.functie ?? null,
        placeType: search.arie ?? null,
        county: search.judet ?? null,
        page: search.pagina ?? 1,
        pageSize: ELECTIONS_PAGE_SIZE,
      },
    ] as const,
  contest: (contestKey: string) => [...ALL, 'contest', contestKey] as const,
  /** The deciding results of one kind of election, for the strip of years. */
  editions: (targets: readonly { readonly contestKey: string | null; readonly occurrenceKey: string; readonly office: string }[]) =>
    [...ALL, 'editions', targets.map(({ contestKey, occurrenceKey, office }) => ({ contestKey, occurrenceKey, office }))] as const,
  /** A contest's own figures: everything the read sends, all of it from the contest's record. */
  result: (target: { readonly contestKey: string | null; readonly occurrenceKey: string; readonly office: string; readonly placeKey: string }) =>
    [...ALL, 'result', target.contestKey, { occurrenceKey: target.occurrenceKey, office: target.office, placeKey: target.placeKey }] as const,
}

/** The analysis page's reads: the local elections' mandates, and one county's council. */
export const electionsAnalyticsKeys = {
  all: ['elections-analytics'] as const,
  localMandates: (occurrenceKey: string) => ['elections-analytics', 'local-mandates', occurrenceKey] as const,
  countyCouncil: (occurrenceKey: string, county: string) => ['elections-analytics', 'county-council', occurrenceKey, county] as const,
  countyMayorRaces: (occurrenceKey: string, county: string) => ['elections-analytics', 'county-mayor-races', occurrenceKey, county] as const,
  partyResults: () => ['elections-analytics', 'party-results'] as const,
  partyHistory: () => ['elections-analytics', 'party-history'] as const,
  allEvents: () => ['elections-analytics', 'all-events'] as const,
  turnoutDays: () => ['elections-analytics', 'turnout-days'] as const,
  countyTurnout: () => ['elections-analytics', 'county-turnout'] as const,
  placeTurnout: (county: string) => ['elections-analytics', 'place-turnout', county] as const,
  mapCounties: (ballot: string) => ['elections-analytics', 'map-counties', ballot] as const,
  presidentMap: (ballot: string) => ['elections-analytics', 'president-map', ballot] as const,
  referendums: () => ['elections-analytics', 'referendums'] as const,
  referendumCounties: (key: string) => ['elections-analytics', 'referendum-counties', key] as const,
  chamberPlaces: (county: string) => ['elections-analytics', 'chamber-places', county] as const,
  mapGeometry: () => ['elections-analytics', 'map-geometry'] as const,
  president2025: () => ['elections-analytics', 'president-2025'] as const,
}

/** The place page's reads, by SIRUTA. */
export const electionsPlaceKeys = {
  identity: (siruta: string) => ['elections-place', 'identity', siruta] as const,
  turnouts: (siruta: string) => ['elections-place', 'turnouts', siruta] as const,
  ballots: (siruta: string) => ['elections-place', 'ballots', siruta] as const,
}

/** A key as one string: a server read seeds the page only when it was read for the key the page asks under. */
export function seedKeyOf(queryKey: readonly unknown[]): string {
  return JSON.stringify(queryKey)
}

/** Select the geographic reporting area while preserving the underlying ballot. */
export function electionResultTarget(contest: ElectionResultTarget, placeKey?: string): ElectionResultTarget {
  return placeKey && placeKey !== contest.jurisdiction.placeKey ? { ...contest, jurisdiction: { placeKey } } : contest
}
