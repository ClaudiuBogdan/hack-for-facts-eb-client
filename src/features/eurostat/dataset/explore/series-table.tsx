import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { EU } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { downloadComparison, downloadSeries, type Loaded, type Row } from '../series'
import { codeName } from './codes'
import { ComparisonTable } from './comparison-table'
import { formatDecimal } from './numbers'
import { formatPeriod } from './periods'
import { GEO, isMember } from './read'

interface SeriesTableProps {
  readonly dataset: Loaded
  readonly row: Row
  readonly period: string | undefined
  /** What the series is, for the caption. */
  readonly label: string
  /** The same series in every place that has it, from the same version. Absent when places cannot be compared. */
  readonly rows?: readonly Row[] | null
  /** The place compared with the one shown. */
  readonly peer?: string
}

/** The series shown, its peer, the published EU-27 aggregate, then the other member states that have a series. */
function comparisonRows(row: Row, rows: readonly Row[], peer: string | undefined, locale: string): readonly Row[] {
  const geoOf = ({ dimensions }: Row) => dimensions[GEO]
  const nameOf = (item: Row) => codeName(GEO, geoOf(item), locale) ?? geoOf(item)
  const others = rows.filter((item) => geoOf(item) !== geoOf(row))
  const rest = others.filter((item) => geoOf(item) !== peer)
  return [
    row,
    ...others.filter((item) => geoOf(item) === peer),
    ...rest.filter((item) => geoOf(item) === EU),
    ...rest.filter((item) => isMember(geoOf(item))).sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale)),
  ]
}

/** The source's own digits and flags: the series beside other places when they can be compared, or on its own. */
export function SeriesTable({ dataset, row, period, label, rows, peer }: SeriesTableProps) {
  const { i18n } = useLingui()
  const series = rows ? comparisonRows(row, rows, peer, i18n.locale) : [row]
  const isComparison = series.length > 1
  const observations = series.flatMap((item) => item.observations)
  const flags = [...new Set(observations.flatMap(({ flag }) => [...flag.replace(/[\s,]/gu, '')]))].sort()
  const periods = [...new Set(observations.map((point) => point.period))].sort()
  const first = formatPeriod(i18n, periods[0] ?? '')
  const last = formatPeriod(i18n, periods[periods.length - 1] ?? '')

  return (
    <div className={cn(!isComparison && 'max-w-2xl')}>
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
        {isComparison ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-9"
            disabled={observations.length === 0}
            onClick={() => downloadComparison(dataset, series)}
          >
            <Download className="size-4" aria-hidden="true" />
            <Trans>Descarcă comparația CSV</Trans>
          </Button>
        ) : null}
        {isComparison || flags.length > 0 ? (
          <div className="min-w-0 flex-1 basis-64 space-y-0.5 text-xs text-muted-foreground">
            {isComparison && periods.length > 0 ? (
              <p className="tabular-nums">
                <Trans>
                  Comparația CSV are toate teritoriile din tabel, {first} – {last}, numai cu date publicate.
                </Trans>{' '}
                {rows && series.length < rows.length ? (
                  <Trans>Celelalte teritorii și agregate publicate nu sunt incluse.</Trans>
                ) : null}
              </p>
            ) : null}
            {flags.length > 0 ? (
              <p>
                <Trans>Marcaje Eurostat:</Trans> {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}
              </p>
            ) : null}
            {isComparison ? (
              <p>
                <Trans>— = fără valoare · celulă goală = perioada nu este în serie</Trans>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      {isComparison ? (
        <ComparisonTable rows={series} periods={periods} peer={peer} period={period} label={label} />
      ) : (
        <PeriodsTable row={row} period={period} label={label} />
      )}
    </div>
  )
}

/** Every period of one series, the latest first. */
function PeriodsTable({ row, period, label }: Pick<SeriesTableProps, 'row' | 'period' | 'label'>) {
  const { i18n } = useLingui()
  return (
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
  )
}
