import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import type { BudgetNationalCatalog } from '@/schemas/national-budget-api'
import { LINE_SETS, yearLineQueries } from '../../home/hooks/use-home-data'
import { SAFE_SPENDING_ITEM, viewOfYear } from '../../home/lib/home-data'
import { budgetWindow } from '../hooks/use-budget-lines'
import { comparisonInput, historyMonths, visibleEditionIds, windowInput, yearsInput } from './analytics-data'
import { execPeriodOf } from './analytics-view'

const catalog = {
  snapshots: { execution: 'e1', approved: 'a1' },
  execution: {
    coverage: { firstMonth: '2006-01', lastMonth: '2026-10', missingMonths: [] },
    seriesItems: [{ itemId: SAFE_SPENDING_ITEM }, { itemId: 'mfin.bgc.expenditure.interest' }],
  },
} as unknown as BudgetNationalCatalog

describe('execution reading windows', () => {
  it('uses only three non-overlapping grids for all complete years', () => {
    const client = new QueryClient()
    const inputs = (year: number) => Object.values(LINE_SETS)
      .flatMap((ids) => yearLineQueries(client, catalog, viewOfYear(catalog, year), ids))
      .map((option) => option.queryKey[3])
    const distinct = new Map(inputs(2018).map((input) => [JSON.stringify(input), input]))
    expect(distinct.size).toBe(3)
    const groups = [...distinct.values()].map(({ itemIds }) => itemIds)
    expect(groups.every((ids) => ids.length <= 12)).toBe(true)
    const wanted = new Set(Object.values(LINE_SETS).flat())
    expect(new Set(groups.flat())).toEqual(wanted)
    expect(groups.flat()).toHaveLength(wanted.size)
    expect(inputs(2018)).toEqual(inputs(2025))
    expect(inputs(2026)[0]).toMatchObject({ basis: 'YTD', period: { dates: ['2025-10', '2026-10'] } })
  })

  it('anchors old monthly and quarterly history in the selected year and respects the last bulletin', () => {
    const months = historyMonths(catalog, '2017-Q1')
    expect(months).toHaveLength(36)
    expect(months[0]).toBe('2015-01')
    expect(budgetWindow(catalog, 'luna', '2017').months).toEqual(months)
    expect(historyMonths(catalog, '2006')).toHaveLength(12)
    expect(historyMonths(catalog, null)).toContain('2026-10')
    expect(historyMonths(catalog, '2030')).not.toContain('2026-11')
    expect(windowInput(catalog, ['a'], { pas: 'trimestru', cumulat: false, perioada: '2017' }).period)
      .toEqual({ type: 'QUARTER', interval: { start: '2010-Q1', end: '2017-Q4' } })
  })

  it('shares the annual data but compares a month or quarter to the same period', () => {
    const input = (perioada: string) => comparisonInput(catalog, ['a'], execPeriodOf({ perioada, cumulat: true }, catalog.execution.coverage))
    expect(input('2019')).toEqual(yearsInput(catalog, ['a']))
    expect(input('2019-Q2')).toMatchObject({ basis: 'PERIOD_DIFFERENCE', period: { dates: ['2018-Q2', '2019-Q2'] } })
    expect(input('2026-08')).toMatchObject({ basis: 'YTD', period: { dates: ['2025-08', '2026-08'] } })
    expect(visibleEditionIds([{ id: '2019:law', budgetYear: 2019 }])).toEqual(['2019:law'])
    expect(visibleEditionIds([{ id: '2019:a', budgetYear: 2019 }, { id: '2019:b', budgetYear: 2019 }])).toBeUndefined()
    expect(visibleEditionIds([])).toBeUndefined()
    expect(visibleEditionIds(Array.from({ length: 21 }, (_, i) => ({ id: String(i), budgetYear: i })))).toBeUndefined()
  })
})
