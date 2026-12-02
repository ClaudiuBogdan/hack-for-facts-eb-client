import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))

const { fetchProcurementHomeTrends, procedureYears, procurementHomeTrendsQuery } = await import('./procurement-home-trends-api')

const bucket = (key: string | null, kind: string, recordCount: string, valueSum: string | null, shareOfScope: string | null) => ({ key, kind, recordCount, valueSum, shareOfScope })
const series = (points: Record<string, string | null>) => [{ points: Object.entries(points).map(([key, value]) => ({ bucket: key, value })) }]
const block = (recordCount: string | null, valueAwardedSum: string | null) => ({ blocks: [{ recordCount, withValueCount: recordCount, valueAwardedSum }] })

beforeEach(() => graphqlQuery.mockReset())

describe('the trends read', () => {
  const raw = {
    monthValue: series({ '2025-01': '990', '2025-02': '1131' }),
    monthCount: series({ '2025-02': '170497', '2025-01': '142904' }),
    p2024: [{ rankedBy: 'count', buckets: [bucket('Licitatie deschisa', 'top', '76759', '1', '0.6788'), bucket(null, 'other', '0', null, '0.0000')] }],
    p2025: [{ rankedBy: 'count', buckets: [bucket('Licitatie deschisa', 'top', '80568', '1', '0.7223'), bucket('Negociere fara publicare prealabila', 'top', '7723', '1', '0.0692')] }],
    b0: block('1068460', '398662347.04'),
    b1: block('895081', '2987163709.40'),
    b2: block('211182', '1'),
    b3: block('36668', '1'),
    b4: block('12435', '1'),
    b5: { blocks: [] },
  }

  it('asks everything in one request that names no party, well inside the cap of aliases', () => {
    expect(procedureYears(2025)).toEqual([2021, 2022, 2023, 2024, 2025])
    const query = procurementHomeTrendsQuery(procedureYears(2025))
    expect(query.match(/procurementBreakdown|procurementSeries|procurementStats/gu)?.length).toBe(13)
    expect(query).not.toContain('dimension: supplier')
    expect(query).not.toContain('dimension: authority')
  })

  it('keeps the served shares and the months in order, in a single request', async () => {
    graphqlQuery.mockResolvedValueOnce(raw)
    const read = await fetchProcurementHomeTrends(2025)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(read.months).toEqual([
      { month: '2025-01', count: 142904, value: 990 },
      { month: '2025-02', count: 170497, value: 1131 },
    ])
    expect(read.procedures.find((year) => year.year === 2025)?.rows).toEqual([
      { key: 'Licitatie deschisa', count: 80568, share: 0.7223 },
      { key: 'Negociere fara publicare prealabila', count: 7723, share: 0.0692 },
    ])
    expect(read.procedures.find((year) => year.year === 2021)?.rows).toEqual([])
  })

  it('asks each value band with inclusive bounds a ban apart, and keeps the served count and money', async () => {
    graphqlQuery.mockResolvedValueOnce(raw)
    const { bands } = await fetchProcurementHomeTrends(2025)
    const variables = graphqlQuery.mock.calls[0]?.[1] as Record<string, Record<string, unknown>>
    expect(variables.b0).toEqual({ grain: 'direct_acquisition', year: 2025, valueMin: 0, valueMax: 999.99 })
    expect(variables.b1).toMatchObject({ valueMin: 1000, valueMax: 9999.99 })
    expect(variables.b5).toEqual({ grain: 'direct_acquisition', year: 2025, valueMin: 270000 })
    expect(bands[0]).toEqual({ min: 0, max: 1000, count: 1068460, value: 398662347.04 })
    expect(bands[5]).toEqual({ min: 270000, max: null, count: null, value: null })
  })

  it('fails as a read when the request fails', async () => {
    graphqlQuery.mockRejectedValueOnce(new Error('down'))
    await expect(fetchProcurementHomeTrends(2025)).rejects.toThrow('down')
  })
})
