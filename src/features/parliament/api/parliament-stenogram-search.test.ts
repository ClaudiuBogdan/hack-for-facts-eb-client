import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args) as unknown,
}))

/** A page load: the module remembers what the API refused, so each test loads it, and the error class it checks, anew. */
async function load() {
  vi.resetModules()
  return {
    ...(await import('@/lib/graphql/graphql-client')),
    ...(await import('../lib/parliament-stenogram-error')),
    ...(await import('./parliament-stenograms-api.live')),
  }
}
let site: Awaited<ReturnType<typeof load>>

const caught = (read: Promise<unknown>) =>
  read.then(
    () => undefined,
    (error: unknown) => error,
  )

/** What an API without the search answers (production, 22 December 2026): HTTP 400, no code, the field by name. */
const refusal = (message: string) =>
  new site.GraphQLRequestError('GraphQL request failed: 400', { status: 400, graphQLErrors: [{ message, locations: [{ line: 1, column: 30 }] }] })

describe('the ranked search on an API that does not have it', () => {
  beforeEach(async () => {
    graphqlQuery.mockReset()
    site = await load()
  })

  it.each(['Cannot query field "parliamentSpeechSearch" on type "Query".', 'Unknown type "ParliamentSpeechSearchFilter".'])('is the search being off: %s', async (message) => {
    graphqlQuery.mockRejectedValue(refusal(message))
    expect(site.isSearchUnavailable(await caught(site.fetchParliamentSpeechSearchLive('bani')))).toBe(true)
    expect(site.isSearchUnavailable(await caught(site.fetchParliamentStenogramSessionsLive(undefined, undefined, 'bani')))).toBe(true)
  })

  it('is asked once per page load', async () => {
    graphqlQuery.mockRejectedValue(refusal('Cannot query field "parliamentSpeechSearch" on type "Query".'))
    await caught(site.fetchParliamentSpeechSearchLive('bani'))
    expect(site.isSearchUnavailable(await caught(site.fetchParliamentSpeechSearchLive('buget')))).toBe(true)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('a search the API has but does not offer is an expected answer, not an alert, and new words ask again', async () => {
    const off = new site.GraphQLRequestError('GraphQL errors: off', { graphQLErrors: [{ message: 'off', extensions: { code: 'SEARCH_UNAVAILABLE' } }] })
    graphqlQuery.mockRejectedValue(off)
    expect(site.isSearchUnavailable(await caught(site.fetchParliamentSpeechSearchLive('bani')))).toBe(true)
    await caught(site.fetchParliamentSpeechSearchLive('buget'))
    await caught(site.fetchParliamentStenogramSessionsLive(undefined, undefined, 'bani'))
    expect(graphqlQuery.mock.calls.map(([, , options]) => (options as { expectedErrorCodes?: string[] }).expectedErrorCodes)).toEqual([
      ['SEARCH_UNAVAILABLE'],
      ['SEARCH_UNAVAILABLE'],
      ['SEARCH_UNAVAILABLE'],
    ])
  })

  it('leaves every other failure as it is', async () => {
    const down = new site.GraphQLRequestError('GraphQL request failed: 503', { status: 503 })
    graphqlQuery.mockRejectedValue(down)
    expect(await caught(site.fetchParliamentSpeechSearchLive('bani'))).toBe(down)
    expect(site.isSearchUnavailable(down)).toBe(false)
    expect(site.isSearchUnavailable(null)).toBe(false)
  })

  it('never asks for the search fields without words', async () => {
    graphqlQuery.mockResolvedValue({ parliamentStenogramSessions: { total: 0, totalEstimated: false, edges: [], pageInfo: { hasNextPage: false, endCursor: null } } })
    await site.fetchParliamentStenogramSessionsLive()
    expect(graphqlQuery.mock.calls[0]?.[0]).not.toMatch(/bestSpeech|asOf/)
    expect(graphqlQuery.mock.calls[0]?.[2]).not.toHaveProperty('expectedErrorCodes')
  })
})
