import { fetchPublicApi } from '@/lib/api/ssr-visitor'
import { z } from 'zod'
import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  ELECTIONS_PAGE_SIZE,
  electionContestPageSchema,
  electionContestSchema,
  electionEventPageSchema,
  electionEventSchema,
  electionResultSchema,
  electionScopePlacesPageSchema,
  type ElectionPlaceType,
  type ElectionContest,
  type ElectionContestPage,
  type ElectionContestsSearch,
  type ElectionEvent,
  type ElectionEventPage,
  type ElectionResult,
  type ElectionsCatalogSearch,
} from '@/schemas/elections-catalog'

/**
 * The elections pages' reads (server `elections/shell/graphql/schema.ts`):
 * the events, one event with its ballot days, one day's contests, one
 * contest, and the figures of a contest's own place. Each is one request,
 * parsed before the page sees it. A record the API does not have is `null`;
 * a request that fails throws, and is never read as an absent record or an
 * empty list. Filters reach the API exactly as the address holds them.
 *
 * Competitors are read by kind and label only: the pages need no competitor
 * key or reported label, and an independent's key spells a person's name.
 */

const COMPETITOR = 'competitor { kind label }'
const SHARE = 'share { percent }'
const QUALITY = 'value finality geographicCompleteness includesDiaspora status issues'

const RACE_ENTRY = `votes ${SHARE} ${COMPETITOR}`

const contestFields = (referendum: boolean) => `
  contestKey occurrenceKey eventKey office status replacedBy ballotKind ${referendum ? 'ballotQuestion' : ''}
  jurisdiction { placeKey placeType sirutaCode countyCode name countyName }
  race {
    competitorCount status geographicCompleteness finality issues tied marginVotes marginPoints
    leader { ${RACE_ENTRY} } runnerUp { ${RACE_ENTRY} }
  }
`

export const electionContestsQuery = (key: string) => /* GraphQL */ `
  query ElectionContests($occurrenceKey: ID!, $filter: ElectionContestsFilter, $page: Int, $pageSize: Int) {
    electionContests(occurrenceKey: $occurrenceKey, filter: $filter, page: $page, pageSize: $pageSize) {
      items { ${contestFields(key.startsWith('ro:referendum:'))} }
      page pageSize total hasMore
    }
  }
`

export const electionContestQuery = (key: string) => /* GraphQL */ `
  query ElectionContest($contestKey: ID!) {
    electionContest(contestKey: $contestKey) { ${contestFields(key.startsWith('ro:referendum:'))} }
  }
`

export const ELECTION_RESULT_QUERY = /* GraphQL */ `
  query ElectionResult($occurrenceKey: ID!, $office: String!, $scopeKey: ID!, $contestKey: ID) {
    electionResult(occurrenceKey: $occurrenceKey, office: $office, scopeKey: $scopeKey, contestKey: $contestKey) {
      contest { status }
      place { placeKey placeType sirutaCode countyCode name countyName }
      tallies { candidate { label } measure allocationPhase countedPopulation ${SHARE} ${COMPETITOR} ${QUALITY} }
      turnout { measure ${QUALITY} }
      participation { percent numerator denominator basis }
      race { tied marginVotes marginPoints issues }
      coverage { measure allocationPhase placeSpecific state issues }
    }
  }
`

type InFilter<Value> = { readonly in: readonly Value[] }

/** A day's contest filter: each field only when the address sets it, one exact value. */
export function contestsFilterOf(search: ElectionContestsSearch): Record<string, InFilter<string>> {
  return {
    ...(search.functie !== undefined ? { offices: { in: [search.functie] } } : {}),
    ...(search.arie !== undefined ? { jurisdictionTypes: { in: [search.arie] } } : {}),
    ...(search.judet !== undefined ? { countyCodes: { in: [search.judet] } } : {}),
  }
}

const eventsResponseSchema = z.object({
  ok: z.literal(true),
  data: electionEventSchema.array(),
  meta: z.object({ page: electionEventPageSchema.pick({ page: true, pageSize: true, total: true }), hasMore: z.boolean() }),
})
const eventResponseSchema = z.object({ ok: z.literal(true), data: electionEventSchema })
const contestsResponseSchema = z.object({ electionContests: electionContestPageSchema })
const contestResponseSchema = z.object({ electionContest: electionContestSchema.nullable() })
const resultResponseSchema = z.object({ electionResult: electionResultSchema.nullable() })

