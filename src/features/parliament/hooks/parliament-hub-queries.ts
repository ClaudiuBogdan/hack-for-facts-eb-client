import type {
  ParliamentAgendaList,
  ParliamentBillActivity,
  ParliamentBillList,
  ParliamentBillsSearch,
  ParliamentDataFreshness,
  ParliamentHubData,
  ParliamentSearch,
  ParliamentVoteActivity,
  ParliamentVotesList,
  ParliamentVotesSearch,
} from '@/schemas/parliament'
import {
  fetchParliamentAgendas,
  fetchParliamentBillActivity,
  fetchParliamentBills,
  fetchParliamentFreshness,
  fetchParliamentHub,
  fetchParliamentVoteActivity,
  fetchParliamentVotes,
} from '../api/parliament-api'
import { AGENDA_POINTS_FIRST, fetchAgendaPoints, type AgendaPoints } from '../api/parliament-agenda-points-api'
import { fetchParliamentBillStatusCounts, type ParliamentBillStatusCounts } from '../api/parliament-bills-list-api'
import {
  buildVotesFilter,
  type ParliamentVotesFilterInput,
} from '../api/graphql/parliament-filters'
import type { ParliamentAgendaFilterInput } from '../api/parliament-agenda-api.live'
import { fetchParliamentPromulgatedLaws, type ParliamentPromulgatedLaws } from '../api/parliament-promulgated-laws-api'
import { parliamentWindowEnd } from '../lib/parliament-main-window'

/**
 * The reads behind the parliament hub's first screen, each defined ONCE: its
 * key and its fetch. The hooks read them in the browser, and the route loader
 * reads the same definitions on the server, so what the server puts in the
 * query cache is found under exactly the key the page asks for.
 */

export const PARLIAMENT_QUERY_KEY = ['parliament'] as const

export function votesBrowseKey(search: ParliamentVotesSearch) {
  return [...PARLIAMENT_QUERY_KEY, 'votes-browse', search] as const
}

/** A query's key and fetch, plus the options its hook and its prefetch share. */
export interface ParliamentQuery<T> {
  readonly queryKey: readonly unknown[]
  readonly queryFn: () => Promise<T>
  readonly staleTime?: number
  readonly retry?: boolean
}

/** The hub's two "latest votes" columns. */
export const HUB_CHAMBER_VOTES_PAGE_SIZE = 4
/** The hub's "Proiecte de lege" card. */
export const HUB_BILLS_PAGE_SIZE = 4
export const HUB_BILLS_SEARCH: ParliamentBillsSearch = {
  page: 1,
  pageSize: HUB_BILLS_PAGE_SIZE,
}
/** The main page's votes band: about a day of the plenary, all chambers together (owner, 10 Dec 2026). */
export const HUB_VOTES_BAND_SIZE = 8
export const HUB_VOTES_BAND_SEARCH: ParliamentVotesSearch = {
  page: 1,
  pageSize: HUB_VOTES_BAND_SIZE,
}

/**
 * The main page's votes figure: one row of all chambers since the window's first day, for its `total`. The count
 * is printed only when the server says it is exact (`totalEstimated === false`).
 */
export function hubVotesCountSearch(windowStart: string): ParliamentVotesSearch {
  return { from: windowStart, pageSize: 1 }
}

/** What a day square of the votes calendar opens by default: the mixed all-chambers list. */
export const HUB_VOTE_DAY_SEARCH: ParliamentSearch = {
  chamber: 'all',
}
/** Both hub heatmaps cover the last 12 months. */
export const HUB_ACTIVITY_MONTHS = 12

export function hubChamberVotesSearch(
  chamber: 'camera' | 'senat',
): ParliamentVotesSearch {
  return { chamber, page: 1, pageSize: HUB_CHAMBER_VOTES_PAGE_SIZE }
}

/**
 * The vote heatmap's filter: the list's own, minus its day bound. `from`/`to`
 * are dropped for two reasons: the server REJECTS a voteDate inside this field
 * (the year argument is the bound), and a chart collapsed to the one day the
 * reader already picked could not show them the year they are picking within.
 */
export function voteActivityFilterFor(
  daySearch: ParliamentSearch,
): ParliamentVotesFilterInput | undefined {
  const { from: _from, to: _to, ...rest } = daySearch
  const filter = buildVotesFilter(rest)
  delete filter.voteDate
  return Object.keys(filter).length > 0 ? filter : undefined
}

export function parliamentHubQuery(): ParliamentQuery<ParliamentHubData> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'hub'],
    queryFn: fetchParliamentHub,
  }
}

export function parliamentFreshnessQuery(): ParliamentQuery<ParliamentDataFreshness> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'freshness'],
    queryFn: fetchParliamentFreshness,
  }
}

