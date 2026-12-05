import { t } from '@lingui/core/macro'
import { DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES, DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES } from '@/lib/analytics-defaults'
import type { ExecutionLineItem } from '@/lib/api/entities'
import { formatNumber } from '@/lib/utils'

type TransferRow = Pick<ExecutionLineItem, 'account_category' | 'amount' | 'functionalClassification' | 'economicClassification'>

/** Money one public budget passes to another: expenses on economic 51.01/51.02, income on the transfer functional codes. */
export function isTransferRow(row: TransferRow): boolean {
  if (row.account_category === 'ch') {
    const code = row.economicClassification?.economic_code
    return code !== undefined && DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES.some(prefix => code.startsWith(prefix))
  }
  const code = row.functionalClassification?.functional_code
  return code !== undefined && DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES.some(prefix => code.startsWith(prefix))
}

export interface TransferTotals {
  readonly expenses: number
  readonly expenseTransfers: number
  /** 51.01: current transfers between public administration units. */
  readonly currentTransfers: number
  /** 51.02: capital transfers. */
  readonly capitalTransfers: number
  readonly income: number
  readonly incomeTransfers: number
}

/** Each side and its transfers, summed from the same rows the breakdown shows, in their units. */
export function transferTotals(rows: readonly TransferRow[]): TransferTotals {
  let expenses = 0, currentTransfers = 0, capitalTransfers = 0, income = 0, incomeTransfers = 0
  for (const row of rows) {
    const transfer = isTransferRow(row)
    if (row.account_category === 'ch') {
      expenses += row.amount
      if (transfer && row.economicClassification?.economic_code.startsWith('51.01')) currentTransfers += row.amount
      else if (transfer) capitalTransfers += row.amount
    } else {
      income += row.amount
      if (transfer) incomeTransfers += row.amount
    }
  }
  return { expenses, expenseTransfers: currentTransfers + capitalTransfers, currentTransfers, capitalTransfers, income, incomeTransfers }
}

export const withoutTransfers = <T extends TransferRow>(rows: readonly T[]): T[] => rows.filter(row => !isTransferRow(row))

/** „8,4%"; under a tenth of a percent „sub 0,1%" rather than a misleading „0%". */
export function shareOf(part: number, whole: number): string {
  if (whole <= 0) return '—'
  const percent = (part / whole) * 100
  if (part > 0 && percent < 0.1) return t`sub 0,1%`
  return `${formatNumber(Number(percent.toFixed(1)), 'standard')}%`
}
