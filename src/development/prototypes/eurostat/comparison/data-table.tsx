import { useEffect, useRef } from 'react'
import { Trans } from '@lingui/react/macro'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EU, MEMBERS, getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, differenceOf, differenceUnitShort, signedNumber } from '../chart/math'
import { CsvButton } from '../explorer.source'
import { countryName, flagLabel, formatDay, formatValue, type Metric } from '../labels'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly metric: Metric
  /** The selected year: its column is marked and brought into view. */
  readonly year: number
  /** The values come from a refresh, not from the saved copy; the file says which. */
  readonly isLive: boolean
}

const NAME =
  'sticky left-0 z-10 h-auto whitespace-nowrap bg-background py-2 pr-4 text-foreground after:pointer-events-none after:absolute after:inset-y-0 after:-right-4 after:w-4 after:bg-linear-to-r after:from-background after:to-transparent'

/** Everything the graphic draws, as numbers: Romania, the peer and their difference first, then every other state. */
export function DataTable({ series, peer, metric, year, isLive }: Props) {
  const names = useRef<HTMLTableCellElement>(null)
  const selected = useRef<HTMLTableCellElement>(null)
  // Centres the year in the room beside the fixed names. Only the table moves, and only sideways.
  useEffect(() => {
    const cell = selected.current
    const scroller = cell?.closest('table')?.parentElement
    if (!cell || !scroller || !names.current) return
    const taken = names.current.offsetWidth
    scroller.scrollLeft = cell.offsetLeft - taken - (scroller.clientWidth - taken - cell.offsetWidth) / 2
  }, [year, metric.id])

  const years = getYears(series)
  const retrieved = formatDay(series.retrieved)
  const rest = [...MEMBERS]
    .filter((geo) => geo !== HOME && geo !== peer)
    .sort((a, b) => countryName(a).localeCompare(countryName(b), 'ro'))
  const others = peer === EU ? rest : [EU, ...rest]
  const flags = [
    ...new Set(
      series.observations.flatMap(({ value, flag }) =>
        value === null ? [] : [...flag.replace(/[\s,]/gu, '')]
      )
    ),
  ].sort()

  const row = (geo: string) => (
    <TableRow key={geo}>
      <TableHead scope="row" className={cn(NAME, geo === HOME && 'font-semibold text-primary')}>
        {countryName(geo)}
      </TableHead>
      {years.map((item) => (
        <TableCell
          key={item}
          className={cn(
            'whitespace-nowrap text-right',
            geo === HOME && 'font-semibold',
            item === year && 'bg-muted'
          )}
        >
          <Value point={getPoint(series, geo, item)} metric={metric} />
        </TableCell>
      ))}
    </TableRow>
  )

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <CsvButton metric={metric} series={series} isLive={isLive} />
        {/* What the table and the file both hold. */}
        <div className="min-w-0 flex-1 basis-64 space-y-0.5 text-xs tabular-nums text-muted-foreground">
          <p>
            {metric.unit} · {years[0]}–{years[years.length - 1]} ·{' '}
            <Trans>România, celelalte state UE și agregatul UE-27</Trans> ·{' '}
            {isLive ? <Trans>preluat la {retrieved}</Trans> : <Trans>copie din {retrieved}</Trans>}
          </p>
          {flags.length > 0 ? (
            <p>
              <Trans>Marcaje Eurostat:</Trans>{' '}
              {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}
            </p>
          ) : null}
        </div>
      </div>
      <Table className="tabular-nums">
        <caption className="sr-only">
          {metric.title}, {metric.unit}
        </caption>
        <TableHeader>
          <TableRow>
            <TableHead ref={names} scope="col" className={NAME}>
              <Trans>Țara</Trans>
            </TableHead>
            {years.map((item) => (
              <TableHead
                key={item}
                ref={item === year ? selected : undefined}
                scope="col"
                aria-current={item === year ? 'true' : undefined}
                className={cn('text-right', item === year && 'bg-muted font-semibold text-foreground')}
              >
                {item}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {row(HOME)}
          {row(peer)}
          <TableRow className="border-b-2">
            <TableHead scope="row" className={NAME}>
              <Trans>Diferență</Trans>, {differenceUnitShort(metric.id)}
            </TableHead>
            {years.map((item) => {
              const difference = differenceOf(series, peer, item)
              return (
                <TableCell
                  key={item}
                  className={cn('whitespace-nowrap text-right', item === year && 'bg-muted')}
                >
                  {difference === null ? <Missing /> : signedNumber(difference)}
                </TableCell>
              )
            })}
          </TableRow>
          {others.map(row)}
        </TableBody>
      </Table>
    </>
  )
}

function Missing() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">
        <Trans>fără valoare</Trans>
      </span>
    </>
  )
}

function Value({ point, metric }: { readonly point: Observation; readonly metric: Metric }) {
  if (point.value === null) return <Missing />
  return (
    <>
      {formatValue(point.value, metric.id)}
      {point.flag ? (
        <span className="text-xs font-normal text-muted-foreground">
          <span aria-hidden="true"> {point.flag}</span>
          <span className="sr-only">, {flagLabel(point.flag)}</span>
        </span>
      ) : null}
    </>
  )
}