export function parliamentAgendasQuery(
  page: number,
  filter?: ParliamentAgendaFilterInput,
): ParliamentQuery<ParliamentAgendaList> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'agendas', page, filter],
    queryFn: () => fetchParliamentAgendas(page, filter),
    staleTime: 5 * 60 * 1000,
  }
}

export function parliamentVotesQuery(
  search: ParliamentVotesSearch,
): ParliamentQuery<ParliamentVotesList> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'votes', search],
    queryFn: () => fetchParliamentVotes(search),
  }
}

export function parliamentBillsQuery(
  search: ParliamentBillsSearch,
): ParliamentQuery<ParliamentBillList> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'bills', search],
    queryFn: () => fetchParliamentBills(search),
  }
}

/**
 * Vote volume per day for one calendar year. `retry: false` because the
 * failure this query meets is a schema error when the field is not served, and
 * retrying a "Cannot query field" only delays the message the panel shows.
 */
export function parliamentVoteActivityQuery(
  year: number,
  filter?: ParliamentVotesFilterInput,
): ParliamentQuery<ParliamentVoteActivity | null> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'vote-activity', year, filter ?? null],
    queryFn: () => fetchParliamentVoteActivity(year, filter),
    retry: false,
  }
}

/** Legislative volume per day for one calendar year; `retry: false` as above. */
export function parliamentBillActivityQuery(
  year: number,
): ParliamentQuery<ParliamentBillActivity | null> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'bill-activity', year],
    queryFn: () => fetchParliamentBillActivity(year),
    retry: false,
  }
}

/**
 * The main page's bills figure: the exact count of bills in each stage whose last step falls in the window
 * (`parliamentBillStatusCounts(filter: { lastEventDate: { gte } })`). The key and the fetch are the bills list's own
 * (`parliamentBillStatusCountsQuery({ from })` in `use-bills-list.ts`, which imports this module, so it cannot be
 * imported here): the seed test holds the two keys equal.
 */
export function hubBillStatusCountsQuery(
  windowStart: string,
): ParliamentQuery<ParliamentBillStatusCounts | null> {
  const filter = { from: windowStart }
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'bill-status-counts', filter],
    queryFn: () => fetchParliamentBillStatusCounts(filter),
  }
}

/**
 * The main page's laws figure (owner, 26 Dec 2026): the laws promulgated in the window. `retry: false`: the band does
 * without it when it fails.
 */
export function hubPromulgatedLawsQuery(
  windowStart: string,
): ParliamentQuery<ParliamentPromulgatedLaws | null> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'promulgated-laws', windowStart],
    queryFn: () => fetchParliamentPromulgatedLaws({ from: windowStart, to: parliamentWindowEnd(windowStart) }),
    retry: false,
  }
}

/**
 * The newest agenda's first debate points, under the key of `useAgendaPoints` (`use-agenda-list.ts`, which imports
 * this module): the seed test holds the two keys equal.
 */
export function parliamentAgendaPointsQuery(
  agendaKey: string,
): ParliamentQuery<AgendaPoints | null> {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'agenda-points', agendaKey, AGENDA_POINTS_FIRST],
    queryFn: () => fetchAgendaPoints(agendaKey),
    staleTime: 5 * 60 * 1000,
  }
}

/**
 * Every read the main page's first screen makes (owner, 10 Dec 2026, variant b): the head (hub aggregate for the
 * seats and the members band, freshness, the two chambers' latest votes), the three figures of the window that starts
 * on `windowStart`, the order of the day, the votes band and the bills band. The newest agenda's points depend on the
 * agendas' answer: `parliamentHubFollowUpQuery`.
 */
export function parliamentHubScreenQueries(windowStart: string): ReadonlyArray<ParliamentQuery<unknown>> {
  return [
    parliamentHubQuery(),
    parliamentFreshnessQuery(),
    parliamentVotesQuery(hubChamberVotesSearch('camera')),
    parliamentVotesQuery(hubChamberVotesSearch('senat')),
    parliamentVotesQuery(hubVotesCountSearch(windowStart)),
    hubBillStatusCountsQuery(windowStart),
    hubPromulgatedLawsQuery(windowStart),
    parliamentAgendasQuery(1),
    parliamentVotesQuery(HUB_VOTES_BAND_SEARCH),
    parliamentBillsQuery(HUB_BILLS_SEARCH),
  ]
}

/**
 * The read that waits on another: the points of the agenda the order-of-the-day band opens (the first of the
 * agendas' first page, as on the agenda list). None while no agenda is served.
 */
export function parliamentHubFollowUpQuery(
  agendas: ParliamentAgendaList | undefined,
): ParliamentQuery<AgendaPoints | null> | undefined {
  const newest = agendas?.agendas[0]
  return newest ? parliamentAgendaPointsQuery(newest.agendaKey) : undefined
}
