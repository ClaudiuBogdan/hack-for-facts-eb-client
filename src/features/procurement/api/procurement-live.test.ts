import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/graphql-client', () => ({
  graphqlQuery: vi.fn(),
  GraphQLRequestError: class GraphQLRequestError extends Error {},
}))

import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  fetchSupplierDirectAnalyticsLive,
  resetProcurementLiveCachesForTests,
} from './procurement-api.live'

const graphqlQueryMock = vi.mocked(graphqlQuery)

const grains = ['procedure', 'contract', 'direct_acquisition'] as const

function answerMeta(grain: (typeof grains)[number]) {
  return {
    answerability: 'served', reason: null, policyKey: 'procurement.count', grain,
    valueBasis: null, dateBasis: 'canonical_date', population: 'canonical records',
    buildId: '2', counts: { rows: '1', withValue: '1' }, undatedInScope: null,
    provisional: false, caveats: [], canonicalScope: `grain=${grain}`,
  }
}

function aggregateResponse(keyed: (typeof grains)[number] = 'contract') {
  const breakdown = (dimension: string, key?: string) => grains.map((grain) => ({
    grain,
    dimension,
    rankedBy: 'count',
    buckets: grain === keyed && key ? [{
      key, kind: 'top', recordCount: '1', withValueCount: '1',
      valueAwardedSum: '10.00', valueSum: '10.00', shareOfScope: '1.0000',
    }] : [],
    meta: answerMeta(grain),
  }))
  return {
    procurementStats: { blocks: grains.map((grain) => ({
      grain, recordCount: '1', withValueCount: '1', withEstimatedCount: '0',
      valueAwardedSum: grain === 'procedure' ? null : '10.00',
      valueEstimatedSum: null, valueCeilingSum: null, valueModAdjustedSum: null,
      valueAwardedMatchedSum: null,
      moneyVerdicts: [], avgValueAwarded: '10.00', minMonth: null,
      maxMonth: null, meta: answerMeta(grain),
    })) },
    authorities: breakdown('authority', '111'),
    suppliers: breakdown('supplier', '222'),
    categories: breakdown('cpvDivision'),
  }
}

/** Each read answered by its operation, as the API would: the aggregates, the divisions, the names. */
function answerByOperation(names: { readonly authorities?: readonly unknown[]; readonly suppliers?: readonly unknown[] } = {}, keyed: (typeof grains)[number] = 'contract') {
  graphqlQueryMock.mockImplementation(async (_query, _variables, options) => {
    switch ((options as { operationName?: string } | undefined)?.operationName) {
      case 'ProcurementAggregates':
        return aggregateResponse(keyed)
      case 'ProcurementCpvDivisions':
        return { procurementCpvDivisions: [{ divisionCode: '45', labelEn: 'Construction work', labelRo: 'Lucrări de construcții' }] }
      case 'ProcurementPartyNames':
        return { authorities: names.authorities ?? [], suppliers: names.suppliers ?? [] }
      default:
        throw new Error('unexpected read')
    }
  })
}

const callsOf = (operation: string) => graphqlQueryMock.mock.calls.filter((call) => (call[2] as { operationName?: string } | undefined)?.operationName === operation)

beforeEach(() => {
  graphqlQueryMock.mockReset()
  resetProcurementLiveCachesForTests()
})

