/**
 * The group page's transfers choice, as `use-entity-transfers-view.tsx` makes it for one institution (its rules, without
 * the report line, and with the group's figures read rather than summed from line items): the line above the key
 * figures, the detail for the sum note, and what the key-figure cards show while transfers are left out. One read for
 * the period, one for the year before only while they are left out (the change badge). The balance stays whole.
 */
import { useSyncExternalStore, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import type { EntityFinancialSummaryTrend } from '@/components/entities/EntityFinancialSummary'
import { BalanceWholeNote, TransfersDetail, TransfersLine } from '@/features/challenges/components/analysis/entity-transfers-lines'
import { useEntityTransferFigures } from '@/features/challenges/hooks/use-entity-transfer-figures'
import { normalizeNormalizationOptions, type NormalizationOptions } from '@/lib/normalization'
import { formatNumber, getNormalizationUnit } from '@/lib/utils'
import { makeSingleTimePeriod, type DateInput, type ReportPeriodInput } from '@/schemas/reporting'
import type { GroupReportType } from '../lib/group-search'

type SummaryTrends = {
  readonly income?: EntityFinancialSummaryTrend
  readonly expenses?: EntityFinancialSummaryTrend
  readonly balance?: EntityFinancialSummaryTrend
}

export type GroupTransfersInput = {
  /** The confirmed members' CUIs, as every group read. */
  readonly cuis: readonly string[]
  readonly reportType: GroupReportType
  readonly reportPeriod: ReportPeriodInput
  /** The year of a whole past yearly period (the change badge compares it with the year before); `null` otherwise. */
  readonly year: number | null
  readonly periodLabel: string
  readonly normalization: NormalizationOptions
  readonly excluded: boolean
  readonly onExcludedChange: (excluded: boolean) => void
  /** The key figures as the page reads them: income, expenses, and the balance on the full figures. */
  readonly overview: { readonly totalIncome: number | null; readonly totalExpenses: number | null; readonly budgetBalance: number | null }
  readonly trends: SummaryTrends | undefined
}

export type GroupTransfersSummary = {
  readonly totalExpenses: number | null
  readonly pending: { readonly expenses: boolean }
  readonly notes: { readonly income: ReactNode; readonly expenses: ReactNode; readonly balance: ReactNode }
  readonly trends: SummaryTrends
}

// React uses the server snapshot while it hydrates: nothing the server rendered changes before hydration ends.
const subscribe = () => () => {}
const onClient = () => true
const onServer = () => false

export function useGroupTransfers(input: GroupTransfersInput): {
  readonly transfersLine: ReactNode
  readonly transfersDetail: ReactNode
  /** What the key-figure cards change; `null`: the page's own figures, whole. */
  readonly summary: GroupTransfersSummary | null
  /** The breakdown leaves the transfer rows out: the reader's choice, unless the transfers read failed. */
  readonly leaveOutRows: boolean
} {
  const { excluded, overview } = input
  const hydrated = useSyncExternalStore(subscribe, onClient, onServer)
  // The key figures' unit, as the entity page builds it: „RON", „RON/locuitor".
  const units = normalizeNormalizationOptions(input.normalization)
  const unit = getNormalizationUnit({ normalization: units.normalization, currency: units.currency, inflation_adjusted: units.inflation_adjusted })
  const money = (value: number) => `${formatNumber(value, 'compact')} ${unit}`

  const figures = useEntityTransferFigures({ cuis: input.cuis, reportType: input.reportType, reportPeriod: input.reportPeriod, normalization: input.normalization, enabled: hydrated })
  const previousYear = input.year === null ? null : input.year - 1
  const previous = useEntityTransferFigures({
    cuis: input.cuis,
    reportType: input.reportType,
    // Not a whole past year: no badge to compare and no read (the page's own period only fills the key).
    reportPeriod: previousYear === null ? input.reportPeriod : makeSingleTimePeriod('YEAR', `${previousYear}` as DateInput),
    normalization: input.normalization,
    enabled: hydrated && excluded && previousYear !== null,
  })

  // An error, or no expenses reported for the period: not knowing, never „no transfers".
  const totals = figures.kind === 'ready' ? figures.totals : figures.kind === 'loading' ? 'loading' : 'unavailable'
  const known = typeof totals === 'string' ? null : totals

  const transfersLine = totals === 'unavailable' && !excluded ? null : (
    <TransfersLine totals={totals} excluded={excluded} onExcludedChange={input.onExcludedChange} periodLabel={input.periodLabel} money={money} />
  )
  const balance = overview.budgetBalance
  // Transfers come off expenses alone: the balance a reader would get from that, said once, never shown as the balance.
  const filtered = balance === null || known === null ? null : money(balance + known.expenseTransfers)
  const whole = balance === null ? null : money(balance)
  const transfersDetail = known && known.expenseTransfers > 0 ? <TransfersDetail totals={known} filtered={filtered} whole={whole} money={money} /> : undefined

  const leaveOutRows = excluded && totals !== 'unavailable'
  // Whole figures unless transfers are left out and there is something to leave out (or it is still being read).
  if (!leaveOutRows || (known && known.expenseTransfers === 0)) return { transfersLine, transfersDetail, summary: null, leaveOutRows }

  const totalExpenses = known && overview.totalExpenses !== null ? overview.totalExpenses - known.expenseTransfers : overview.totalExpenses
  const prior = input.year !== null && previous.kind === 'ready' ? previous.totals : null
  return {
    transfersLine,
    transfersDetail,
    leaveOutRows,
    summary: {
      totalExpenses,
      pending: { expenses: known === null },
      notes: {
        income: known === null ? null : t`fără schimbare`,
        expenses: known === null ? null : t`fără transferuri`,
        balance: <BalanceWholeNote filtered={filtered} whole={whole} />,
      },
      // A change against the year before compares like with like: both without transfers, or no badge.
      trends: {
        income: input.trends?.income,
        expenses: known && prior && totalExpenses !== null ? { currentValue: totalExpenses, previousValue: prior.expenses - prior.expenseTransfers } : undefined,
        balance: input.trends?.balance,
      },
    },
  }
}
