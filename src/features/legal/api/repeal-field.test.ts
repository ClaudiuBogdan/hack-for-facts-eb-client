import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { queryActsWithRepeal, REPEAL_FIELD } from './repeal-field'

const graphqlQueryMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: graphqlQueryMock }))

const QUERY = `query A { legalAct { actId ${REPEAL_FIELD} } }`
const refused = (message: string) => new GraphQLRequestError(message, { status: 400, graphQLErrors: [{ message }] })

describe('queryActsWithRepeal', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
  })

  it('asks an API without the field again, without it', async () => {
    graphqlQueryMock.mockRejectedValueOnce(refused('Cannot query field "repeal" on type "LegalAct".')).mockResolvedValueOnce({ legalAct: { actId: '1' } })
    await expect(queryActsWithRepeal(QUERY, { a: 1 }, { operationName: 'legalAct' })).resolves.toEqual({ legalAct: { actId: '1' } })
    expect(graphqlQueryMock).toHaveBeenCalledTimes(2)
    expect(graphqlQueryMock.mock.calls[1]).toEqual(['query A { legalAct { actId  } }', { a: 1 }, { operationName: 'legalAct' }])
  })

  it('asks once when the field is served, and passes any other failure on', async () => {
    graphqlQueryMock.mockResolvedValueOnce({ legalAct: null })
    await queryActsWithRepeal(QUERY, {}, {})
    const other = refused('Cannot query field "statusx" on type "LegalAct".')
    graphqlQueryMock.mockRejectedValueOnce(other)
    await expect(queryActsWithRepeal(QUERY, {}, {})).rejects.toBe(other)
    expect(graphqlQueryMock).toHaveBeenCalledTimes(2)
  })
})
