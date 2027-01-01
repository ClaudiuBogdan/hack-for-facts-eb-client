import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { contest as contestOf, event as eventOf, pageOf, result as resultOf } from '../test/catalog-fixtures'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))

const {
  electionContestsQuery,
  electionContestQuery,
  electionScopePlacesQuery,
  ELECTION_RESULT_QUERY,
  fetchElectionContest,
  fetchElectionContests,
  fetchElectionEvent,
  fetchElectionEventsPage,
  fetchElectionResult,
  fetchElectionScopePlaces,
} = await import('./elections-catalog-api')

vi.mock('@/config/env', () => ({
  env: { VITE_APP_ENVIRONMENT: 'test', NODE_ENV: 'test' },
  getApiBaseUrl: () => 'https://api.example.test',
}))

const EVENT = eventOf()
const CONTEST = contestOf()
const RESULT = resultOf()

const variablesOf = (call = 0) => graphqlQuery.mock.calls[call]?.[1] as Record<string, unknown>
const optionsOf = (call = 0) => graphqlQuery.mock.calls[call]?.[2] as Record<string, unknown>

beforeEach(() => {
  graphqlQuery.mockReset()
})

describe('the documents', () => {
  const documents = [electionContestsQuery('ro:referendum:2019:2019-05-26'), electionContestQuery('ro:local:2024'), ELECTION_RESULT_QUERY]

  it('ask for the current contract only, none of the retired catalog', () => {
    for (const query of documents) {
      expect(query).not.toMatch(/electionCatalog|ElectionCatalogFilter|electionEdition|electionKey|reported(?:Office|Round|Name)|readiness/u)
    }
  })

  it('never ask for a competitor’s key or reported labels, which name a person for an independent', () => {
    for (const query of documents) expect(query).not.toMatch(/competitorKey|reportedLabel|actorKey/u)
    expect(ELECTION_RESULT_QUERY).toContain('competitor { kind label }')
    expect(ELECTION_RESULT_QUERY).toContain('candidate { label }')
  })
})

describe('public event metadata', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('preserves REST pagination and accepts event metadata from an older API', async () => {
    const read = vi.fn().mockResolvedValue(Response.json({ ok: true, data: [EVENT], meta: { page: { page: 2, pageSize: 20, total: 26 }, hasMore: false } }))
    vi.stubGlobal('fetch', read)
    const signal = new AbortController().signal
    expect(await fetchElectionEventsPage(2, 20, signal)).toEqual({ items: [EVENT], page: 2, pageSize: 20, total: 26, hasMore: false })
    expect(read.mock.calls[0]?.[0]).toMatch(/events\?page=2&pageSize=20$/u)
    expect(read.mock.calls[0]?.[1]).toMatchObject({ signal })
  })

  it('preserves each ballot field on the richer event response', async () => {
    const enriched = { ...EVENT, occurrences: EVENT.occurrences.map((o) => ({ ...o, ballotEndDate: '2024-06-10', referendumValidity: 'valid_binding' })) }
    const read = vi.fn().mockResolvedValue(Response.json({ ok: true, data: enriched }))
    vi.stubGlobal('fetch', read)
    expect(await fetchElectionEvent(EVENT.eventKey)).toEqual(enriched)
    expect(new URL(read.mock.calls[0]?.[0]).searchParams.get('eventKey')).toBe(EVENT.eventKey)
  })

  it('returns null only for the API’s missing event and rejects malformed pages and transport failures', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ ok: false, error: 'NotFound', resource: 'event' }, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ ok: false, error: 'NotFound', resource: 'route' }, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ ok: true, data: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 502 })))
    await expect(fetchElectionEvent('ro:local:1999')).resolves.toBeNull()
    await expect(fetchElectionEvent('ro:local:1999')).rejects.toThrow('404')
    await expect(fetchElectionEventsPage(1, 20)).rejects.toBeInstanceOf(ZodError)
    await expect(fetchElectionEventsPage(1, 20)).rejects.toThrow('502')
  })

  it('selects the referendum question only for referendum races and the search argument only when used', () => {
    expect(electionContestQuery('ro:local:2024')).not.toContain('ballotQuestion')
    expect(electionContestsQuery('ro:referendum:2003:2003-10-18')).toContain('ballotQuestion')
    expect(electionScopePlacesQuery('')).not.toContain('placeSearch')
    expect(electionScopePlacesQuery('Cluj')).toContain('placeSearch: $placeSearch')
  })
})

