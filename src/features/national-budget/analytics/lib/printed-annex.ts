import type { BudgetApprovedEdition, BudgetApprovedRecord } from '@/schemas/national-budget-api'
import type { LawFund } from './analytics-state'
import { chapterLevel } from './law-rows'

// In the 2016 and 2017 XML files, the label and amount share one row.
// The last two digits identify the fund. 5000 is an overall total that can
// include the separate 08 grants. 99xx is a balance, never expenditure.
const totalCodes: Record<LawFund, string> = { stat: '5001', asigurari: '5003', somaj: '5004', sanatate: '5005' }

export function printedAmount(row: BudgetApprovedRecord | undefined, year: number) {
  const values = row?.values.filter((value) => value.measureYear === year)
  return values?.length === 1 ? values[0]!.value : null
}

function matchesTotal(total: BudgetApprovedRecord, chapters: readonly BudgetApprovedRecord[], year: number) {
  const expected = printedAmount(total, year)
  if (expected === null || !/^\d+$/u.test(expected)) return false
  let sum = 0n
  for (const chapter of chapters) {
    const value = printedAmount(chapter, year)
    if (value === null || !/^\d+$/u.test(value)) return false
    sum += BigInt(value)
  }
  return sum === BigInt(expected)
}

// The historical annex has one untyped 5001 total per principal authority.
// Check the complete set against the state synthesis, including its forecasts.
export function printedAuthorities(edition: BudgetApprovedEdition, state: ReturnType<typeof printedAnnex>, rows: readonly BudgetApprovedRecord[]) {
  if (!state || state.total.codes.capitol !== '5001') return null
  const year = edition.budgetYear
  const expected = year === 2016 ? 56 : year === 2017 ? 62 : null
  if (rows.length !== expected || new Set(rows.map((row) => row.authority.code)).size !== expected) return null
  if (rows.some((row) => row.codes.capitol !== '5001' || !chapterLevel(row.codes) || row.rowRole !== 'DESCRIPTOR' ||
    row.creditType !== null || row.authority.code === '999' || !row.authority.name.trim() ||
    row.document.sha256 !== rows[0]?.document.sha256)) return null
  if (state.years.some((y) => !reconciles(state.total, rows, year, y))) return null
  return { ...state, authorities: rows }
}

function reconciles(total: BudgetApprovedRecord, rows: readonly BudgetApprovedRecord[], year: number, column: number) {
  return [total, ...rows].every((row) => row.values.some((v) => v.measureYear === column &&
    (column === year ? v.measure === 'APPROVED' && v.field === `PROGRAM_${year}` : v.measure === 'FORECAST'))) &&
    matchesTotal(total, rows, column)
}

/** The printed total is the denominator. The sum only checks completeness. */
export function printedAnnex(edition: BudgetApprovedEdition, fund: LawFund, rows: readonly BudgetApprovedRecord[]) {
  const year = edition.budgetYear
  if (edition.hasConflictingInterpretations || (year !== 2016 && year !== 2017)) return null
  if (edition.id !== `${year}:law_${year}_as_published_in_monitorul_oficial`) return null
  if (rows.some((row) => row.rowRole !== 'DESCRIPTOR' || row.creditType !== null || row.document.sha256 !== rows[0]?.document.sha256)) return null
  const code = totalCodes[fund]
  const suffix = code.slice(-2)
  const top = rows.filter((row) => chapterLevel(row.codes))
  const chapters = top.filter(({ codes }) => /^(?:5[1-9]|[6-8]\d)\d{2}$/u.test(codes.capitol) && codes.capitol.endsWith(suffix))
  const totals = top.filter((row) => row.codes.capitol === code)
  const total = totals[0]
  if (!total || totals.length !== 1 || chapters.length === 0 || new Set(chapters.map((row) => row.codes.capitol)).size !== chapters.length) return null
  const validColumn = (y: number) => reconciles(total, chapters, year, y)
  if (!validColumn(year)) return null
  const forecasts = new Set(edition.slots.map((slot) => slot.measureYear).filter((y) => y > year && validColumn(y)))
  const years = [year, ...forecasts].sort((a, b) => a - b)
  const revenue = rows.find((row) => row.codes.capitol === '0001' && row.codes.subcapitol?.trim() === suffix)
  const balance = top.find((row) => row.codes.capitol === '99' + suffix)
  const grants = year === 2017 && fund !== 'stat' ? top.find((row) => row.codes.capitol === '5008') : undefined
  return { total, chapters, years, revenue, balance, grants }
}
