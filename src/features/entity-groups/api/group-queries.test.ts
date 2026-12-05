import { describe, expect, it } from 'vitest'

import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import type { AnalyticsSeries } from '@/schemas/charts'
import { toReportTypeValue, type ReportPeriodInput } from '@/schemas/reporting'
import {
  combinedPopulation,
  groupBreakdownQueryOptions,
  groupFilter,
  groupIdentityQueryOptions,
  groupMemberAmountsQueryOptions,
  groupPopulationQueryOptions,
  groupSeriesQueryOptions,
  splitMembers,
  toLineItems,
  transferFigures,
  trendAt,
  valueAt,
  type GroupFilterBase,
  type GroupIdentity,
} from './group-queries'

const PERIOD: ReportPeriodInput = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }
const BASE: GroupFilterBase = { cuis: ['4204038', '4267117'], reportType: 'DETAILED', measure: 'total' }

const row = (ec_c: string, amount: number): AggregatedNode => ({ fn_c: '65.02', fn_n: 'Învățământ', ec_c, ec_n: 'Cheltuieli', amount, count: 1 })

const identity = (cui: string): GroupIdentity => ({ cui, name: `Instituția ${cui}`, isUat: true, category: 'uat_sector', territorialSirutaCode: null })

const series = (points: readonly (readonly [string, number])[]): AnalyticsSeries => ({
  seriesId: 'expense',
  xAxis: { name: 'Period', type: 'STRING', unit: 'YEAR' },
  yAxis: { name: 'Amount', type: 'FLOAT', unit: 'RON' },
  data: points.map(([x, y]) => ({ x, y })),
})

describe('groupFilter', () => {
  it('always carries the report kind and the CUIs', () => {
    for (const reportType of ['PRINCIPAL_AGGREGATED', 'DETAILED'] as const) {
      const filter = groupFilter({ ...BASE, reportType }, 'ch', PERIOD)
      expect(filter.report_type).toBe(toReportTypeValue(reportType))
      expect(filter.entity_cuis).toEqual(['4204038', '4267117'])
      expect(filter.account_category).toBe('ch')
      expect(filter.report_period).toEqual(PERIOD)
    }
  })

  it('takes the normalization from the measure, or from the one given', () => {
    expect(groupFilter(BASE, 'vn', PERIOD).normalization).toBe('total')
    expect(groupFilter({ ...BASE, measure: 'per_capita' }, 'vn', PERIOD).normalization).toBe('per_capita')
    expect(groupFilter(BASE, 'ch', PERIOD, 'per_capita').normalization).toBe('per_capita')
  })
})

describe('combinedPopulation', () => {
  it('divides the total by the per-inhabitant figure, rounded', () => {
    expect(Math.abs((combinedPopulation(23_606_000_000, 11_113.15) ?? 0) - 2_124_150)).toBeLessThanOrEqual(1)
  })

  it.each([
    [null, 11_113.15],
    [23_606_000_000, null],
    [0, 11_113.15],
    [23_606_000_000, 0],
    [Number.NaN, 11_113.15],
    [23_606_000_000, Number.NaN],
    [Number.POSITIVE_INFINITY, 11_113.15],
    [23_606_000_000, Number.POSITIVE_INFINITY],
  ])('is null for %s ÷ %s', (total, perInhabitant) => {
    expect(combinedPopulation(total, perInhabitant)).toBeNull()
  })
})

describe('transferFigures', () => {
  it('counts the rows on 51.01 and 51.02 as transfers, not 51.03', () => {
    expect(transferFigures([row('51.01.01', 100), row('51.02.12', 20), row('51.03', 7), row('10.01.01', 3)])).toEqual({ transfers: 120, expenses: 130 })
  })
})

describe('toLineItems', () => {
  it('gives one item per row, each with its account category', () => {
    const items = toLineItems([row('20.01', 5), row('10.01.01', 3)], 'vn')
    expect(items).toHaveLength(2)
    expect(items.map((item) => item.account_category)).toEqual(['vn', 'vn'])
    expect(items.map((item) => item.amount)).toEqual([5, 3])
  })
})

describe('splitMembers', () => {
  it('keeps the address order and names the codes with no identity', () => {
    const { members, unknownCuis } = splitMembers([identity('4505359'), identity('4204038')], ['4204038', '4267117', '4505359'])
    expect(members.map((member) => member.cui)).toEqual(['4204038', '4505359'])
    expect(unknownCuis).toEqual(['4267117'])
  })
})

describe('the group size rule', () => {
  const cuisOf = (count: number) => Array.from({ length: count }, (_, index) => String(4_000_000 + index))
  const optionsFor = (cuis: readonly string[]) => {
    const base: GroupFilterBase = { ...BASE, cuis }
    return [
      () => groupIdentityQueryOptions(cuis),
      () => groupSeriesQueryOptions(base, PERIOD),
      () => groupPopulationQueryOptions(base, PERIOD),
      () => groupBreakdownQueryOptions(base, PERIOD, 'ch'),
      () => groupMemberAmountsQueryOptions(base, PERIOD),
    ]
  }

  it('builds every read for 100 CUIs', () => {
    for (const build of optionsFor(cuisOf(100))) expect(build).not.toThrow()
  })

  it('refuses 101 CUIs, and none, in every read', () => {
    for (const build of [...optionsFor(cuisOf(101)), ...optionsFor([])]) expect(build).toThrow(Error)
  })
})

describe('valueAt and trendAt', () => {
  const trend = series([
    ['2023', 1],
    ['2024', 2],
    ['2025', 4],
  ])

  it('reads a period, and null for one that did not answer', () => {
    expect(valueAt(trend, '2025')).toBe(4)
    expect(valueAt(trend, '2022')).toBeNull()
  })

  it('pairs a period with the one before, none for the first', () => {
    expect(trendAt(trend, '2025')).toEqual({ previousValue: 2, currentValue: 4 })
    expect(trendAt(trend, '2023')).toBeUndefined()
  })
})
