import type { BudgetObservation } from '@/schemas/national-budget-api'
import type { ObservationsInput } from '../api/national-budget-api'

/** History queries may have the original document but no cell. Ask for
 * that one release only when the reader opens the source. */
export function sourceWindow(row: BudgetObservation): ObservationsInput | null {
  if (row.locator || !row.section || !row.component || !row.lineItem || row.periodRole !== 'CURRENT' || row.measure !== 'AMOUNT') return null
  return {
    months: [row.month],
    inputs: [row.input],
    components: [row.component],
    sections: [row.section],
    lineItems: [row.lineItem],
    measures: ['AMOUNT'],
  }
}

export function sourceLocator(row: BudgetObservation, details: readonly BudgetObservation[]) {
  if (row.locator) return row.locator
  const matching = details.filter((value) =>
    value.month === row.month && value.input === row.input && value.section === row.section &&
    value.component === row.component && value.lineItem === row.lineItem && value.measure === row.measure &&
    value.periodRole === row.periodRole && value.referenceYear === row.referenceYear &&
    value.disposition === row.disposition && value.unit === row.unit && value.value === row.value &&
    value.sourceToken === row.sourceToken && value.document.sha256 === row.document.sha256 &&
    value.reportPeriod?.start === row.reportPeriod?.start && value.reportPeriod?.end === row.reportPeriod?.end,
  )
  return matching.length === 1 ? matching[0]!.locator : null
}
