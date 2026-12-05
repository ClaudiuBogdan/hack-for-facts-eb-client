import { describe, expect, it } from 'vitest'
import { makeSingleTimePeriod } from '@/schemas/reporting'
import { toTransferTotals, transferFigureInputs } from './use-entity-transfer-figures'

const input = {
  cuis: ['4267117', '4505359'],
  reportType: 'PRINCIPAL_AGGREGATED' as const,
  reportPeriod: makeSingleTimePeriod('YEAR', '2025'),
  normalization: { normalization: 'total' as const, currency: 'EUR' as const, inflation_adjusted: true },
}
const series = (seriesId: string, ys: number[]) => ({ seriesId, data: ys.map((y, i) => ({ x: String(i), y })) })

describe('transferFigureInputs', () => {
  it('asks for every series with the CUIs, the report type, the period and the units', () => {
    const inputs = transferFigureInputs(input)
    expect(inputs.map(({ seriesId }) => seriesId)).toEqual(['expenses', 'currentTransfers', 'capitalTransfers', 'income', 'incomeTransfers'])
    for (const { filter } of inputs) {
      expect(filter).toMatchObject({ entity_cuis: ['4267117', '4505359'], report_type: 'Executie bugetara agregata la nivel de ordonator principal', normalization: 'total', currency: 'EUR', inflation_adjusted: true })
    }
    expect(inputs[1].filter).toMatchObject({ account_category: 'ch', economic_prefixes: ['51.01'] })
    expect(inputs[2].filter).toMatchObject({ account_category: 'ch', economic_prefixes: ['51.02'] })
    expect(inputs[4].filter).toMatchObject({ account_category: 'vn', functional_prefixes: ['36.02.05', '37.02.03', '37.02.04', '47.02.04'] })
  })
})

describe('toTransferTotals', () => {
  it('sums each series over the period', () => {
    expect(toTransferTotals([series('expenses', [6000, 4220.25]), series('currentTransfers', [644.25]), series('capitalTransfers', [209.25]), series('income', [10297.75]), series('incomeTransfers', [])])).toEqual({
      expenses: 10220.25, expenseTransfers: 853.5, currentTransfers: 644.25, capitalTransfers: 209.25, income: 10297.75, incomeTransfers: 0,
    })
  })

  it('is nothing, never zeros, when the period has no expenses at all', () => {
    expect(toTransferTotals([series('expenses', []), series('currentTransfers', [])])).toBeNull()
    expect(toTransferTotals([])).toBeNull()
  })
})
