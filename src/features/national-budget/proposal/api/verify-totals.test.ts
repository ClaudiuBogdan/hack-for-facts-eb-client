import { describe, expect, it } from 'vitest'
import type { BudgetApprovedTotalCell } from '@/schemas/national-budget-api'
import { budgetEdition } from './edition-2027'
import { amounts, editionId } from './api-2027.json'
import { institutions, total } from './proposal'
import { reconcileTotals } from './verify-totals'
import reviewed from './budget.json'

function cell(authorityCode: string | null, value: number): BudgetApprovedTotalCell {
  return {
    edition: { id: editionId, budgetYear: 2027 },
    authorityCode,
    authority: null,
    creditType: 'BUDGET_CREDITS',
    fund: 'STATE_BUDGET',
    total: authorityCode === null ? 'EXPENDITURE_5001_STATE_BUDGET' : 'AUTHORITY_EXPENDITURE_5001',
    value: String(value),
    unit: 'RON',
    measureYear: 2027,
    measure: 'APPROVED',
    status: 'AVAILABLE',
    matchCount: 1,
    line: null,
    descriptor: null,
  }
}

const rows = institutions.map((line) => cell(line.code, line.valuesRon.draft27))
const national = cell(null, total.draft27)

describe('2027 budget API', () => {
  it('only accepts the matching environment’s edition, even with identical amounts', () => {
    const dev = budgetEdition('https://dev-api.transparenta.eu/')
    const prod = budgetEdition('https://api.transparenta.eu')
    expect(prod.editionId).toBe(editionId)
    expect(dev.editionId).not.toBe(editionId)
    expect(budgetEdition('https://dev-api.transparenta.eu.example.org')).toEqual(prod)
    const isolated = [national, ...rows].map((row) => ({ ...row, edition: { ...row.edition, id: dev.editionId } }))
    expect(reconcileTotals(isolated, dev.editionId)).toEqual({ institutions, total })
    expect(() => reconcileTotals(isolated, prod.editionId)).toThrow()
    expect(() => reconcileTotals([national, ...rows], dev.editionId)).toThrow()
  })

  it('pins all the allocations to their reviewed PDF figures, including absences', () => {
    const { functions, authorities, crosswalk, expenditureRon } = reviewed.stateBudget
    expect(amounts).toEqual({
      '/': expenditureRon.draft27,
      ...Object.fromEntries(authorities.map((row) => [row.code + '/', row.valuesRon.draft27])),
      ...Object.fromEntries(functions.map((row) => ['/' + row.code, row.valuesRon.draft27])),
      ...Object.fromEntries(crosswalk.map((row) => [row.authority + '/' + row.function, row.valuesRon.draft27])),
    })
  })

  it('matches on institution code, independent of order', () => {
    expect(reconcileTotals([...rows, national].reverse(), editionId)).toEqual({ institutions, total })
  })

  it('rejects partial, duplicate and compensating changes even when the national total matches', () => {
    expect(() => reconcileTotals(rows)).toThrow()
    expect(() => reconcileTotals([national, ...rows.slice(1)])).toThrow()
    expect(() => reconcileTotals([national, rows[1], ...rows.slice(1)])).toThrow()
    const changed = rows.map((row, i) => ({ ...row, value: String(Number(row.value) + (i === 0 ? 1000 : i === 1 ? -1000 : 0)) }))
    expect(() => reconcileTotals([national, ...changed])).toThrow()
  })

  it.each([
    { unit: 'THOUSAND_LEI' },
    { creditType: 'COMMITMENT_CREDITS' },
    { measure: 'FORECAST' },
    { measureYear: 2028 },
    { edition: { id: '2027:other', budgetYear: 2027 } },
    { value: null },
    { status: 'AMBIGUOUS' },
    { matchCount: 2 },
  ] satisfies Partial<BudgetApprovedTotalCell>[])('rejects a mismatched cell %o', (patch) => {
    expect(() => reconcileTotals([{ ...national, ...patch }, ...rows])).toThrow()
  })
})
