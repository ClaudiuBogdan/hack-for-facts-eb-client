import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rawRow } from '../lib/contract-award.fixture'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))

const { fetchProfileAwards } = await import('./procurement-profile-awards-api')
const { fetchCategoryParties } = await import('./procurement-category-parties-api')

const YEAR = { kind: 'year', year: 2025, from: '2025-01', through: null } as const
const RECENT = { kind: 'recent', year: 2026, from: '2025-06', through: '2026-05' } as const
const call = (index: number) => ({ query: String(graphqlQuery.mock.calls[index]![0]), variables: graphqlQuery.mock.calls[index]![1] })

/** What an institution's page and a firm's page read alike: whose scope, which period, and what an answer without figures means. */
describe('fetchProfileAwards', () => {
  beforeEach(() => graphqlQuery.mockReset())
  const answer = (over: { readonly total?: string | null; readonly key?: string } = {}) => ({
    list: {
      disclosureKey: over.key ?? '2026-11-28',
      window: { floor: '2018-01-01', from: '2025-01-01', to: '2025-12-31' },
      total: 1,
      items: [{ ...rawRow(), noticeNo: 'CAN1 ', buyer: { fiscalCode: '4364446', displayKind: 'authority', name: 'ORAȘUL OTOPENI' } }],
    },
    marks: { total: over.total === undefined ? '1' : over.total, items: [{ id: 'a', date: '2025-03-04', title: 'Pod', valueRon: null }] },
  })
  const window = { from: '2025-01-01', to: '2025-12-31' }

  it('reads an institution’s own list, and a firm’s by the code it won under, with the institution on each row', async () => {
    graphqlQuery.mockResolvedValue(answer())
    const own = await fetchProfileAwards({ side: 'institution', cui: '4364446', period: YEAR, window, sort: 'awardDayDesc' })
    expect(call(0).query).toContain('procurementContractAwards(buyerFiscalCode: $cui')
    expect(call(0).query).not.toContain('buyer {')
    expect(call(0).variables).toMatchObject({ cui: '4364446', ...window, size: 50, scope: { grain: 'contract', authorityCui: '4364446', year: 2025 } })
    expect(own).toMatchObject({ total: 1, floor: '2018-01-01', winnersUnnamed: false, marks: { total: 1, rows: [{ id: 'a', amount: null }] } })
    expect(own.rows[0]).toMatchObject({ noticeNo: 'CAN1' })
    await fetchProfileAwards({ side: 'firm', cui: '14837428', period: RECENT, window, sort: 'amountDesc' })
    expect(call(1).query).toContain('procurementContractAwardsByWinner(winnerFiscalCode: $cui')
    expect(call(1).query).toContain('buyer {')
    expect(call(1).variables).toMatchObject({ scope: { supplierCui: '14837428', from: '2025-06', to: '2026-05' } })
  })

  it('says a drawing unknown when the analysis abstains, and the winners unnamed when their names could not be read', async () => {
    graphqlQuery.mockResolvedValue(answer({ total: null, key: 'unavailable' }))
    await expect(fetchProfileAwards({ side: 'institution', cui: '4364446', period: YEAR, window, sort: 'awardDayDesc' })).resolves.toMatchObject({
      marks: null,
      winnersUnnamed: true,
    })
  })
})

describe('fetchCategoryParties', () => {
  beforeEach(() => graphqlQuery.mockReset())
  const bucket = (key: string | null, value: string, over: Record<string, unknown> = {}) => ({
    key,
    kind: 'top',
    displayKind: 'company',
    displayName: 'Firma Test SRL',
    withValueCount: '3',
    valueAwardedSum: value,
    ...over,
  })
  const block = (buckets: readonly unknown[], answerability = 'served') => [{ buckets, meta: { answerability } }]
  const divisions = (buckets: readonly unknown[], answerability?: string) => ({
    divisions: block(buckets, answerability),
    names: [{ divisionCode: '45', labelRo: 'Lucrări de construcții', labelEn: 'Construction work' }],
  })

  it('cuts each division into its first parties; an unanswered split is unknown, never empty', async () => {
    graphqlQuery.mockResolvedValueOnce(divisions([bucket('45', '1000'), bucket('33', '400'), bucket(null, '50', { kind: 'other' })])).mockResolvedValueOnce({
      s0: block([bucket('30153499', '600'), bucket('withheld', '100', { displayKind: 'withheld', displayName: null }), bucket(null, '300', { kind: 'other' })]),
      s1: block([], 'abstained'),
    })
    const rows = await fetchCategoryParties('institution', '4364446', YEAR)
    expect(call(1).variables).toMatchObject({ top: 3, s0: { grain: 'direct_acquisition', authorityCui: '4364446', year: 2025, cpvDivision: '45' }, s1: { cpvDivision: '33' } })
    expect(call(1).query).toContain('dimension: supplier')
    expect(rows).toHaveLength(2)
    expect(rows![0]).toMatchObject({
      division: '45',
      name: { ro: 'Lucrări de construcții' },
      value: 1000,
      count: 3,
      parties: [
        { code: '30153499', value: 600 },
        { code: null, value: 100 },
      ],
    })
    expect(rows![1]).toMatchObject({ division: '33', name: { ro: null, en: '33' }, parties: null })
  })

  it('asks a firm’s categories alone, and leaves them whole: no read with a firm and a category together', async () => {
    graphqlQuery.mockResolvedValueOnce(divisions([bucket('45', '1000')]))
    await expect(fetchCategoryParties('firm', '14837428', YEAR)).resolves.toMatchObject([{ division: '45', value: 1000, count: 3, parties: null }])
    expect(call(0).variables).toMatchObject({ scope: { grain: 'direct_acquisition', supplierCui: '14837428', year: 2025 } })
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('tells no purchases from no answer', async () => {
    graphqlQuery.mockResolvedValueOnce(divisions([]))
    await expect(fetchCategoryParties('institution', '4364446', YEAR)).resolves.toEqual([])
    graphqlQuery.mockResolvedValueOnce(divisions([], 'abstained'))
    await expect(fetchCategoryParties('institution', '4364446', YEAR)).resolves.toBeNull()
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
  })
})
