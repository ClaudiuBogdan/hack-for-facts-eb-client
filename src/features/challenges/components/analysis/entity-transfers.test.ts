import { describe, expect, it } from 'vitest'
import { isTransferRow, transferTotals, withoutTransfers } from './entity-transfers'

const expense = (economic: string | null, amount: number) => ({
  account_category: 'ch' as const,
  functionalClassification: { functional_code: '67.02.03', functional_name: '' },
  economicClassification: economic === null ? null : { economic_code: economic, economic_name: '' },
  amount,
})
const income = (functional: string, amount: number) => ({
  account_category: 'vn' as const,
  functionalClassification: { functional_code: functional, functional_name: '' },
  economicClassification: null,
  amount,
})

describe('isTransferRow', () => {
  it('marks expenses on economic titles 51.01 and 51.02 and nothing else', () => {
    expect(isTransferRow(expense('51.01.01', 1))).toBe(true)
    expect(isTransferRow(expense('51.02.12', 1))).toBe(true)
    expect(isTransferRow(expense('51.03', 1))).toBe(false)
    expect(isTransferRow(expense('10.01.01', 1))).toBe(false)
    expect(isTransferRow(expense(null, 1))).toBe(false)
  })

  it('marks income on the transfer functional codes, never by an economic code', () => {
    expect(isTransferRow(income('37.02.03', 1))).toBe(true)
    expect(isTransferRow(income('36.02.05', 1))).toBe(true)
    expect(isTransferRow(income('47.02.04', 1))).toBe(true)
    expect(isTransferRow(income('04.02.01', 1))).toBe(false)
    expect(isTransferRow({ ...income('04.02.01', 1), economicClassification: { economic_code: '51.01', economic_name: '' } })).toBe(false)
  })
})

describe('transferTotals', () => {
  it('sums each side and its transfers from the same rows', () => {
    const rows = [expense('51.01.01', 644.26), expense('51.02.12', 209.29), expense('10.01.01', 100), income('37.02.03', 5), income('04.02.01', 50)]
    const totals = transferTotals(rows)
    expect(totals.expenses).toBeCloseTo(953.55)
    expect(totals.expenseTransfers).toBeCloseTo(853.55)
    expect(totals.currentTransfers).toBeCloseTo(644.26)
    expect(totals.capitalTransfers).toBeCloseTo(209.29)
    expect(totals.income).toBeCloseTo(55)
    expect(totals.incomeTransfers).toBeCloseTo(5)
  })

  it('is zero for an entity with no transfer rows', () => {
    expect(transferTotals([expense('10.01.01', 10.37)])).toEqual({ expenses: 10.37, expenseTransfers: 0, currentTransfers: 0, capitalTransfers: 0, income: 0, incomeTransfers: 0 })
    expect(transferTotals([])).toEqual({ expenses: 0, expenseTransfers: 0, currentTransfers: 0, capitalTransfers: 0, income: 0, incomeTransfers: 0 })
  })
})

describe('withoutTransfers', () => {
  it('drops transfer rows and keeps the rest in order', () => {
    const kept = expense('10.01.01', 1)
    const later = income('04.02.01', 2)
    expect(withoutTransfers([expense('51.01.01', 3), kept, income('37.02.03', 4), later])).toEqual([kept, later])
  })
})