describe('fetchElectionContests', () => {
  it('sends the day’s key and the office, place type and county exactly, with the page', async () => {
    graphqlQuery.mockResolvedValue({ electionContests: pageOf([CONTEST]) })
    await fetchElectionContests('ro:local:2024:2024-06-09', { data: '2024-06-09', functie: 'local_council', arie: 'uat', judet: 'CJ', pagina: 2 })
    expect(variablesOf()).toEqual({
      occurrenceKey: 'ro:local:2024:2024-06-09',
      filter: { offices: { in: ['local_council'] }, jurisdictionTypes: { in: ['uat'] }, countyCodes: { in: ['CJ'] } },
      page: 2,
      pageSize: 20,
    })
    expect(optionsOf()).toMatchObject({ operationName: 'ElectionContests', auth: 'none' })
  })

  it('sends no filter for a day without one: the date picks the day, not a filter', async () => {
    graphqlQuery.mockResolvedValue({ electionContests: pageOf([]) })
    await fetchElectionContests('ro:local:2024:2024-06-23', { data: '2024-06-23' })
    expect(variablesOf()).toMatchObject({ filter: {}, page: 1 })
  })

  it('passes a missing day’s NOT_FOUND on as an error', async () => {
    graphqlQuery.mockRejectedValue(
      new GraphQLRequestError('GraphQL errors: Election occurrence not found.', {
        graphQLErrors: [{ message: 'Election occurrence not found.', path: ['electionContests'], extensions: { code: 'NOT_FOUND' } }],
      }),
    )
    await expect(fetchElectionContests('nope', {})).rejects.toBeInstanceOf(GraphQLRequestError)
  })
})

describe('fetchElectionContest', () => {
  it('looks the key up exactly, colons and all', async () => {
    graphqlQuery.mockResolvedValue({ electionContest: CONTEST })
    await expect(fetchElectionContest(CONTEST.contestKey)).resolves.toEqual(CONTEST)
    expect(variablesOf()).toEqual({ contestKey: CONTEST.contestKey })
  })

  it('answers a contest the API does not have with null', async () => {
    graphqlQuery.mockResolvedValue({ electionContest: null })
    await expect(fetchElectionContest('missing')).resolves.toBeNull()
  })
})

describe('fetchElectionResult', () => {
  it('reads the contest’s own place on its day, for its office', async () => {
    graphqlQuery.mockResolvedValue({ electionResult: RESULT })
    await expect(fetchElectionResult(CONTEST)).resolves.toEqual(RESULT)
    expect(variablesOf()).toEqual({
      occurrenceKey: 'ro:local:2024:2024-06-09',
      office: 'mayor',
      scopeKey: 'uat:100004',
      contestKey: 'ro:local:2024:2024-06-09:mayor:uat:100004',
    })
    expect(optionsOf()).toMatchObject({ operationName: 'ElectionResult', auth: 'none' })
  })

  it('answers a place without figures with null', async () => {
    graphqlQuery.mockResolvedValue({ electionResult: null })
    await expect(fetchElectionResult(CONTEST)).resolves.toBeNull()
  })
})

describe('fetchElectionScopePlaces', () => {
  it('sends the contest, search, geography and requested page together', async () => {
    const place = CONTEST.jurisdiction
    graphqlQuery.mockResolvedValue({ electionResultScopes:pageOf([{place}], {page:2,total:21}) })
    const records=await fetchElectionScopePlaces(CONTEST,'uat',2,'Victoria')
    expect(records.items[0]?.place.placeKey).toBe(place.placeKey)
    expect(variablesOf()).toEqual({contestKey:CONTEST.contestKey,occurrenceKey:CONTEST.occurrenceKey,office:CONTEST.office,scopeType:'uat',page:2,pageSize:20,placeSearch:'Victoria'})
  })
})
