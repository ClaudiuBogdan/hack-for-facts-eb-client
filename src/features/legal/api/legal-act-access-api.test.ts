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

  it('reads the subject of the version the page opens where no form is canonical (1,654 open acts, 23 December 2026)', async () => {
    const documents = [{ documentId: 'f1', subject: 'privind altceva' }, { documentId: 'f227836', subject: 'privind Codul de procedură penală' }]
    graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 'OPEN', indexingReason: 'OPEN', canonical: null, latestAvailableDocumentId: 'f227836', documents } })
    await expect(fetchLegalActAccess('25374')).resolves.toEqual({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul de procedură penală' })
    expect(String(graphqlQueryMock.mock.lastCall?.[0])).toMatch(/latestAvailableDocumentId\s*documents \{\s*documentId\s*versionKind\s*readable\s*subject\s*render \{\s*renderStatus/u)
  })

  it('reads the subject of the one version that can be opened where the server names none (1,554 undated acts: „Doc nr. 309950")', async () => {
    const served = { documentId: 'f222292', versionKind: 'original', readable: true, subject: 'privind dezlegarea unei chestiuni de drept', render: { renderStatus: 'served' } }
    const read = async (documents: readonly object[]) => {
      graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 'OPEN', indexingReason: 'OPEN', canonical: null, latestAvailableDocumentId: null, documents } })
      return (await fetchLegalActAccess('2925726'))?.subject
    }
    await expect(read([served])).resolves.toBe(served.subject)
    // The page opens none of these: beside one that it opens they change nothing, alone they give no subject.
    const closed = [
      { ...served, documentId: 'a', subject: 'altul', render: { renderStatus: 'content_unavailable' } },
      { ...served, documentId: 'b', subject: 'altul', render: null },
      { ...served, documentId: 'c', subject: 'altul', readable: false },
      { ...served, documentId: 'd', subject: 'altul', versionKind: 'stub-header' },
    ]
    await expect(read([...closed, served])).resolves.toBe(served.subject)
    for (const version of closed) await expect(read([version])).resolves.toBeNull()
    // Two that can be opened: the server has not said which, so neither names the act.
    await expect(read([served, { ...served, documentId: 'f2', subject: 'altul' }])).resolves.toBeNull()
  })

  it('never takes another version\'s subject: not beside a canonical form without one, nor when the server names no version', async () => {
    const documents = [{ documentId: 'f1', subject: 'privind altceva' }]
    graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 'OPEN', indexingReason: 'OPEN', canonical: { subject: null }, latestAvailableDocumentId: 'f1', documents } })
    await expect(fetchLegalActAccess('65916')).resolves.toMatchObject({ subject: null })
    for (const latestAvailableDocumentId of [null, 'f9', undefined]) {
      graphqlQueryMock.mockResolvedValue({ legalAct: { indexing: 'OPEN', indexingReason: 'OPEN', canonical: null, latestAvailableDocumentId, documents } })
      await expect(fetchLegalActAccess('65546')).resolves.toMatchObject({ subject: null })
    }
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
