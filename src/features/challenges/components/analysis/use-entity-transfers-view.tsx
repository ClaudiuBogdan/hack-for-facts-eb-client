/**
 * The entity page's transfers choice (owner, 5 Dec 2026): the info card's report and transfers lines, and what the
 * summary cards show when the reader leaves transfers out. The figures come from the line items the breakdown
 * already shows; one read serves the other report's expenses (main creditors) and one the year before (the change
 * badge, only while transfers are left out). The balance always stays on the full figures.
 */
import { useMemo, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import type { EntityFinancialSummaryTrend } from '@/components/entities/EntityFinancialSummary'
import type { ExecutionLineItem } from '@/lib/api/entities'
import type { NormalizationOptions } from '@/lib/normalization'
import { makeSingleTimePeriod, type DateInput, type ExecutionGqlReportType, type ReportPeriodInput } from '@/schemas/reporting'
import { useEntityTransferFigures } from '../../hooks/use-entity-transfer-figures'
import { transferTotals, type TransferTotals } from './entity-transfers'
import { BalanceWholeNote, ReportTypeLine, TransfersDetail, TransfersLine, type MoneyFormat, type OtherReportExpenses } from './entity-transfers-lines'

type SummaryTrends = {
  readonly income?: EntityFinancialSummaryTrend
  readonly expenses?: EntityFinancialSummaryTrend
  readonly balance?: EntityFinancialSummaryTrend
}

export interface EntityTransfersViewInput {
  readonly entityCui: string
  /** Reads only for the main view, after hydration (nothing the server rendered may change before it). */
  readonly enabled: boolean
  readonly excluded: boolean
  readonly onExcludedChange: (excluded: boolean) => void
  /** The page's line items, or where they are: loading (or another period's), or unavailable (an error). */
  readonly lineItems: readonly ExecutionLineItem[] | 'loading' | 'unavailable'
  /** The cards show the requested period and settings (no older overview held): figures read for them may show. */
  readonly settled: boolean
  /** The cards' read for the requested period failed (an older overview may be kept): figures for it never come. */
  readonly overviewFailed: boolean
  readonly reportType: ExecutionGqlReportType
  /** The report the report line switches to; absent: no report line (not a main creditor, or the page forces one). */
  readonly otherReportType?: ExecutionGqlReportType
  readonly onReportTypeToggle: () => void
  readonly cityHall: boolean
  readonly reportPeriod: ReportPeriodInput
  /** The year of a whole past yearly period (the change badge compares it with the year before); `null` otherwise. */
  readonly year: number | null
  readonly periodLabel: string
  /** The line items' units, for the reads beside them. */
  readonly normalization: NormalizationOptions
  readonly money: MoneyFormat
  readonly overview: { readonly totalIncome?: number | null; readonly totalExpenses?: number | null; readonly budgetBalance?: number | null }
  readonly trends: SummaryTrends
}

type Totals = TransferTotals | 'loading' | 'unavailable'

/** No expense rows at all (an empty answer for these units or this year) is not knowing, never „no transfers". */
const toTotals = (lineItems: EntityTransfersViewInput['lineItems']): Totals => {
  if (typeof lineItems === 'string') return lineItems
  const totals = transferTotals(lineItems)
  return lineItems.some(row => row.account_category === 'ch') ? totals : 'unavailable'
}

export function useEntityTransfersView(input: EntityTransfersViewInput) {
  const { lineItems, excluded, money, overview } = input
  const totals = useMemo(() => toTotals(lineItems), [lineItems])
  const known = typeof totals === 'string' ? null : totals

  const other = useEntityTransferFigures({
    cuis: [input.entityCui],
    reportType: input.otherReportType ?? input.reportType,
    reportPeriod: input.reportPeriod,
    normalization: input.normalization,
    enabled: input.enabled && input.otherReportType !== undefined,
  })
  const previousYear = input.year === null ? null : input.year - 1
  const previous = useEntityTransferFigures({
    cuis: [input.entityCui],
    reportType: input.reportType,
    // Not a whole past year: no badge to compare and no read (the page's own period only fills the key).
    reportPeriod: previousYear === null ? input.reportPeriod : makeSingleTimePeriod('YEAR', `${previousYear}` as DateInput),
    normalization: input.normalization,
    enabled: input.enabled && excluded && previousYear !== null,
  })

  // The figure the switch will show: the other report, without its transfers while they are left out.
  const otherExpenses: OtherReportExpenses = input.overviewFailed
    ? { kind: 'unknown' }
    : !input.settled || other.kind === 'loading'
    ? { kind: 'loading' }
    : other.kind === 'ready'
      ? { kind: 'ready', value: excluded ? other.totals.expenses - other.totals.expenseTransfers : other.totals.expenses }
      : { kind: 'unknown' }

  const reportLine: ReactNode = input.otherReportType ? (
    <ReportTypeLine
      cityHall={input.cityHall}
      detailed={input.reportType === 'DETAILED'}
      otherExpenses={otherExpenses}
      onSelect={input.onReportTypeToggle}
      money={money}
    />
  ) : undefined

  const transfersLine = totals === 'unavailable' && !excluded ? null : (
    <TransfersLine totals={totals} excluded={excluded} onExcludedChange={input.onExcludedChange} periodLabel={input.periodLabel} money={money} />
  )
  const balance = overview.budgetBalance ?? null
  // Transfers come off expenses alone: the balance a reader would get from that, said once, never shown as the balance.
  const filtered = balance === null || known === null ? null : money(balance + known.expenseTransfers)
  const whole = balance === null ? null : money(balance)
  const transfersDetail = known && known.expenseTransfers > 0
    ? <TransfersDetail totals={known} filtered={filtered} whole={whole} money={money} />
    : undefined

  // Whole figures unless transfers are left out and there is something to leave out (or it is still being read).
  if (!excluded || totals === 'unavailable' || (known && known.expenseTransfers === 0)) {
    return { reportLine, transfersLine, transfersDetail, summary: null }
  }

  const totalExpenses = known && overview.totalExpenses != null ? overview.totalExpenses - known.expenseTransfers : overview.totalExpenses
  const prior = input.year !== null && previous.kind === 'ready' ? previous.totals : null
  return {
    reportLine,
    transfersLine,
    transfersDetail,
    summary: {
      totalIncome: overview.totalIncome,
      totalExpenses,
      pending: { expenses: known === null },
      notes: {
        income: known === null ? null : t`fără schimbare`,
        expenses: known === null ? null : t`fără transferuri`,
        balance: <BalanceWholeNote filtered={filtered} whole={whole} />,
      },
      // A change against the year before compares like with like: both without transfers, or no badge.
      trends: {
        income: input.trends.income,
        expenses: known && prior && totalExpenses != null
          ? { currentValue: totalExpenses, previousValue: prior.expenses - prior.expenseTransfers }
          : undefined,
        balance: input.trends.balance,
      },
    },
  }
}
