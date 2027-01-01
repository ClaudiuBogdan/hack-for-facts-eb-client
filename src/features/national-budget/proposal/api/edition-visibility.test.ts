import { describe, expect, it } from 'vitest'
import type { BudgetNationalCatalog } from '@/schemas/national-budget-api'
import { lawCatalog } from '../../analytics/hooks/use-national-budget-analytics'
import { budgetEdition } from './edition-2027'

describe('the December proposal appears separately from enacted budgets', () => {
  it('distinguishes releases in the same year without copying a different snapshot', () => {
    const ids = [
      '2025:law',
      budgetEdition('https://api.transparenta.eu').editionId,
      budgetEdition('https://dev-api.transparenta.eu').editionId,
      '2027:law',
    ]
    const catalog = {
      approved: { editions: ids.map((id) => ({ id, budgetYear: Number(id.slice(0, 4)) })) },
      snapshots: { approved: 'test', execution: 'test' },
    } as BudgetNationalCatalog
    const view = lawCatalog(catalog)
    expect(view.approved.editions.map((row) => row.id)).toEqual(['2025:law', '2027:law'])
    expect(view.snapshots).toBe(catalog.snapshots)
    expect(catalog.approved.editions).toHaveLength(4)
    expect(lawCatalog(view)).toBe(view)
  })
})
