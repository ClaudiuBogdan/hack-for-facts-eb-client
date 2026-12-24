import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/graphql-client', () => ({
  graphqlQuery: vi.fn(),
  GraphQLRequestError: class GraphQLRequestError extends Error {},
}))
vi.mock('../lib/mock-mode', () => ({ isLegalMockEnabled: () => false }))

import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchLegalActAccess, readLegalActAccess } from './legal-act-access-api'

const graphqlQueryMock = vi.mocked(graphqlQuery)

/**
 * The act's access signal is its own small read beside the page's: the GraphQL client throws on any error entry, and
 * a failed signal must never fail the page. Any failure reads as no signal (null), which `legalActAccess` closes.
 */
describe('fetchLegalActAccess', () => {
  beforeEach(() => graphqlQueryMock.mockReset())

  it('reads indexing, its reason and the canonical form\'s subject', async () => {
    graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 'OPEN', indexingReason: 'OPEN', canonical: { subject: 'privind Codul penal' } } })
    await expect(fetchLegalActAccess('6753')).resolves.toEqual({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' })
    expect(graphqlQueryMock.mock.calls[0]?.[1]).toEqual({ actId: '6753' })
  })

  it('reads an act with no canonical form as no subject', async () => {
    graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 'CLOSED', indexingReason: 'INDIVIDUAL', canonical: null } })
    await expect(fetchLegalActAccess('4')).resolves.toEqual({ indexing: 'CLOSED', indexingReason: 'INDIVIDUAL', subject: null })
  })

  it('gives no signal for any failure: an error entry, an API without the fields, a missing act, a network error', async () => {
    graphqlQueryMock.mockRejectedValueOnce(new Error('GraphQL errors: indexing could not be read'))
    await expect(fetchLegalActAccess('6753')).resolves.toBeNull()
    graphqlQueryMock.mockRejectedValueOnce(new Error('Cannot query field "indexingReason" on type "LegalAct".'))
    await expect(fetchLegalActAccess('6753')).resolves.toBeNull()
    graphqlQueryMock.mockResolvedValueOnce({ legalAct: null })
    await expect(fetchLegalActAccess('999999999')).resolves.toBeNull()
    graphqlQueryMock.mockResolvedValueOnce({})
    await expect(fetchLegalActAccess('6753')).resolves.toBeNull()
  })

  it('tells a failed read from a missing act, for a caller that needs to know', async () => {
    graphqlQueryMock.mockRejectedValueOnce(new Error('GraphQL errors: indexing could not be read'))
    await expect(readLegalActAccess('6753')).rejects.toThrow('could not be read')
    graphqlQueryMock.mockResolvedValueOnce({ legalAct: null })
    await expect(readLegalActAccess('999999999')).resolves.toBeNull()
  })

  it('keeps only text values: anything else the API might send is no value', async () => {
    graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 1, indexingReason: { a: 1 }, canonical: { subject: 42 } } })
    await expect(fetchLegalActAccess('6753')).resolves.toEqual({ indexing: null, indexingReason: null, subject: null })
  })
})
