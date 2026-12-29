import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EU, MEMBERS, getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME, differenceOf, differenceUnitShort, signedNumber } from '../chart/math'
import { countryName, flagLabel, formatValue, type Metric } from '../labels'

type Props = {
  readonly series: Series
  readonly peer: string
  readonly metric: Metric
}

const NAME = 'sticky left-0 z-10 h-auto whitespace-nowrap bg-background py-2 pr-4 text-foreground'

/** Everything the graphic draws, as numbers: Romania, the peer and their difference first, then every other state. */
export function DataTable({ series, peer, metric }: Props) {
  const years = getYears(series)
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
      {years.map((year) => (
        <TableCell key={year} className={cn('whitespace-nowrap text-right', geo === HOME && 'font-semibold')}>
          <Value point={getPoint(series, geo, year)} metric={metric} />
        </TableCell>
      ))}
    </TableRow>
  )

  return (
    <Collapsible className="mt-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="group h-11 @5xl/comparison:h-9">
            <Trans>Toate valorile, în tabel</Trans>
            <ChevronDown className="size-4 group-data-[state=open]:rotate-180" aria-hidden="true" />
          </Button>
        </CollapsibleTrigger>
        {flags.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            <Trans>Marcaje Eurostat:</Trans> {flags.map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')}
          </p>
        ) : null}
      </div>
      <CollapsibleContent className="mt-3">
        <Table className="tabular-nums">
          <caption className="sr-only">
            {metric.title}, {metric.unit}
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className={NAME}>
                <Trans>Țara</Trans>
              </TableHead>
              {years.map((year) => (
                <TableHead key={year} scope="col" className="text-right">
                  {year}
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
              {years.map((year) => {
                const difference = differenceOf(series, peer, year)
                return (
                  <TableCell key={year} className="whitespace-nowrap text-right">
                    {difference === null ? <Missing /> : signedNumber(difference)}
                  </TableCell>
                )
              })}
            </TableRow>
            {others.map(row)}
          </TableBody>
        </Table>
      </CollapsibleContent>
    </Collapsible>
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