describe('live procurement adapter', () => {
  it('surfaces malformed transport data', async () => {
    answerByOperation()
    const answered = graphqlQueryMock.getMockImplementation()
    graphqlQueryMock.mockImplementation(async (query, variables, options) =>
      (options as { operationName?: string } | undefined)?.operationName === 'ProcurementAggregates' ? { procurementStats: { blocks: null } } : answered?.(query, variables, options),
    )
    await expect(fetchSupplierDirectAnalyticsLive('222')).rejects.toThrow()
  })

  it('names a firm’s direct-purchase buyers through the identity spine, asking that grain alone (PROC-001)', async () => {
    answerByOperation({ authorities: [{ cui: '111', canonicalName: 'Municipiul Exemplu', status: 'named' }] }, 'direct_acquisition')

    const analytics = await fetchSupplierDirectAnalyticsLive('222')

    expect(analytics.grain).toBe('direct_acquisition')
    expect(analytics.topAuthorities[0]?.authority?.name).toBe('Municipiul Exemplu')
    expect((callsOf('ProcurementAggregates')[0]?.[1] as { scope: Record<string, unknown> }).scope).toMatchObject({ supplierCui: '222', grain: 'direct_acquisition' })
    // Asked by every company page: what the page shows and nothing more, no months.
    expect(String(callsOf('ProcurementAggregates')[0]?.[0])).not.toContain('procurementSeries')
    // The scope carries the firm's code: no D6 key given, none set; the signal travels with it.
    expect(callsOf('ProcurementAggregates')[0]?.[2]).not.toHaveProperty('disclosureSeen')
    const names = callsOf('ProcurementPartyNames').map((call) => String(call[0]))
    expect(names.some((query) => query.includes('authorities: organizationLabels'))).toBe(true)
    for (const query of names) {
      expect(query).not.toContain('entity(cui:')
      expect(query).not.toContain('company(cui:')
    }
  })

  it('names a supplier by its bucket alone, never through the identity spine (owner, 28 November 2026)', async () => {
    answerByOperation({ suppliers: [{ cui: '222', canonicalName: 'SPINE NAME', status: 'named' }] }, 'direct_acquisition')
    const answered = graphqlQueryMock.getMockImplementation()
    graphqlQueryMock.mockImplementation(async (query, variables, options) => {
      if ((options as { operationName?: string } | undefined)?.operationName !== 'ProcurementAggregates') return answered?.(query, variables, options)
      const response = aggregateResponse('direct_acquisition')
      return {
        ...response,
        suppliers: response.suppliers.map((block) => ({ ...block, buckets: (block.buckets ?? []).map((bucket) => ({ ...bucket, displayKind: 'company', displayName: 'Furnizor Exemplu SRL' })) })),
      }
    })

    const analytics = await fetchSupplierDirectAnalyticsLive('222')

    expect(analytics.topSuppliers[0]?.supplier).toMatchObject({ cui: '222', name: 'Furnizor Exemplu SRL', linked: true })
    const supplierCuis = callsOf('ProcurementPartyNames').flatMap((call) => (call[1] as { supplierCuis?: readonly string[] }).supplierCuis ?? [])
    expect(supplierCuis).toEqual([])
  })

  it('stands on its v3 figures with legacy procurement refused: it sends no legacy read (PROC-001)', async () => {
    answerByOperation({}, 'direct_acquisition')
    const answered = graphqlQueryMock.getMockImplementation()
    // The API with legacy retired: every legacy read refused, as procurement-da-api serves it.
    graphqlQueryMock.mockImplementation(async (query, variables, options) => {
      if ((options as { legacy?: boolean } | undefined)?.legacy) throw new Error('legacy procurement data is not served by this API')
      return answered?.(query, variables, options)
    })

    const analytics = await fetchSupplierDirectAnalyticsLive('222')

    expect(analytics.topAuthorities.length).toBeGreaterThan(0)
    expect(graphqlQueryMock.mock.calls.some((call) => (call[2] as { legacy?: boolean } | undefined)?.legacy)).toBe(false)
  })

  it('asks a firm’s direct purchases for money order, and passes the order on', async () => {
    answerByOperation({}, 'direct_acquisition')

    await fetchSupplierDirectAnalyticsLive('222')

    const [aggregates] = callsOf('ProcurementAggregates')
    expect(aggregates?.[0]).toContain('rankBy: $rankBy')
    expect(aggregates?.[1]).toMatchObject({ rankBy: 'value', includeSuppliers: false })
  })
})

describe('the firm’s direct analytics under D6', () => {
  it('sends the aggregates with the caller’s disclosure key and signal', async () => {
    answerByOperation({}, 'direct_acquisition')
    const reader = new AbortController()
    await fetchSupplierDirectAnalyticsLive('222', reader.signal, '2026-11-19T03:10:00.123456Z')
    expect(callsOf('ProcurementAggregates')[0]?.[2]).toMatchObject({ disclosureSeen: '2026-11-19T03:10:00.123456Z', signal: reader.signal })
  })
})

describe('a cancelled slice read (D6 purge)', () => {
  it('asks no names after its first round once its signal is aborted', async () => {
    answerByOperation({ authorities: [{ cui: '111', canonicalName: 'Municipiul Exemplu', status: 'named' }] }, 'direct_acquisition')
    await fetchSupplierDirectAnalyticsLive('222')
    const whole = callsOf('ProcurementPartyNames').length
    expect(whole).toBeGreaterThan(0)
    graphqlQueryMock.mockClear()
    resetProcurementLiveCachesForTests()
    answerByOperation({ authorities: [{ cui: '111', canonicalName: 'Municipiul Exemplu', status: 'named' }] }, 'direct_acquisition')
    const cancelled = new AbortController()
    cancelled.abort()
    await expect(fetchSupplierDirectAnalyticsLive('222', cancelled.signal)).rejects.toThrow()
    expect(callsOf('ProcurementPartyNames').length).toBeLessThan(whole)
  })
})

