import { describe, expect, it } from 'vitest'

import { createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics'
import { getChartDocumentSchemas } from '@/schemas/chart-search'

import { isTransferExclusionOn, withTransferExclusion } from './transfer-exclusion'

describe('transfer exclusion option (BUD-1WE7: included by default)', () => {
  it('new chart and map series carry no transfer exclusion', () => {
    const schemas = getChartDocumentSchemas()
    const execution = schemas.SeriesConfigurationSchema.parse({ id: 'a', type: 'line-items-aggregated-yearly' })
    const commitments = schemas.CommitmentsSeriesConfigurationSchema.parse({ id: 'b', type: 'commitments-analytics' })
    expect(execution.filter.exclude).toBeUndefined()
    expect(commitments.filter.exclude).toBeUndefined()
    expect(commitments.filter.exclude_transfers).toBeUndefined()
    for (const type of ['line-items-aggregated-yearly', 'commitments-analytics'] as const) {
      const series = createDefaultAdvancedMapAnalyticsSeries(type) as { filter: Record<string, unknown> }
      expect(series.filter.exclude).toBeUndefined()
      expect(series.filter.exclude_transfers).toBeUndefined()
      expect(isTransferExclusionOn(series.filter, type === 'commitments-analytics' ? 'commitments' : 'execution')).toBe(false)
    }
  })

  it('turning the option on sends the explicit execution exclusion for expenses and income', () => {
    const expense = withTransferExclusion({ account_category: 'ch', exclude: { entity_cuis: ['1'] } }, 'execution', true)
    expect(expense.exclude).toEqual({ entity_cuis: ['1'], economic_prefixes: ['51.01', '51.02'] })
    expect(isTransferExclusionOn(expense, 'execution')).toBe(true)
    const income = withTransferExclusion<{ account_category: string; exclude?: Record<string, unknown> }>({ account_category: 'vn' }, 'execution', true)
    expect(income.exclude).toEqual({ functional_prefixes: ['36.02.05', '37.02.03', '37.02.04', '47.02.04'] })
  })

  it('turning it off removes only the transfer prefixes and keeps the user selection', () => {
    const filter = { account_category: 'ch', exclude: { economic_prefixes: ['51.01', '51.02', '20.30'] } }
    expect(isTransferExclusionOn(filter, 'execution')).toBe(true)
    expect(withTransferExclusion(filter, 'execution', false).exclude).toEqual({ economic_prefixes: ['20.30'] })
    expect(withTransferExclusion({ account_category: 'ch', exclude: { economic_prefixes: ['51.01', '51.02'] } }, 'execution', false)).toEqual({ account_category: 'ch' })
  })

  it('commitments use the explicit exclude_transfers flag', () => {
    expect(withTransferExclusion({ report_type: 'DETAILED' }, 'commitments', true)).toEqual({ report_type: 'DETAILED', exclude_transfers: true })
    expect(withTransferExclusion({ report_type: 'DETAILED', exclude_transfers: true }, 'commitments', false)).toEqual({ report_type: 'DETAILED' })
    expect(isTransferExclusionOn({ exclude_transfers: true }, 'commitments')).toBe(true)
  })
})
