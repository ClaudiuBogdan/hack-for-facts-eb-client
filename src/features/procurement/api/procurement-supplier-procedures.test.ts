import { describe, expect, it } from 'vitest'
import { yearPeriod, recentPeriod } from '../lib/profile-period.fixture'
import { mapSupplierProcedures, supplierProcedureFields } from './procurement-supplier-procedures'

describe('supplierProcedureFields', () => {
  it('asks one breakdown of contract awards alone, never framework agreements, for the profile’s own period', () => {
    expect(supplierProcedureFields('9813902', yearPeriod(2025))).toEqual([
      { alias: 'procedures', kind: 'breakdown', scope: { supplierCui: '9813902', grain: 'contract', recordKind: 'contract_award', year: 2025 }, args: 'dimension: procedureType, topN: 12, rankBy: count', withVerdict: true },
    ])
    // A period that stops at SEAP's cutoff goes by its months.
    expect(supplierProcedureFields('9813902', recentPeriod('2026-10'))[0]?.scope).toEqual({ supplierCui: '9813902', grain: 'contract', recordKind: 'contract_award', from: '2025-11', to: '2026-10' })
  })
})

describe('mapSupplierProcedures', () => {
  const bucket = (kind: string, key: string | null, recordCount: number) => ({ kind, key, displayName: key, recordCount, withValueCount: recordCount, valueSum: null, shareOfScope: null })

  it('lists the procedures with awards, and counts the rest together', () => {
    const mix = mapSupplierProcedures([{ rankedBy: 'count', buckets: [bucket('top', 'Licitatie deschisa', 5), bucket('top', 'Procedura simplificata', 0), bucket('other', null, 2)], meta: { answerability: 'answered' } }])
    expect(mix).toEqual({ served: true, rows: [{ key: 'Licitatie deschisa', count: 5 }], unlisted: 2, total: 7 })
  })

  it('reads an abstained answer, or none, as not served: unknown, never „none”', () => {
    expect(mapSupplierProcedures([{ rankedBy: 'count', buckets: [], meta: { answerability: 'abstained' } }]).served).toBe(false)
    expect(mapSupplierProcedures(undefined)).toEqual({ served: false, rows: [], unlisted: 0, total: 0 })
  })
})
