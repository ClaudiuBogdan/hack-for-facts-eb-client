import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async () => ({
  ...(await vi.importActual<typeof import('@/lib/graphql/graphql-client')>('@/lib/graphql/graphql-client')),
  graphqlQuery,
}))
vi.mock('../lib/mock-mode', () => ({ isParliamentMockEnabled: () => false }))

import { fetchParliamentPromulgatedLaws } from './parliament-promulgated-laws-api'

const PERIOD = { from: '2025-12-26', to: '2026-12-26' }
const refusal = (code: string) => new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'refused', extensions: { code } }] })

beforeEach(() => {
  graphqlQuery.mockReset()
})

describe('fetchParliamentPromulgatedLaws', () => {
  it('counts the laws between the two days', async () => {
    graphqlQuery.mockResolvedValue({ parliamentPromulgatedLaws: { laws: 237, withoutDate: 6 } })
    expect(await fetchParliamentPromulgatedLaws(PERIOD)).toEqual({ laws: 237, withoutDate: 6 })
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual(PERIOD)
  })

  it('has no figure, never 0, where the days are not loaded', async () => {
    graphqlQuery.mockRejectedValue(refusal('SERVICE_UNAVAILABLE'))
    expect(await fetchParliamentPromulgatedLaws(PERIOD)).toBeNull()
  })

  it('fails on any other error, so the page can ask again', async () => {
    graphqlQuery.mockRejectedValue(refusal('INTERNAL_SERVER_ERROR'))
    await expect(fetchParliamentPromulgatedLaws(PERIOD)).rejects.toThrow('refused')
  })
})
