import { describe, expect, it } from 'vitest'
import { procurementDataStatus } from '@/schemas/procurement'
import type { RawProcurementAggregates } from './procurement-queries'
import { addDecimalStrings, mapGrainAnalytics } from './procurement-mappers'

const meta = (
  grain: 'procedure' | 'contract' | 'direct_acquisition',
  answerability: 'served' | 'degraded' | 'abstained' = 'degraded',
) => ({
  answerability,
  reason: answerability === 'served' ? null : ('SPEND_COVERAGE_BELOW_GATE' as const),
  policyKey: 'procurement.count',
  grain,
  valueBasis: null,
  dateBasis: 'canonical_date',
  population: 'canonical records',
  buildId: '2',
  counts: { rows: '10', withValue: '4' },
  undatedInScope: null,
  provisional: false,
  caveats: [],
  canonicalScope: `grain=${grain}`,
})

const block = (
  grain: 'procedure' | 'contract' | 'direct_acquisition',
  valueAwardedSum: string | null,
) => ({
  grain,
  recordCount: grain === 'procedure' ? '7' : grain === 'contract' ? '2' : '3',
  withValueCount: '1',
  withEstimatedCount: '1',
  valueAwardedSum,
  valueEstimatedSum: grain === 'procedure' ? '999999999.99' : '500.00',
  valueCeilingSum: null,
  valueModAdjustedSum: null,
  valueAwardedMatchedSum: null,
  moneyVerdicts: [],
  avgValueAwarded: null,
  minMonth: '2025-01',
  maxMonth: '2025-02',
  meta: meta(grain),
})

function aggregates(
  contractValue: string | null,
  daValue: string | null,
): RawProcurementAggregates {
  const grains = ['procedure', 'contract', 'direct_acquisition'] as const
  const breakdown = (dimension: string) => grains.map((grain) => ({
    grain,
    dimension,
    rankedBy: 'count',
    buckets: [],
    meta: meta(grain),
  }))
  return {
    procurementStats: {
      blocks: [block('procedure', null), block('contract', contractValue), block('direct_acquisition', daValue)],
    },
    authorities: breakdown('authority'),
    suppliers: breakdown('supplier'),
    categories: breakdown('cpvDivision'),
  }
}

/** One family's analysis out of the shared answer, as the firm's direct purchases are read. */
const family = (input: RawProcurementAggregates, grain: 'procedure' | 'contract' | 'direct_acquisition', partyNames?: ReadonlyMap<string, string>) =>
  mapGrainAnalytics(input, [], grain, partyNames)

describe('unified procurement mapper honesty', () => {
  it('keeps each family’s money apart — never a contracts + direct purchases sum — and excludes procedure estimated value', () => {
    const input = aggregates('0.10', '0.20')
    expect(family(input, 'contract').stats.valueAwardedSum).toBe('0.10')
    expect(family(input, 'direct_acquisition').stats.valueAwardedSum).toBe('0.20')
    expect(family(input, 'procedure').stats).toMatchObject({ recordCount: '7', valueAwardedSum: null })
  })

  it('a family that abstains is null on its own; the other stands', () => {
    const input = aggregates(null, '5.00')
    expect(family(input, 'contract').stats.valueAwardedSum).toBeNull()
    expect(family(input, 'direct_acquisition').stats.valueAwardedSum).toBe('5.00')
    expect(addDecimalStrings(null, '5.00')).toBeNull()
  })

  it('adds resolved names to authority ranking rows; a supplier row takes its bucket’s own name alone (owner, 28 November 2026)', () => {
    const input = aggregates('10.00', '5.00')
    const bucket = {
      key: '123',
      kind: 'top',
      recordCount: '4',
      withValueCount: '3',
      valueAwardedSum: '10.00',
      valueSum: '10.00',
      shareOfScope: '0.5000',
    }
    input.authorities[1]!.buckets = [bucket]
    input.suppliers[1]!.buckets = [{ ...bucket, displayKind: 'company', displayName: 'Bucket Supplier SRL' } as typeof bucket]

    const contract = family(
      input,
      'contract',
      new Map([
        ['authority:123', 'Public Buyer'],
        ['supplier:123', 'Private Supplier'],
      ]),
    )

    expect(contract.topAuthorities[0]?.authority).toEqual({
      cui: '123',
      name: 'Public Buyer',
      displayName: null,
    })
    expect(contract.topSuppliers[0]?.supplier).toMatchObject({ cui: '123', name: 'Bucket Supplier SRL', linked: true })
  })

  it('preserves the ranking basis actually served after spend gating', () => {
    const input = aggregates(null, '5.00')
    input.authorities[1]!.rankedBy = 'count'
    input.suppliers[2]!.rankedBy = 'value'

    expect(family(input, 'contract').meta.authoritiesRankedBy).toBe('count')
    expect(family(input, 'direct_acquisition').meta.suppliersRankedBy).toBe('value')
  })

  it('maps server answerability directly to DataStatus', () => {
    expect(procurementDataStatus(meta('contract', 'served'))).toBe('live')
    expect(procurementDataStatus(meta('contract', 'degraded'))).toBe('partial')
    expect(procurementDataStatus(meta('contract', 'abstained'))).toBe('unverified')
  })

  it('never uses floating point for money addition', () => {
    expect(addDecimalStrings('9007199254740993.10', '0.90')).toBe('9007199254740994.00')
  })
})
