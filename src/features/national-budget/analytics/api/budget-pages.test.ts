import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchApprovedRecords, fetchObservations } from './national-budget-api'

const api = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: api.query, GraphQLRequestError: class extends Error {} }))
const law = () => fetchApprovedRecords({ editionId: '2025:law', form: 'STATE_BUDGET_SYNTHESIS' }, 'a1')
const bulletin = () => fetchObservations({ months: ['2025-12'] }, 'e1')

describe('national budget pagination', () => {
  beforeEach(() => api.query.mockReset())
  it.each([
    { run: law, root: 'budgetApprovedRecords', expected: 'a1' },
    { run: bulletin, root: 'budgetExecutionObservations', expected: 'e1' },
  ])('does not silently mix snapshots or return an incomplete $root page', async ({ run, root, expected }) => {
    const answer = (snapshot: string, hasNextPage: boolean) => ({
      [root]: { snapshot, edges: [], unit: 'THOUSAND_LEI', pageInfo: { hasNextPage, endCursor: null } },
    })
    api.query.mockResolvedValueOnce(answer('another', false))
      .mockResolvedValueOnce(answer(expected, true)).mockResolvedValueOnce(answer(expected, false))
    await expect(run()).rejects.toMatchObject({ kind: 'malformed' })
    await expect(run()).rejects.toMatchObject({ kind: 'malformed' })
    await expect(run()).resolves.toEqual({ rows: [], truncated: false })
  })
})

describe('native budget records', () => {
  const edge = {
    node: {
      recordIndex: 1, annex: '1', authority: { code: '00', name: 'Synthesis' },
      codes: { capitol: '5001', subcapitol: '', paragraf: '', grupa: '', titlu: null, articol: '', alineat: '' },
      label: 'Total', rowRole: 'CREDIT', creditType: 'BUDGET_CREDITS', contextLabel: null, values: [],
      document: { url: null, sha256: 'abc' },
    },
  }
  it('rejects a record with another unit before converting it to lei', async () => {
    api.query.mockReset().mockResolvedValueOnce({
      budgetApprovedRecords: { snapshot: 'a1', unit: 'RON', edges: [edge], pageInfo: { hasNextPage: false, endCursor: null } },
    })
    await expect(law()).rejects.toThrow('Invalid native budget record unit')
  })

  it('rejects a repeated cursor and an exhausted page limit, even with usable records', async () => {
    let count = 0
    const response = (endCursor: string) => ({
      budgetApprovedRecords: { snapshot: 'a1', unit: 'THOUSAND_LEI', edges: [edge], pageInfo: { hasNextPage: true, endCursor } },
    })
    api.query.mockReset().mockResolvedValue(response('stuck'))
    await expect(law()).rejects.toThrow('Incomplete budget page')
    expect(api.query).toHaveBeenCalledTimes(2)
    api.query.mockReset().mockImplementation(async () => response(String(++count)))
    await expect(law()).rejects.toThrow('Incomplete approved records')
    expect(count).toBe(40)
  })
})
