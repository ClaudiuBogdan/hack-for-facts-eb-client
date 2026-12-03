import { describe, expect, it } from 'vitest'

import { createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics'
import { getChartDocumentSchemas } from '@/schemas/chart-search'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'

import { effectiveTransferExclusion, isTransferExclusionOn, withTransferExclusion } from './transfer-exclusion'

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
      expect(isTransferExclusionOn(created.filter)).toBe(false)
    }
  })

  it('keeps the flag through chart parsing and the chart URL, for both series kinds', () => {
    const schemas = getChartDocumentSchemas()
    const chart = schemas.ChartSchema.parse({
      id: 'c1',
      title: 'Chart',
      config: { chartType: 'line' },
      series: [
        { id: 'a', type: 'line-items-aggregated-yearly', filter: { account_category: 'ch', exclude_transfers: true } },
        { id: 'b', type: 'commitments-analytics', filter: { report_type: 'DETAILED', exclude_transfers: true } },
      ],
    })
    const roundTrip = schemas.ChartSchema.parse(
      (parseAppSearch(stringifyAppSearch({ chart })) as { chart: unknown }).chart,
    )
    for (const parsed of [chart, roundTrip]) {
      expect(parsed.series.map((s) => (s as { filter: { exclude_transfers?: boolean } }).filter.exclude_transfers)).toEqual([true, true])
    }
  })

  it('the option is a flag that never touches the exclusion lists', () => {
    const filter = { account_category: 'ch', exclude: { economic_prefixes: ['51.01'] } }
    const on = withTransferExclusion(filter, true)
    expect(on).toEqual({ ...filter, exclude_transfers: true })
    expect(withTransferExclusion(on, false)).toEqual(filter)
  })

  it('execution requests: nothing by default; the flag adds the category prefixes to the user list', () => {
    expect(effectiveTransferExclusion({ account_category: 'ch' }, 'execution')).toEqual({ account_category: 'ch' })
    expect(effectiveTransferExclusion({ account_category: 'ch', exclude_transfers: false }, 'execution')).toEqual({ account_category: 'ch' })
    expect(
      effectiveTransferExclusion({ account_category: 'ch', exclude_transfers: true, exclude: { economic_prefixes: ['51.01', '20.30'], entity_cuis: ['1'] } }, 'execution'),
    ).toEqual({ account_category: 'ch', exclude: { economic_prefixes: ['51.01', '20.30', '51.02'], entity_cuis: ['1'] } })
    expect(effectiveTransferExclusion({ account_category: 'vn', exclude_transfers: true }, 'execution')).toEqual({
      account_category: 'vn',
      exclude: { functional_prefixes: ['36.02.05', '37.02.03', '37.02.04', '47.02.04'] },
    })
  })

  it('commitments requests send the flag only when on', () => {
    expect(effectiveTransferExclusion({ exclude_transfers: false }, 'commitments')).toEqual({})
    expect(effectiveTransferExclusion({ exclude_transfers: true }, 'commitments')).toEqual({ exclude_transfers: true })
  })

  it('a saved manual 51.01/51.02 pair is a plain exclusion, not the option', () => {
    const saved = { account_category: 'ch', exclude: { economic_prefixes: ['51.01', '51.02'] } }
    expect(isTransferExclusionOn(saved)).toBe(false)
    expect(effectiveTransferExclusion(saved, 'execution')).toEqual(saved)
  })
})
