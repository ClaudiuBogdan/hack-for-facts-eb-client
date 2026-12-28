import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { queryActs, REJECTED_FIELD, REPEAL_FIELD, WITHHELD_FIELD } from './act-fields'

const graphqlQueryMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: graphqlQueryMock }))

const QUERY = `query A { legalAct { actId ${REPEAL_FIELD} ${REJECTED_FIELD} ${WITHHELD_FIELD} status } }`
const refusal = (field: string) => ({ message: `Cannot query field "${field}" on type "LegalAct".` })
const refused = (...fields: string[]) => new GraphQLRequestError('refused', { status: 400, graphQLErrors: fields.map(refusal) })
const sent = (call: number) => String(graphqlQueryMock.mock.calls[call]?.[0]).replace(/\s+/gu, ' ')

describe('queryActs', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
  })

  it.each([
    [['rejectedBy'], `query A { legalAct { actId ${REPEAL_FIELD} ${WITHHELD_FIELD} status } }`],
    [['rejectedBy', 'withheldReason'], `query A { legalAct { actId ${REPEAL_FIELD} status } }`],
    [['repeal', 'rejectedBy', 'withheldReason'], 'query A { legalAct { actId status } }'],
  ])('asks an API without %s again, without it', async (fields, second) => {
    graphqlQueryMock.mockRejectedValueOnce(refused(...fields)).mockResolvedValueOnce({ legalAct: { actId: '1' } })
    await expect(queryActs(QUERY, { a: 1 }, { operationName: 'legalAct' })).resolves.toEqual({ legalAct: { actId: '1' } })
    expect(graphqlQueryMock).toHaveBeenCalledTimes(2)
    expect(sent(1)).toBe(second)
    expect(graphqlQueryMock.mock.calls[1]?.slice(1)).toEqual([{ a: 1 }, { operationName: 'legalAct' }])
  })

  it('asks once when the fields are served, and passes any other failure on', async () => {
    graphqlQueryMock.mockResolvedValueOnce({ legalAct: null })
    await queryActs(QUERY, {}, {})
    for (const other of [refused('repeal', 'statusx'), new GraphQLRequestError('down', { status: 503 }), new Error('network')]) {
      graphqlQueryMock.mockRejectedValueOnce(other)
      await expect(queryActs(QUERY, {}, {})).rejects.toBe(other)
    }
    expect(graphqlQueryMock).toHaveBeenCalledTimes(4)
  })
})
