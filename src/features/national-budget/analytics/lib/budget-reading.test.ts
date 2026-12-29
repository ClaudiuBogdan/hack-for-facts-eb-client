import { describe, expect, it } from 'vitest'
import type { BudgetApprovedRecord, BudgetObservation } from '@/schemas/national-budget-api'
import { filterCount, parseAdvanced, resetFilters } from './analytics-state'
import { rowsForLawView } from './law-rows'
import { sourceLocator, sourceWindow } from './observation-source'

describe('reading the current budget view', () => {
  it('only resets fields controlled by the filter sheet', () => {
    const state = parseAdvanced({ perioada: '2019', dupa: 'timp', rand: 'expenditure.interest', buget: 'state_budget' })
    expect(filterCount(state)).toBe(1)
    const reset = { ...state, ...resetFilters(state) }
    expect(reset).toMatchObject({ perioada: '2019', rand: 'expenditure.interest', buget: null })
    expect(filterCount(reset)).toBe(0)
    const law = parseAdvanced({ tip: 'lege', an: 2020, fond: 'sanatate', rand: '6601' })
    expect(filterCount(law)).toBe(2)
    expect(resetFilters(law)).toMatchObject({ an: null, fond: 'stat', rand: null })
  })

  it('keeps printed totals, source order and authority titles without lower-level duplicates', () => {
    const line = (capitol: string, titlu: string, articol = '') => ({
      codes: { capitol, titlu, articol, grupa: null, subcapitol: '', paragraf: '', alineat: '' },
    }) as BudgetApprovedRecord
    const total = line('5001', '')
    const chapter = line('6501', '')
    const title = line('5001', '10')
    const rows = [total, title, line('5001', '10', '01'), chapter, line('6501', '10')]
    expect(rowsForLawView(rows, 'all')).toBe(rows)
    expect(rowsForLawView(rows, 'chapters')).toEqual([total, chapter])
    expect(rowsForLawView(rows, 'authority')).toEqual([total, title, chapter])
  })

  it('accepts a source cell only from one matching observation of the same original document', () => {
    const row = {
      month: '2025-12', input: 'BGC', section: 'EXPENDITURE', lineItem: 'cheltuieli totale',
      component: 'state_budget', measure: 'AMOUNT', periodRole: 'CURRENT', disposition: 'FACT',
      value: '12.30', unit: 'RON', sourceToken: '12,30', document: { sha256: 'abc', url: null }, locator: null,
    } as BudgetObservation
    const locator = { kind: 'cell', sheet: 'Sheet1', cell: 'C48', page: null, row: null, column: null }
    const result = { ...row, locator }
    expect(sourceWindow(row)).toMatchObject({ months: [row.month], components: ['state_budget'], lineItems: ['cheltuieli totale'] })
    expect(sourceWindow(result)).toBeNull()
    expect(sourceLocator(row, [result])).toEqual(locator)
    expect(sourceLocator(row, [result, result])).toBeNull()
    for (const change of [{ value: '13' }, { month: '2024-12' }, { component: 'other' }, { document: { sha256: 'def', url: null } }]) {
      expect(sourceLocator(row, [{ ...result, ...change }])).toBeNull()
    }
  })
})
