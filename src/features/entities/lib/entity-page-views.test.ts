import { describe, expect, it } from 'vitest'
import { canonicalEntityCui, isEntityBudgetView } from './entity-page-views'

describe('canonicalEntityCui', () => {
  it.each([
    ['4267117', '4267117'],
    ['RO4267117', '4267117'],
    ['ro 4267117', '4267117'],
    ['04267117', '4267117'],
    ['abc', null],
    ['1<b>', null],
    ['0000', null],
    ['12345678901', null],
  ])('%s → %s', (raw, expected) => {
    expect(canonicalEntityCui(raw)).toBe(expected)
  })
})

describe('isEntityBudgetView', () => {
  it('is the default view and its legacy names, not the other tabs', () => {
    expect(isEntityBudgetView(undefined)).toBe(true)
    expect(isEntityBudgetView('main-info')).toBe(true)
    expect(isEntityBudgetView('expense-trends')).toBe(true)
    expect(isEntityBudgetView('contracts')).toBe(false)
    expect(isEntityBudgetView('ins')).toBe(false)
  })
})
