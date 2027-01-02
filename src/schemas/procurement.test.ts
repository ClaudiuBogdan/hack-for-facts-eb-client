import { describe, expect, it } from 'vitest'
import {
  decimalStringSchema,
  procurementAnswerMetaSchema,
  topPartyRowSchema,
} from './procurement'

const baseParty = { cui: null, name: null, displayName: null }

describe('procurement money/count string guards', () => {
  it('allows negative decimal strings', () => {
    expect(decimalStringSchema.parse('-50.00')).toBe('-50.00')
  })

  it('rejects malformed decimal strings instead of letting NaN through', () => {
    expect(() =>
      topPartyRowSchema.parse({
        authority: baseParty,
        supplier: null,
        grain: 'direct_acquisition',
        bucketKind: 'top',
        shareOfScope: null,
        flowCount: 'twelve',
        amountRonSum: null,
        amountPresentCount: '0',
        amountMissingCount: '0',
        firstFlowDate: null,
        lastFlowDate: null,
        evidenceRefsSample: [],
      }),
    ).toThrow()
  })

  it('accepts the server answerability contract without inventing coverage rates', () => {
    const meta = procurementAnswerMetaSchema.parse({
      answerability: 'abstained',
      reason: 'SPEND_COVERAGE_BELOW_GATE',
      policyKey: 'procurement.value',
      grain: 'contract',
      valueBasis: null,
      dateBasis: 'contract_date',
      population: 'canonical',
      buildId: '2',
      counts: { rows: '10', withValue: '4' },
      undatedInScope: null,
      provisional: false,
      caveats: [],
      canonicalScope: 'grain=contract',
    })
    expect(meta.answerability).toBe('abstained')
  })
})