// Event metadata has no competitor records. The REST envelope can carry new
// optional ballot fields without changing the request on older deployments.
export async function fetchElectionEventsPage(page: number, pageSize: number, signal?: AbortSignal): Promise<ElectionEventPage> {
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/elections/events?page=${page}&pageSize=${pageSize}`, { signal, referrerPolicy: API_FETCH_REFERRER_POLICY })
  if (!response.ok) throw new Error(`Election catalog request failed (${response.status})`)
  const { data, meta } = eventsResponseSchema.parse(await response.json())
  return { items: data, ...meta.page, hasMore: meta.hasMore }
}

export function fetchElectionEvents(search: ElectionsCatalogSearch, signal?: AbortSignal): Promise<ElectionEventPage> {
  return fetchElectionEventsPage(search.pagina ?? 1, ELECTIONS_PAGE_SIZE, signal)
}

export async function fetchElectionEvent(eventKey: string, signal?: AbortSignal): Promise<ElectionEvent | null> {
  const params = new URLSearchParams({ eventKey })
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/elections/events/lookup?${params.toString()}`, { signal, referrerPolicy: API_FETCH_REFERRER_POLICY })
  if (response.status === 404) {
    const missing = z.object({ ok: z.literal(false), error: z.literal('NotFound'), resource: z.literal('event') })
    if (missing.safeParse(await response.json()).success) return null
  }
  if (!response.ok) throw new Error(`Election lookup failed (${response.status})`)
  return eventResponseSchema.parse(await response.json()).data
}

/** A ballot day the API does not have answers NOT_FOUND here, as an error: the event's own read says which days exist. */
export async function fetchElectionContests(
  occurrenceKey: string,
  search: ElectionContestsSearch,
  signal?: AbortSignal,
): Promise<ElectionContestPage> {
  const data = await graphqlQuery<unknown>(
    electionContestsQuery(occurrenceKey),
    { occurrenceKey, filter: contestsFilterOf(search), page: search.pagina ?? 1, pageSize: ELECTIONS_PAGE_SIZE },
    { operationName: 'ElectionContests', signal, auth: 'none' },
  )
  return contestsResponseSchema.parse(data).electionContests
}

/** `null`: the API has no contest under this key. */
export async function fetchElectionContest(contestKey: string, signal?: AbortSignal): Promise<ElectionContest | null> {
  const data = await graphqlQuery<unknown>(electionContestQuery(contestKey), { contestKey }, { operationName: 'ElectionContest', signal, auth: 'none' })
  return contestResponseSchema.parse(data).electionContest
}

/** The contest a result is read for: its day, office and own place, all from the contest's record. */
export type ElectionResultTarget = Pick<ElectionContest, 'occurrenceKey' | 'office'> & {
  readonly contestKey: string | null
  readonly activatedAt?: string
  readonly jurisdiction: Pick<ElectionContest['jurisdiction'], 'placeKey'>
}

/** `null`: the contest's place has no figures (an annulled contest may have none). */
export async function fetchElectionResult(contest: ElectionResultTarget, signal?: AbortSignal): Promise<ElectionResult | null> {
  const data = await graphqlQuery<unknown>(
    ELECTION_RESULT_QUERY,
    { occurrenceKey: contest.occurrenceKey, office: contest.office, scopeKey: contest.jurisdiction.placeKey, contestKey: contest.contestKey },
    { operationName: 'ElectionResult', signal, auth: 'none' },
  )
  return resultResponseSchema.parse(data).electionResult
}

export const electionScopePlacesQuery = (search: string) => /* GraphQL */ `
  query ElectionScopePlaces($occurrenceKey: ID!, $office: String!, $contestKey: ID, $scopeType: ElectionPlaceType!, ${search ? '$placeSearch: String,' : ''} $page: Int!, $pageSize: Int!) {
    electionResultScopes(occurrenceKey: $occurrenceKey, office: $office, contestKey: $contestKey, scopeType: $scopeType, ${search ? 'placeSearch: $placeSearch,' : ''} page: $page, pageSize: $pageSize) {
      items { place { placeKey placeType sirutaCode countyCode name countyName } }
      page pageSize total hasMore
    }
  }
`
const scopePlacesResponse = z.object({ electionResultScopes: electionScopePlacesPageSchema })

export async function fetchElectionScopePlaces(
  contest: ElectionResultTarget,
  scopeType: ElectionPlaceType,
  page: number,
  placeSearch: string,
  signal?: AbortSignal,
  pageSize = ELECTIONS_PAGE_SIZE,
) {
  const variables = {
    contestKey: contest.contestKey,
    occurrenceKey: contest.occurrenceKey,
    office: contest.office,
    scopeType,
    page,
    pageSize,
    ...(placeSearch ? { placeSearch } : {}),
  }
  const data = await graphqlQuery<unknown>(electionScopePlacesQuery(placeSearch), variables, { operationName: 'ElectionScopePlaces', auth: page > 1 ? 'gated' : 'none', signal })
  return scopePlacesResponse.parse(data).electionResultScopes
}
