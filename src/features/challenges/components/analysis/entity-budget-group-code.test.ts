import { expect, it } from 'vitest'
import { countBudgetGroups } from './entity-budget-group-code'

it('reserves one slot per visible grouping key without relying on names', () => {
  const expenses = ['65.02.01', '65.02.02', '66.01.01'].map(code => ({
    account_category: 'ch' as const,
    functionalClassification: { functional_code: code, functional_name: '' },
    economicClassification: { economic_code: '10.01', economic_name: '' },
  }))
  expect(countBudgetGroups([...expenses, expenses[0]], 'fn', 'chapter')).toBe(2)
  expect(countBudgetGroups(expenses, 'fn', 'subchapter')).toBe(2)
  expect(countBudgetGroups(expenses, 'fn', 'paragraph')).toBe(3)
  expect(countBudgetGroups(expenses, 'ec', 'chapter')).toBe(1)
  expect(countBudgetGroups([{ ...expenses[0], account_category: 'vn' }], 'ec', 'chapter')).toBe(0)
  expect(countBudgetGroups([{ account_category: 'ch' }], 'fn', 'chapter')).toBe(0)
  expect(countBudgetGroups([], 'fn', 'chapter')).toBe(0)
})
