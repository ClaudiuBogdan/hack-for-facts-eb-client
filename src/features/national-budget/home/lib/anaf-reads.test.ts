import { describe, expect, it, vi } from 'vitest'

import { readAuthorities, readChapterRows } from './anaf-reads'
import { anafFilter, chaptersOf, type YearView } from './home-data'

const api = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: api.query, GraphQLRequestError: class extends Error {} }))

const filter = anafFilter({ year: 2025, partial: false } as YearView)
const info = { totalCount: 2, hasNextPage: false }

describe('the national budget’s payment projections', () => {
  it('only reads the code and amount, still grouped at the original precision', async () => {
    api.query.mockResolvedValueOnce({ aggregatedLineItems: {
      nodes: [{ fn_c: '65.01', amount: 40.12 }, { fn_c: '65.02', amount: 20.03 }], pageInfo: info,
    } })
    expect(chaptersOf(await readChapterRows(filter))).toEqual([{ code: '65', lei: '60.15' }])
    const [query, variables] = api.query.mock.calls[api.query.mock.calls.length - 1]!
    expect(query).toContain('BudgetNationalChapters')
    expect(query).not.toMatch(/functional_name|economic_name|economic_code/u)
    expect(variables.filter).toMatchObject({ budget_sector_ids: ['1'], funding_source_ids: ['1'], report_type: 'PRINCIPAL_AGGREGATED' })
  })

  it('rejects short responses in either projection and unavailable money, including null', async () => {
    const row = { amount: 0 }
    api.query.mockResolvedValueOnce({ entityAnalytics: { nodes: [row], pageInfo: info } })
    await expect(readAuthorities(filter, 2)).rejects.toThrow('Incomplete')
    api.query.mockResolvedValueOnce({ aggregatedLineItems: { nodes: [row, row], pageInfo: { ...info, hasNextPage: true } } })
    await expect(readChapterRows(filter)).rejects.toThrow('Incomplete')
    api.query.mockResolvedValueOnce({ aggregatedLineItems: { nodes: [row, { amount: null }], pageInfo: info } })
    await expect(readChapterRows(filter)).rejects.toThrow('Unavailable')
  })
})
