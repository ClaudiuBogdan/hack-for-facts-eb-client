import { describe, expect, it } from 'vitest'

import type { BudgetApprovedEdition, BudgetApprovedRecord } from '@/schemas/national-budget-api'
import { filterCount, parseAdvanced, usesPrintedAmounts, usesPrintedChapters } from './analytics-state'
import { rowsForLawView } from './law-rows'
import { printedAmount, printedAnnex, printedAuthorities } from './printed-annex'

const edition: BudgetApprovedEdition = {
  id: '2017:law_2017_as_published_in_monitorul_oficial',
  budgetYear: 2017,
  publication: 'law_2017_as_published_in_monitorul_oficial',
  slots: [{ measureYear: 2017 }, { measureYear: 2018 }],
  hasConflictingInterpretations: false,
}

function row(capitol: string, value: string | null, subcapitol = ''): BudgetApprovedRecord {
  return {
    codes: { capitol, subcapitol, paragraf: '  ', grupa: '', titlu: null, articol: '', alineat: '' },
    recordIndex: 1, annex: '1', authority: { code: '00', name: 'Total' },
    label: capitol, contextLabel: null, rowRole: 'DESCRIPTOR', creditType: null,
    document: { url: null, sha256: 'a'.repeat(64) },
    values: [
      { field: 'PROGRAM_2017', measureYear: 2017, measure: 'APPROVED', value, token: value },
      { field: 'ESTIMARI2018', measureYear: 2018, measure: 'FORECAST', value, token: value },
    ],
  }
}

describe('spending printed without a credit type', () => {
  it.each([
    ['stat', '01', '6501'], ['asigurari', '03', '6903'], ['somaj', '04', '6404'], ['sanatate', '05', '6605'],
  ] as const)('uses the %s total, not the overall total or the grants', (fund, suffix, chapter) => {
    const total = row('50' + suffix, '42')
    const item = row(chapter, '42')
    const revenue = row('0001', '46', suffix)
    const result = printedAnnex(edition, fund, rowsForLawView([
      row('0001', '5', '08'), revenue, row('5000', '47'), total, item, row(chapter, '42', '12'),
      row('99' + suffix, '4'), row('5008', '5'), row('6808', '5'),
    ], 'printed'))
    expect(result).toMatchObject({ total, chapters: [item], years: [2017, 2018], revenue })
    expect(printedAmount(result?.balance, 2017)).toBe('4')
  })

  it('rejects duplicate, incomplete, mixed-source or mismatched amounts and keeps printed zeros', () => {
    const total = row('5003', '3')
    const a = row('6803', '3')
    const b = row('6903', '0')
    const read = (...records: BudgetApprovedRecord[]) => printedAnnex(edition, 'asigurari', [total, ...records])
    expect(read(a, b)?.chapters).toHaveLength(2)
    expect(read(a, b, b)).toBeNull()
    expect(read(a, row('6903', null))).toBeNull()
    expect(read({ ...a, creditType: 'BUDGET_CREDITS' })).toBeNull()
    expect(read({ ...a, document: { ...a.document, sha256: 'b'.repeat(64) } })).toBeNull()
    expect(read(row('6803', '4'))).toBeNull()
    expect(read({ ...a, values: a.values.slice(0, 1) })?.years).toEqual([2017])
    expect(printedAnnex({ ...edition, hasConflictingInterpretations: true }, 'asigurari', [total, a])).toBeNull()
    expect(printedAnnex({ ...edition, id: '2017:other' }, 'asigurari', [total, a])).toBeNull()
  })

  it('requires a complete set of distinct authorities matching the state and its forecasts', () => {
    const state = printedAnnex(edition, 'stat', [row('5001', '62'), row('6501', '62')])
    const rows = Array.from({ length: 62 }, (_, i) => ({
      ...row('5001', '1'), authority: { code: String(i + 1), name: 'Agency ' + String(i + 1) },
    }))
    const check = (first: BudgetApprovedRecord) => printedAuthorities(edition, state, [first, ...rows.slice(1)])
    const first = rows[0]!
    expect(check(first)?.authorities).toEqual(rows)
    expect(printedAuthorities(edition, state, rows.slice(1))).toBeNull()
    expect(check(rows[1]!)).toBeNull()
    expect(check({ ...first, authority: { ...first.authority, code: '999' } })).toBeNull()
    expect(check({ ...first, codes: { ...first.codes, grupa: '10' } })).toBeNull()
    expect(check({ ...first, creditType: 'BUDGET_CREDITS' })).toBeNull()
    expect(check({ ...first, values: [first.values[0]!, { ...first.values[1]!, value: '2' }] })).toBeNull()
  })

  it.each(['ministere', 'lege'])('ignores inapplicable credit filters in the older %s view only', (tip) => {
    const state = parseAdvanced({ tip, an: 2017, credite: 'angajament' })
    expect(usesPrintedAmounts(state)).toBe(true)
    expect(filterCount(state)).toBe(1)
    expect(usesPrintedAmounts({ ...state, an: 2018 })).toBe(false)
    expect(filterCount({ ...state, an: 2018 })).toBe(2)
  })

  it('reserves the separate view for the two law years and ignores an inapplicable credit filter', () => {
    const state = parseAdvanced({ tip: 'lege', dupa: 'capitole', an: 2016, credite: 'angajament' })
    expect(usesPrintedChapters(state)).toBe(true)
    expect(filterCount(state)).toBe(1)
    expect(usesPrintedChapters({ ...state, an: 2017 })).toBe(true)
    expect(usesPrintedChapters({ ...state, an: 2018 })).toBe(false)
    expect(usesPrintedChapters({ ...state, linie: 'venituri' })).toBe(false)
    expect(usesPrintedChapters({ ...state, dupa: 'legi' })).toBe(false)
  })
})