describe('live procurement reference caches', () => {
  const SIX_HOURS = 6 * 60 * 60 * 1000

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps the parties’ names and the CPV divisions for six hours, then reads them again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    answerByOperation({ authorities: [{ cui: '111', canonicalName: 'Municipiul Exemplu', status: 'named' }] }, 'direct_acquisition')
    await fetchSupplierDirectAnalyticsLive('222')
    const namesRead = callsOf('ProcurementPartyNames').length
    expect(namesRead).toBeGreaterThan(0)
    expect(callsOf('ProcurementCpvDivisions')).toHaveLength(1)

    vi.setSystemTime(SIX_HOURS - 1)
    const kept = await fetchSupplierDirectAnalyticsLive('222')
    expect(kept.topAuthorities[0]?.authority?.name).toBe('Municipiul Exemplu')
    expect(callsOf('ProcurementPartyNames')).toHaveLength(namesRead)
    expect(callsOf('ProcurementCpvDivisions')).toHaveLength(1)

    vi.setSystemTime(SIX_HOURS)
    const again = await fetchSupplierDirectAnalyticsLive('222')
    expect(again.topAuthorities[0]?.authority?.name).toBe('Municipiul Exemplu')
    // The names are read again with the page; the divisions are served stale while one read refreshes them.
    expect(callsOf('ProcurementPartyNames')).toHaveLength(2 * namesRead)
    expect(callsOf('ProcurementCpvDivisions')).toHaveLength(2)
  })

  it('never looks a supplier’s name up, on either grain: its bucket carries the gated name (DA-009; owner, 28 November 2026)', async () => {
    const withDaCompany = () => {
      const response = aggregateResponse()
      return {
        ...response,
        suppliers: response.suppliers.map((block) =>
          block.grain === 'direct_acquisition'
            ? { ...block, buckets: [{ key: '333', kind: 'top', displayKind: 'company', recordCount: '1', withValueCount: '1', valueAwardedSum: '5.00', valueSum: '5.00', shareOfScope: '1.0000' }] }
            : block,
        ),
      }
    }
    graphqlQueryMock.mockImplementation(async (_query, variables, options) => {
      const operation = (options as { operationName?: string } | undefined)?.operationName
      if (operation === 'ProcurementAggregates') return withDaCompany()
      if (operation === 'ProcurementPartyNames') {
        const supplierCuis = (variables as { supplierCuis?: readonly string[] }).supplierCuis ?? []
        return { authorities: [], suppliers: supplierCuis.map((cui) => ({ cui, canonicalName: `NUME ${cui}`, status: 'named' })) }
      }
      if (operation === 'ProcurementCpvDivisions') return { procurementCpvDivisions: [] }
      throw new Error('unexpected read')
    })
    const asked = () => callsOf('ProcurementPartyNames').flatMap((call) => (call[1] as { supplierCuis?: readonly string[] }).supplierCuis ?? [])
    // DA-009: a direct-purchase supplier is never looked up at all — its bucket carries the API's gated name.
    await fetchSupplierDirectAnalyticsLive('222')
    await fetchSupplierDirectAnalyticsLive('222')
    expect(callsOf('ProcurementPartyNames').length).toBeGreaterThan(0)
    expect(asked().filter((cui) => cui === '333')).toHaveLength(0)
    // Nor a contract supplier's (owner, 28 November 2026).
    expect(asked().filter((cui) => cui === '222')).toHaveLength(0)
  })

  it('holds at most 5 000 parties’ names: past it, the oldest go', async () => {
    answerByOperation({}, 'direct_acquisition')
    const answered = graphqlQueryMock.getMockImplementation()
    // Each firm sold to one institution of its own, so each page keeps one new name.
    graphqlQueryMock.mockImplementation(async (query, variables, options) => {
      if ((options as { operationName?: string } | undefined)?.operationName !== 'ProcurementAggregates') return answered?.(query, variables, options)
      const { supplierCui } = (variables as { readonly scope: { readonly supplierCui: string } }).scope
      const response = aggregateResponse('direct_acquisition')
      return { ...response, authorities: response.authorities.map((block) => ({ ...block, buckets: block.buckets.map((bucket) => ({ ...bucket, key: supplierCui })) })) }
    })
    const namesAskedFor = (cui: string) =>
      callsOf('ProcurementPartyNames').filter((call) => {
        const variables = call[1] as { readonly authorityCuis?: readonly string[]; readonly supplierCuis?: readonly string[] }
        return [...(variables.authorityCuis ?? []), ...(variables.supplierCuis ?? [])].includes(cui)
      }).length
    for (let cui = 1; cui <= 5_000; cui += 1) await fetchSupplierDirectAnalyticsLive(String(100_000 + cui))
    // Full, and the first name is still kept.
    await fetchSupplierDirectAnalyticsLive('100001')
    expect(namesAskedFor('100001')).toBe(1)
    // One name more: the newest is kept, the oldest went and is read again.
    await fetchSupplierDirectAnalyticsLive('105001')
    await fetchSupplierDirectAnalyticsLive('105001')
    expect(namesAskedFor('105001')).toBe(1)
    await fetchSupplierDirectAnalyticsLive('100001')
    expect(namesAskedFor('100001')).toBe(2)
  })
})
