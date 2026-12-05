import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { NormalizationOptions } from '@/lib/normalization'
import { normalizeNormalizationOptions } from '@/lib/normalization'
import { formatNumber, getNormalizationUnit } from '@/lib/utils'
import type { AnalyticsSeries } from '@/schemas/charts'
import { isPartialYear as isPartialYearOf } from './partial-year'

type EntityFinancialTrendsTableProps = {
  readonly incomeTrend?: AnalyticsSeries | null
  readonly expenseTrend?: AnalyticsSeries | null
  readonly balanceTrend?: AnalyticsSeries | null
  readonly normalizationOptions: NormalizationOptions
  /** The API's CPI base year, for real values' unit (`EntityDetailsData.cpiBaseYear`). */
  readonly realBaseYear?: number | null
  /** Today, for the partial-year mark when the data does not say; injectable for tests. */
  readonly now?: Date
  /** The newest year with all twelve months loaded (`EntityDetailsData.latestCompleteYear`): later years are partial. */
  readonly latestCompleteYear?: number | null
}

/**
 * The financial evolution chart's data as a table: the same series the chart
 * draws (`EntityFinancialTrends`), in the HTML the server sends, so a reader
 * without JavaScript, a screen reader or an agent gets the figures, not an
 * empty chart frame (QA SEO-013). Collapsed at the foot of the chart's card, under
 * a divider; the unit is the chart's own. A year whose twelve months are not all loaded is marked partial,
 * as the chart marks it: its reports cover only the months published so far.
 */
export function EntityFinancialTrendsTable({ incomeTrend, expenseTrend, balanceTrend, normalizationOptions, realBaseYear, now = new Date(), latestCompleteYear }: EntityFinancialTrendsTableProps) {
  const summaryId = useId()
  const byPeriod = (series: AnalyticsSeries | null | undefined) => new Map((series?.data ?? []).map((point) => [point.x, point.y]))
  const income = byPeriod(incomeTrend)
  const expenses = byPeriod(expenseTrend)
  const balance = byPeriod(balanceTrend)
  // The chart's own axis: the periods with data and the ones it marks missing (a gap, never a jump).
  const missing = [...(incomeTrend?.missingPeriods ?? []), ...(expenseTrend?.missingPeriods ?? []), ...(balanceTrend?.missingPeriods ?? [])]
  const periods = [...new Set([...income.keys(), ...expenses.keys(), ...balance.keys(), ...missing])].sort()
  if (periods.length === 0) return null

  const normalized = normalizeNormalizationOptions(normalizationOptions)
  const unit = getNormalizationUnit({ normalization: normalized.normalization, currency: normalized.currency, show_period_growth: normalized.show_period_growth, inflation_adjusted: normalized.inflation_adjusted, real_base_year: realBaseYear })
  // The chart's own rule (`partial-year.ts`): a year row whose year is not over yet.
  const isPartialYear = (label: string) => isPartialYearOf(label, 'YEAR', now, latestCompleteYear)
  const periodLabel = (label: string) => (isPartialYear(label) ? t`${label} (parțial)` : label)
  // Whole lei (the chart rounds its labels too); a growth series keeps its two decimals.
  const value = (amount: number | undefined) =>
    amount === undefined ? '—' : formatNumber(unit === '%' ? Math.round(amount * 100) / 100 : Math.round(amount), 'standard')

  return (
    <details className="group mt-4 border-t border-border/60 pt-3 text-sm">
      <summary id={summaryId} className="cursor-pointer select-none font-medium text-foreground">{t`Vezi datele graficului`}</summary>
      {/* A narrow screen scrolls the table sideways: the scrolling box takes keyboard focus so its far columns are
          reachable, and is named by the summary. `!ml-0` undoes the global indent under <details> (index.css), so
          the table lines up with the card. */}
      <div role="region" aria-labelledby={summaryId} tabIndex={0} className="!ml-0 mt-3 overflow-x-auto rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Table containerClassName="overflow-visible">
        <TableCaption className="text-left">{t`Valori în ${unit}.`}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{t`Perioadă`}</TableHead>
            <TableHead scope="col" className="text-right">{t`Venituri`}</TableHead>
            <TableHead scope="col" className="text-right">{t`Cheltuieli`}</TableHead>
            <TableHead scope="col" className="text-right">{t`Venituri − cheltuieli`}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {periods.map((label) => (
            <TableRow key={label}>
              <TableHead scope="row" className="font-normal">{periodLabel(label)}</TableHead>
              <TableCell className="text-right tabular-nums">{value(income.get(label))}</TableCell>
              <TableCell className="text-right tabular-nums">{value(expenses.get(label))}</TableCell>
              <TableCell className="text-right tabular-nums">{value(balance.get(label))}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      </div>
    </details>
  )
}
