import { expect, it } from 'vitest'
import { distributionRows } from './entity-budget-distribution-rows'

const row = (account_category: 'ch' | 'vn', economic: string, functional: string, expense_type?: 'dezvoltare' | 'functionare') => ({
  account_category,
  expense_type,
  functionalClassification: { functional_code: functional, functional_name: '' },
  economicClassification: { economic_code: economic, economic_name: '' },
  amount: 1,
})

const salaries = row('ch', '10.01.01', '65.02', 'functionare')
const transfer = row('ch', '51.01.01', '67.02', 'functionare')
const investment = row('ch', '71.01', '84.02', 'dezvoltare')
const tax = row('vn', '', '04.02.01')
const incomeTransfer = row('vn', '', '37.02.03')
const lineItems = [salaries, transfer, investment, tax, incomeTransfer]

it('keeps the chosen side and expense type, transfers included by default', () => {
  expect(distributionRows(lineItems, { treemapAccountCategory: 'ch' })).toEqual([salaries, transfer, investment])
  expect(distributionRows(lineItems, { treemapAccountCategory: 'ch', expenseType: 'functionare' })).toEqual([salaries, transfer])
  expect(distributionRows(lineItems, { treemapAccountCategory: 'vn', expenseType: 'functionare' })).toEqual([tax, incomeTransfer])
})

it('leaves the expense transfer rows out when the reader excludes transfers; income stays whole', () => {
  expect(distributionRows(lineItems, { treemapAccountCategory: 'ch', excludeTransfers: true })).toEqual([salaries, investment])
  expect(distributionRows(lineItems, { treemapAccountCategory: 'vn', excludeTransfers: true })).toEqual([tax, incomeTransfer])
})
