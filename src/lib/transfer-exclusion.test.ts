import { describe, expect, it } from 'vitest'

import { createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics'
import { getChartDocumentSchemas } from '@/schemas/chart-search'

import {
  isTransferExclusionOn,
  withAccountCategory,
  withTransferExclusion,
  type TransferSeriesShape,
} from './transfer-exclusion'

const series = (filter: TransferSeriesShape['filter'], added?: string[]): TransferSeriesShape => ({
  filter,
  ...(added ? { transferExclusionAdded: added } : {}),
})

describe('transfer exclusion option (BUD-1WE7: included by default)', () => {
  it('new chart and map series carry no transfer exclusion', () => {
    const schemas = getChartDocumentSchemas()
    const execution = schemas.SeriesConfigurationSchema.parse({ id: 'a', type: 'line-items-aggregated-yearly' })
    const commitments = schemas.CommitmentsSeriesConfigurationSchema.parse({ id: 'b', type: 'commitments-analytics' })
    expect(execution.filter.exclude).toBeUndefined()
    expect(commitments.filter.exclude).toBeUndefined()
    expect(commitments.filter.exclude_transfers).toBeUndefined()
    for (const type of ['line-items-aggregated-yearly', 'commitments-analytics'] as const) {
      const created = createDefaultAdvancedMapAnalyticsSeries(type) as { filter: Record<string, unknown> }
      expect(created.filter.exclude).toBeUndefined()
      expect(created.filter.exclude_transfers).toBeUndefined()
      expect(isTransferExclusionOn(created.filter, type === 'commitments-analytics' ? 'commitments' : 'execution')).toBe(false)
    }
  })

  it('turning the option on sends the explicit execution exclusion for expenses and income', () => {
    const expense = withTransferExclusion(series({ account_category: 'ch', exclude: { entity_cuis: ['1'] } }), 'execution', true)
    expect(expense.filter.exclude).toEqual({ entity_cuis: ['1'], economic_prefixes: ['51.01', '51.02'] })
    expect(isTransferExclusionOn(expense.filter, 'execution')).toBe(true)
    const income = withTransferExclusion(series({ account_category: 'vn' }), 'execution', true)
    expect(income.filter.exclude).toEqual({ functional_prefixes: ['36.02.05', '37.02.03', '37.02.04', '47.02.04'] })
  })

  it('keeps a manual prefix through an exclude/include round trip', () => {
    const manual = series({ account_category: 'ch', exclude: { economic_prefixes: ['51.01', '20.30'] } })
    const on = withTransferExclusion(manual, 'execution', true)
    expect(on.filter.exclude).toEqual({ economic_prefixes: ['51.01', '20.30', '51.02'] })
    expect(on.transferExclusionAdded).toEqual(['51.02'])
    const off = withTransferExclusion(on, 'execution', false)
    expect(off.filter.exclude).toEqual({ economic_prefixes: ['51.01', '20.30'] })
    expect(off.transferExclusionAdded).toBeUndefined()
  })

  it('moves an active exclusion when the category switches, in both directions', () => {
    const expense = withTransferExclusion(series({ account_category: 'ch', exclude: { economic_prefixes: ['20.30'] } }), 'execution', true)
    const income = withAccountCategory(expense, 'vn')
    expect(income.filter.exclude).toEqual({
      economic_prefixes: ['20.30'],
      functional_prefixes: ['36.02.05', '37.02.03', '37.02.04', '47.02.04'],
    })
    expect(isTransferExclusionOn(income.filter, 'execution')).toBe(true)
    const back = withAccountCategory(income, 'ch')
    expect(back.filter.exclude).toEqual({ economic_prefixes: ['20.30', '51.01', '51.02'] })
    expect(isTransferExclusionOn(back.filter, 'execution')).toBe(true)
    const inactive = withAccountCategory(series({ account_category: 'ch' }), 'vn')
    expect(inactive.filter).toEqual({ account_category: 'vn' })
  })

  it('reads an older saved execution series with the full set as excluded and clears it on Include', () => {
    const saved = series({ account_category: 'ch', exclude: { economic_prefixes: ['51.01', '51.02', '20.30'] } })
    expect(isTransferExclusionOn(saved.filter, 'execution')).toBe(true)
    expect(withTransferExclusion(saved, 'execution', false).filter.exclude).toEqual({ economic_prefixes: ['20.30'] })
  })

  it('commitments use exclude_transfers; an older saved 51.01/51.02 pair keeps its meaning until Include', () => {
    expect(withTransferExclusion(series({ report_type: 'DETAILED' }), 'commitments', true).filter).toEqual({
      report_type: 'DETAILED',
      exclude_transfers: true,
    })
    const saved = series({ report_type: 'DETAILED', exclude: { economic_prefixes: ['51.01', '51.02', '20.30'] } })
    expect(isTransferExclusionOn(saved.filter, 'commitments')).toBe(true)
    // Loading changes nothing: the request keeps the pair, as it was saved.
    expect(saved.filter.exclude).toEqual({ economic_prefixes: ['51.01', '51.02', '20.30'] })
    const included = withTransferExclusion(saved, 'commitments', false)
    expect(included.filter).toEqual({ report_type: 'DETAILED', exclude: { economic_prefixes: ['20.30'] } })
    expect(isTransferExclusionOn(included.filter, 'commitments')).toBe(false)
  })
})
