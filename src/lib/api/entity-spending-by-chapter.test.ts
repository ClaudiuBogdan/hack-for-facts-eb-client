import { beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchReportedMonths, fetchSpendingByChapter } from './entities-redesign'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))
beforeEach(() => vi.clearAllMocks())

const answer = (rows: readonly (readonly [string, string])[]) =>
  vi.mocked(graphqlQuery).mockResolvedValueOnce({ budgetAggregateByClassification: rows.map(([functionalCode, amount]) => ({ functionalCode, amount })) })
const YEAR = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } } as const

describe('fetchSpendingByChapter', () => {
  it('adds the lines up by chapter, largest first, and keeps what has none, so that all add up to the total', async () => {
    answer([['84.03.02', '100.5'], ['65.02', '300'], ['84.03.03', '250'], ['00.00.00', '7'], ['70', '-20']])
    expect((await fetchSpendingByChapter({ cui: '111', reportPeriod: YEAR, reportType: 'PRINCIPAL_AGGREGATED' })).chapters).toEqual([
      { chapter: '84', amount: 350.5 },
      { chapter: '65', amount: 300 },
      { chapter: null, amount: 7 },
      { chapter: '70', amount: -20 },
    ])
    expect(vi.mocked(graphqlQuery).mock.calls[0]?.[1]).toEqual({
      cui: '111', reportType: 'EXECUTION_AGG_PRINCIPAL', year: 2025, withMonths: false,
      filter: { reportingYear: { eq: 2025 }, reportType: { eq: 'EXECUTION_AGG_PRINCIPAL' }, accountCategory: { eq: 'EXPENSE' }, frequency: { eq: 'YEAR' }, entityCuis: { in: ['111'] } },
    })
    // The whole answer or an error, never the first fifty groups.
    expect(vi.mocked(graphqlQuery).mock.calls[0]?.[0]).toContain('complete: true')
  })

  it('asks for the month or quarter and the main creditor of the view', async () => {
    const filterOf = async (reportPeriod: Parameters<typeof fetchSpendingByChapter>[0]['reportPeriod']) => {
      answer([])
      await fetchSpendingByChapter({ cui: '111', reportPeriod, reportType: 'DETAILED', mainCreditorCui: '99' })
      return (vi.mocked(graphqlQuery).mock.lastCall?.[1] as { filter: unknown }).filter
    }
    expect(await filterOf({ type: 'MONTH', selection: { interval: { start: '2025-03', end: '2025-03' } } })).toMatchObject({ frequency: { eq: 'MONTH' }, months: { in: [3] }, mainCreditorCui: { eq: '99' } })
    expect(await filterOf({ type: 'QUARTER', selection: { interval: { start: '2025-Q2', end: '2025-Q2' } } })).toMatchObject({ frequency: { eq: 'QUARTER' }, quarters: { in: [2] } })
  })

  it('brings the reported months with it when asked, and alone for an institution without a bar', async () => {
    const months = [{ reportType: 'EXECUTION_DETAILED', mainCreditorCui: '1', month: 11 }]
    vi.mocked(graphqlQuery).mockResolvedValueOnce({ budgetAggregateByClassification: [], months }).mockResolvedValueOnce({ months })
    expect((await fetchSpendingByChapter({ cui: '111', reportPeriod: YEAR, reportType: 'DETAILED', withMonths: true })).months).toEqual([{ reportType: 'DETAILED', mainCreditorCui: '1', month: 11 }])
    expect(await fetchReportedMonths({ cui: '111', year: 2026 })).toEqual([{ reportType: 'DETAILED', mainCreditorCui: '1', month: 11 }])
    expect(vi.mocked(graphqlQuery).mock.calls.map(([, variables]) => variables)).toMatchObject([{ withMonths: true, year: 2025 }, { cui: '111', year: 2026 }])
  })

  it('refuses an amount that is none', async () => {
    answer([['84', 'n/a']])
    await expect(fetchSpendingByChapter({ cui: '111', reportPeriod: YEAR, reportType: 'DETAILED' })).rejects.toThrow()
  })
})
