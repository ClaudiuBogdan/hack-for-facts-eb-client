import { t } from '@lingui/core/macro'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { moneyCell } from '../../lib/company-profile-format'
import type { CompanyProfileModel } from '../../lib/company-profile-model'
import { flowLabel } from '../../lib/company-profile-text'

/**
 * The public-money chart's data as a table, collapsed under it (contract C6, CSEO-012): the same years and sums the
 * bars draw, in the server's HTML, so a reader without JavaScript or an agent reads them too. A year with no payment
 * of a kind is a dash, as it has no bar; the current year is marked partial. PNRR commitments stay out, as they stay
 * out of the bars: an obligation, not a payment.
 */
export function CompanyMoneyTable({ money }: { readonly money: CompanyProfileModel['money'] }) {
  const cell = (value: number) => (value ? moneyCell(value) : '—')
  return (
    <details className="group mt-4 rounded-lg border border-border/60 px-4 py-3 text-sm">
      <summary className="cursor-pointer select-none font-medium text-foreground">{t`Vezi datele graficului`}</summary>
      <Table className="mt-3">
        <TableCaption className="text-left">{t`Valori publicate ale înregistrărilor, în lei.`}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{t`An`}</TableHead>
            <TableHead scope="col" className="text-right">
              {flowLabel('procurement_contract')}
            </TableHead>
            <TableHead scope="col" className="text-right">
              {flowLabel('direct_acquisition')}
            </TableHead>
            <TableHead scope="col" className="text-right">{t`PNRR și buget`}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {money.byYear.map((year) => (
            <TableRow key={year.year}>
              <TableHead scope="row" className="font-normal">
                {year.year === money.openYear ? t`${year.year} (parțial)` : String(year.year)}
              </TableHead>
              <TableCell className="text-right tabular-nums">{cell(year.contracts)}</TableCell>
              <TableCell className="text-right tabular-nums">{cell(year.direct)}</TableCell>
              <TableCell className="text-right tabular-nums">{cell(year.other)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </details>
  )
}
