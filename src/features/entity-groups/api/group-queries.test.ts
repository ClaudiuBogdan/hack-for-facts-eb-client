import { trendAt, valueAt } from '@/components/entities/period-trend'
import { describe, expect, it, vi } from 'vitest'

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
  parseGroupIdentities,
  splitMembers,
  toGroupMemberFigures,
  toLineItems,
  transferFigures,
  type GroupFilterBase,
  type GroupIdentity,
} from './group-queries'

const getChartAnalyticsMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: getChartAnalyticsMock }))

const PERIOD: ReportPeriodInput = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }
const BASE: GroupFilterBase = { cuis: ['4204038', '4267117'], reportType: 'DETAILED', measure: 'total' }

const row = (ec_c: string, amount: number): AggregatedNode => ({ fn_c: '65.02', fn_n: 'Învățământ', ec_c, ec_n: 'Cheltuieli', amount, count: 1 })

const identity = (cui: string): GroupIdentity => ({ cui, name: `Instituția ${cui}`, isUat: true, category: 'uat_sector', territorialSirutaCode: null, localityName: null, countyName: null })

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
    // Not a positive figure on either side: no population, even when the signs cancel.
    [-23_606_000_000, -11_113.15],
    [23_606_000_000, -11_113.15],
  ])('is null for %s ÷ %s', (total, perInhabitant) => {
    expect(combinedPopulation(total, perInhabitant)).toBeNull()
  })
})

describe('the population read', () => {
  const read = async (perCapita: Partial<AnalyticsSeries>) => {
    getChartAnalyticsMock.mockResolvedValueOnce([
      { ...series([['2025', 23_606_000_000]]), seriesId: 'total' },
      { ...series([['2025', 11_113.15]]), seriesId: 'per-capita', ...perCapita },
    ])
    const { queryFn } = groupPopulationQueryOptions(BASE, PERIOD)
    return (queryFn as unknown as (context: { readonly signal: AbortSignal }) => Promise<number | null>)({ signal: new AbortController().signal })
  }

  it('derives the population from two answered points', async () => {
    expect(Math.abs(((await read({})) ?? 0) - 2_124_150)).toBeLessThanOrEqual(1)
  })

  it('gives none when the API marks the per-inhabitant point missing, whatever number it carries', async () => {
    expect(await read({ missingPeriods: ['2025'] })).toBeNull()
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

describe('parseGroupIdentities', () => {
  const parseOne = (extra: Record<string, unknown>) =>
    parseGroupIdentities({
      referencePublicEntities: { edges: [{ node: { cui: '4485391', name: 'COMUNA FLORESTI', isUat: true, category: 'uat_commune', territorialSirutaCode: '57706', ...extra } }] },
    })[0]
  const IDENTITY = { cui: '4485391', name: 'COMUNA FLORESTI', isUat: true, category: 'uat_commune', territorialSirutaCode: '57706' }

  it('gives the locality and the county of the institution’s territory', () => {
    expect(parseOne({ territory: { name: 'FLOREȘTI', countyName: 'CLUJ' } })).toEqual({ ...IDENTITY, localityName: 'FLOREȘTI', countyName: 'CLUJ' })
  })

  it.each([
    ['no territory', {}],
    ['a null territory', { territory: null }],
    ['a territory without names', { territory: { name: null } }],
  ])('gives null for both with %s', (_, extra) => {
    expect(parseOne(extra)).toEqual({ ...IDENTITY, localityName: null, countyName: null })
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

  it('reads no value for a period the API marks missing', () => {
    expect(valueAt({ ...trend, missingPeriods: ['2025'] }, '2025')).toBeNull()
  })

  it('gives no change across a gap: the year before must have answered', () => {
    const gap = { ...series([['2023', 100], ['2025', 150]]), missingPeriods: ['2024'] }
    expect(trendAt(gap, '2025')).toBeUndefined()
    expect(trendAt(series([['2023', 100], ['2025', 150]]), '2025')).toBeUndefined()
  })

  it('compares a quarter or a month with the one just before it', () => {
    const quarters = { ...series([['2025-Q1', 10], ['2025-Q3', 30], ['2025-Q4', 40]]), missingPeriods: ['2025-Q2'] }
    expect(trendAt(quarters, '2025-Q4')).toEqual({ previousValue: 30, currentValue: 40 })
    expect(trendAt(quarters, '2025-Q3')).toBeUndefined()
    expect(trendAt(quarters, '2025-Q1')).toBeUndefined()
    const months = series([['2025-01', 1], ['2025-02', 2], ['2025-04', 4]])
    expect(trendAt(months, '2025-02')).toEqual({ previousValue: 1, currentValue: 2 })
    expect(trendAt(months, '2025-04')).toBeUndefined()
  })
})

describe('toGroupMemberFigures', () => {
  const node = (total: unknown) => ({ entity_cui: 4267117, population: 1_716_961, amount: 5, total_amount: total }) as unknown as Parameters<typeof toGroupMemberFigures>[0][number]

  it('keeps an unknown total unknown, never 0', () => {
    for (const total of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) expect(toGroupMemberFigures([node(total)])[0]?.totalAmount).toBeNull()
    expect(toGroupMemberFigures([node(0)])[0]?.totalAmount).toBe(0)
    expect(toGroupMemberFigures([node(1_250)])[0]?.totalAmount).toBe(1_250)
  })
})
