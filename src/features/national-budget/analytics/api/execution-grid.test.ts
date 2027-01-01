import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchExecutionGrid } from './national-budget-api'

const api = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: api.query, GraphQLRequestError: class extends Error {} }))

const input = {
  basis: 'FULL_YEAR',
  period: { type: 'YEAR', dates: ['2021'] },
  itemIds: Array.from({ length: 13 }, (_, index) => String(index)),
} as const

function response(ids: readonly string[], snapshot = 'snapshot', unit = 'RON') {
  return {
    budgetNationalExecutionSeries: {
      snapshot,
      results: ids.map((itemId) => ({
        item: { itemId }, component: 'general_consolidated_budget', basis: input.basis, unit,
        series: { data: [] },
        periods: [{ date: '2021', status: 'UNAVAILABLE', reason: 'missing_endpoint_release' }],
      })),
    },
  }
}

describe('execution grids across multiple requests', () => {
  beforeEach(() => {
    api.query.mockReset()
    api.query.mockResolvedValueOnce(response(input.itemIds.slice(0, 12).reverse()))
  })

  it('keeps the requested order and explicit gaps', async () => {
    api.query.mockResolvedValueOnce(response(['12']))
    const result = await fetchExecutionGrid(input, 'snapshot')
    expect(result.results.map((row) => row.item.itemId)).toEqual(input.itemIds)
    expect(result.results[12].periods[0].reason).toBe('missing_endpoint_release')
    expect(result.results[12].series.data).toEqual([])
  })

  it.each([
    response([]), response(['11']), response(['12', '12']), response(['12'], 'different'),
    response(['12'], 'snapshot', 'THOUSAND_LEI'),
  ])('refuses incomplete, cross-edition or incorrectly scaled chunks', async (last) => {
    api.query.mockResolvedValueOnce(last)
    await expect(fetchExecutionGrid(input, 'snapshot')).rejects.toMatchObject({ kind: 'malformed' })
  })
})
