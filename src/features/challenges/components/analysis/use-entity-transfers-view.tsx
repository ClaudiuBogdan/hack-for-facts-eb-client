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
import { transferTotals } from './entity-transfers'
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
  /** The page's line items; `undefined` while they load (or are another period's). */
  readonly lineItems: readonly ExecutionLineItem[] | undefined
  readonly reportType: ExecutionGqlReportType
  /** The report the report line switches to; absent: no report line (not a main creditor, or the page forces one). */
  readonly otherReportType?: ExecutionGqlReportType
  readonly onReportTypeToggle: () => void
  readonly cityHall: boolean
  readonly reportPeriod: ReportPeriodInput
  /** The year of a yearly period (the change badge compares it with the year before); `null` otherwise. */
  readonly year: number | null
  readonly periodLabel: string
  /** The line items' units, for the reads beside them. */
  readonly normalization: NormalizationOptions
  readonly money: MoneyFormat
  readonly overview: { readonly totalIncome?: number | null; readonly totalExpenses?: number | null; readonly budgetBalance?: number | null }
  readonly trends: SummaryTrends
}

export function useEntityTransfersView(input: EntityTransfersViewInput) {
  const { lineItems, excluded, money, overview } = input
  const totals = useMemo(() => (lineItems ? transferTotals(lineItems) : null), [lineItems])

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
    // Not a yearly period: no badge to compare, no read (the page's own period only fills the key).
    reportPeriod: previousYear === null ? input.reportPeriod : makeSingleTimePeriod('YEAR', `${previousYear}` as DateInput),
    normalization: input.normalization,
    enabled: input.enabled && excluded && previousYear !== null,
  })

  const otherExpenses: OtherReportExpenses = other.kind === 'ready'
    ? { kind: 'ready', value: other.totals.expenses }
    : other.kind === 'loading' ? { kind: 'loading' } : { kind: 'unknown' }

  const reportLine: ReactNode = input.otherReportType ? (
    <ReportTypeLine
      cityHall={input.cityHall}
      detailed={input.reportType === 'DETAILED'}
      otherExpenses={otherExpenses}
      onSelect={input.onReportTypeToggle}
      money={money}
    />
  ) : undefined

  const transfersLine = (
    <TransfersLine totals={totals} excluded={excluded} onExcludedChange={input.onExcludedChange} periodLabel={input.periodLabel} money={money} />
  )
  const balance = overview.budgetBalance ?? null
  const transfersDetail = totals && totals.expenseTransfers > 0 ? <TransfersDetail totals={totals} balance={balance} money={money} /> : undefined

  if (!excluded) return { reportLine, transfersLine, transfersDetail, summary: null }

  // Left out: expenses (and income, when its transfer codes hold money) without them; the balance whole, marked.
  const shown = (whole: number | null | undefined, transfers: number | undefined) =>
    whole == null || transfers === undefined ? whole : whole - transfers
  const incomeChanges = (totals?.incomeTransfers ?? 0) !== 0
  const prior = previous.kind === 'ready' ? previous.totals : null
  const trendOf = (current: number | null | undefined, before: number | null): EntityFinancialSummaryTrend | undefined =>
    before === null || current == null ? undefined : { currentValue: current, previousValue: before }
  const totalExpenses = shown(overview.totalExpenses, totals?.expenseTransfers)
  const totalIncome = incomeChanges ? shown(overview.totalIncome, totals?.incomeTransfers) : overview.totalIncome
  const filtered = balance === null || totals === null ? null : money(balance + totals.expenseTransfers - totals.incomeTransfers)

  return {
    reportLine,
    transfersLine,
    transfersDetail,
    summary: {
      totalIncome,
      totalExpenses,
      pending: { expenses: totals === null, income: false },
      notes: {
        income: totals === null ? null : incomeChanges ? t`fără transferuri` : t`fără schimbare`,
        expenses: totals === null ? null : totals.expenseTransfers > 0 ? t`fără transferuri` : t`fără schimbare`,
        balance: <BalanceWholeNote filtered={filtered} whole={balance === null ? null : money(balance)} />,
      },
      // A change against the year before compares like with like: both without transfers, or no badge.
      trends: {
        income: incomeChanges ? trendOf(totalIncome, prior && prior.income - prior.incomeTransfers) : input.trends.income,
        expenses: totals?.expenseTransfers === 0 ? input.trends.expenses : trendOf(totalExpenses, prior && prior.expenses - prior.expenseTransfers),
        balance: input.trends.balance,
      },
    },
  }
}
