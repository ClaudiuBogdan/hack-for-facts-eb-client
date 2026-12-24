import { GraphQLRequestError, isAbortError, isGraphQLTimeout } from '@/lib/graphql/graphql-client'
import { createLogger } from '@/lib/logger'
import { isTimeoutReason, untilAborted, withDeadline } from '@/lib/ssr/deadline-signal'
import { createServerMemo } from '@/lib/ssr/server-memo'
import type {
  ElectionContest,
  ElectionContestPage,
  ElectionContestsSearch,
  ElectionEvent,
  ElectionResult,
} from '@/schemas/elections-catalog'
import { readMayoraltyEdition } from '../analytics/api/elections-analytics-api'
import type { MayoraltyYear } from '../analytics/lib/mayoralties'
import { ballotDaysOf } from '../lib/election-days'
import { electionResultTarget } from '../lib/elections-catalog-keys'
import { mayorCountsOf, mayorYearOf, questionSource, seedKeyOfSource, type ElectionSeed, type ResultSource } from '../results/lib/election-views'
import { contestsAskedFor, firstScreenOf } from '../results/lib/first-screen'
import { fetchElectionContest, fetchElectionContests, fetchElectionEvent, fetchElectionResult } from './elections-catalog-api'

/**
 * The elections pages' server reads, for the route loaders only.
 *
 * TanStack Start sends no HTML until every loader resolves, so a page's reads
 * share one short deadline: a page with two rounds (an event, then its day's
 * contests; a contest, then its figures) spends it on both. A read that fails
 * or runs past it is left out: the page's own query reads it again in the
 * browser and shows its retry, and the render goes out uncached like every
 * elections render. A superseded request's abort travels on to the router.
 * Nothing is kept between requests but the mayoralties' counted lines.
 */

/** Reads answer in 30–250 ms; a slow API costs the first byte at most this. */
export const SSR_DEADLINE_MS = 1_000

const logger = createLogger('elections-catalog-ssr')

const isNotFound = (error: unknown) =>
  error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === 'NOT_FOUND')

/** The read's result, or `undefined` when it failed: a failure is never an absent record or an empty list. */
export async function settle<T>(what: string, read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read()
  } catch (error) {
    if (isAbortError(error)) throw error
    // A read past its deadline was logged by the GraphQL client already; a missing day's list is no fault.
    if (!isGraphQLTimeout(error) && !isTimeoutReason(error) && !isNotFound(error)) logger.error('Elections server read failed', { what, error })
    return undefined
  }
}

/** The request's signal, aborted at the elections pages' deadline too. */
export const deadline = (signal: AbortSignal) => withDeadline(signal, SSR_DEADLINE_MS) ?? signal

/**
 * An edition's mayoralties, counted. The table behind them is the large read of these pages, and one given up with its
 * page keeps the API busy all the same: a few of them held up the next pages' events past the deadline (24 December
 * 2026). So one read per edition serves every page that asks, under a limit of its own, and its few lines, long final,
 * are kept ten minutes, and served once more while they are read again. A page waits for it no longer than its own deadline.
 */
const MAYOR_COUNTS_KEEP_MS = 10 * 60 * 1000
const MAYOR_COUNTS_DEADLINE_MS = 10_000
const newMayorCounts = () => createServerMemo<ReturnType<typeof mayorCountsOf>>(MAYOR_COUNTS_KEEP_MS)
let mayorCounts = newMayorCounts()
const readMayorCounts = (year: MayoraltyYear, budget: AbortSignal) =>
  untilAborted(
    mayorCounts(year, async () => {
      const own = withDeadline(undefined, MAYOR_COUNTS_DEADLINE_MS) ?? budget
      return mayorCountsOf(await readMayoraltyEdition(year, own))
    }),
    budget,
  )

/** Tests only: forget the mayoralties counted. */
export function forgetMayorCountsForTests(): void {
  mayorCounts = newMayorCounts()
}

export interface ElectionEventServerRead {
  /** `null`: the API has no such event. Absent: the read failed. */
  readonly event?: ElectionEvent | null
  /** The results the page opens on, each under the key it was read for; one that failed is left out. */
  readonly seed?: ElectionSeed
  /** The first contests of a day, where the page opens on them: read for this day's key. Absent: not asked for, or the read failed. */
  readonly contests?: { readonly occurrenceKey: string; readonly search: ElectionContestsSearch; readonly page: ElectionContestPage }
}

/**
 * The event, then what its first screen needs, inside one deadline. The event names the page, so nothing is asked beside it:
 * the mayoralties' table is a large read, and beside the event it held it from about 40 ms to 270–600 ms (24 December
 * 2026), past the deadline when several pages were asked for at once. Only its few counted lines are kept: the locality
 * table never enters the HTML. A result, a list or a count that fails or comes late leaves the event standing.
 */
export async function readElectionEventForSsr(eventKey: string, search: ElectionContestsSearch, signal: AbortSignal, readable: ElectionContestsSearch = search): Promise<ElectionEventServerRead> {
  const budget = deadline(signal)
  const year = mayorYearOf({ eventKey })
  const event = await settle('event', () => fetchElectionEvent(eventKey, budget))
  if (!event) return event === null ? { event: null } : {}
  const asked = contestsAskedFor(event, search, readable)
  const readSources = (sources: readonly ResultSource[]) =>
    Promise.all(
      sources.map(async (source) => {
        const result = await settle('result', () => fetchElectionResult(source.target, budget))
        return result === undefined ? [] : [{ key: seedKeyOfSource(source), result }]
      }),
    )
  const [page, mayors, read] = await Promise.all([
    asked ? settle('contests', () => fetchElectionContests(asked.occurrenceKey, asked.search, budget)) : undefined,
    // Also where the address names another office: the figures and the map beside it are the mayoralties'.
    year === null ? undefined : settle('mayoralties', () => readMayorCounts(year, budget)),
    readSources(firstScreenOf(event, search)),
  ])
  const [first] = ballotDaysOf(event)
  const answers = event.family === 'referendum' && page && first ? await readSources(page.items.map((contest) => questionSource(first, contest))) : []
  const results = [...read, ...answers].flat()
  return {
    event,
    ...(results.length > 0 || mayors ? { seed: { results, ...(mayors ? { mayors } : {}) } } : {}),
    ...(asked && page ? { contests: { ...asked, page } } : {}),
  }
}

export interface ElectionContestServerRead {
  /** `null`: the API has no such contest. Absent: the read failed. */
  readonly contest?: ElectionContest | null
  /** The contest's own figures; `null` when its place has none. Absent: the read failed. */
  readonly result?: ElectionResult | null
  /** The contest's event, for its name and the ballot day. Absent: the read failed. */
  readonly event?: ElectionEvent | null
}

/** The contest, then its figures and its event side by side: neither failure takes the contest with it. */
export async function readElectionContestForSsr(contestKey: string, signal: AbortSignal, placeKey?:string): Promise<ElectionContestServerRead> {
  const budget = deadline(signal)
  const contest = await settle('contest', () => fetchElectionContest(contestKey, budget))
  if (!contest) return contest === null ? { contest: null } : {}
  const [result, event] = await Promise.all([
    settle('result', () => fetchElectionResult(electionResultTarget(contest,placeKey), budget)),
    settle('event', () => fetchElectionEvent(contest.eventKey, budget)),
  ])
  return {
    contest,
    ...(result !== undefined ? { result } : {}),
    ...(event !== undefined ? { event } : {}),
  }
}
