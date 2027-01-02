import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { cn } from '@/lib/utils'
import { downloadSeries, type Loaded, type Row } from '../series'
import { formatDecimal } from './numbers'
import { formatPeriod } from './periods'

interface SeriesTableProps {
  readonly dataset: Loaded
  readonly row: Row
  readonly period: string | undefined
  /** What the series is, for the caption. */
  readonly label: string
}

/** Every period of the series, the latest first, with the source's own digits and flags. The file holds the same. */
export function SeriesTable({ dataset, row, period, label }: SeriesTableProps) {
  const { i18n } = useLingui()
  const flags = [...new Set(row.observations.flatMap(({ flag }) => [...flag.replace(/[\s,]/gu, '')]))].sort()
  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          disabled={row.observations.length === 0}
          onClick={() => downloadSeries(dataset, row)}
        >
          <Download className="size-4" aria-hidden="true" />
          <Trans>Descarcă seria CSV</Trans>
        </Button>
        {flags.length > 0 ? (
          <p className="min-w-0 flex-1 basis-64 text-xs text-muted-foreground">
            <Trans>Marcaje Eurostat:</Trans> {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}
          </p>
        ) : null}
      </div>
      <Table containerClassName="max-h-112" className="tabular-nums">
        <caption className="sr-only">{label}</caption>
        <TableHeader className="sticky top-0 z-10 bg-background">
          <TableRow>
            <TableHead scope="col">
              <Trans>Perioadă</Trans>
            </TableHead>
            <TableHead scope="col" className="text-right">
              <Trans>Valoare</Trans>
            </TableHead>
            <TableHead scope="col" className="w-1/4">
              <Trans>Marcaj</Trans>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...row.observations].reverse().map((point) => (
            <TableRow key={point.period} className={cn(point.period === period && 'bg-muted')}>
              <TableHead scope="row" className="h-auto py-2 font-normal whitespace-nowrap text-foreground">
                {formatPeriod(i18n, point.period)}
              </TableHead>
              <TableCell className="text-right whitespace-nowrap">
                {point.value === null ? (
                  <span className="text-muted-foreground">
                    <Trans>Lipsă</Trans>
                  </span>
                ) : (
                  formatDecimal(i18n, point.value)
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {point.flag ? (
                  <>
                    <span aria-hidden="true">{point.flag}</span>
                    <span className="sr-only">{flagLabel(point.flag)}</span>
                  </>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
