import { useEffect, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { cn } from '@/lib/utils'
import type { Point, Row } from '../series'
import { codeName } from './codes'
import { formatDecimal } from './numbers'
import { formatPeriod } from './periods'
import { GEO } from './read'

/** Columns mounted at once: every year of most annual datasets, or three years of months. */
const MAX_COLUMNS = 36

/** As in the EU comparison's table. */
const NAME =
  'sticky left-0 z-10 h-auto whitespace-nowrap bg-background py-2 pr-4 text-foreground after:pointer-events-none after:absolute after:inset-y-0 after:-right-4 after:w-4 after:bg-linear-to-r after:from-background after:to-transparent'

interface ComparisonTableProps {
  /** One per place, in the order to print. The series shown is the first. */
  readonly rows: readonly Row[]
  /** Every period of `rows`, in order. */
  readonly periods: readonly string[]
  readonly peer: string | undefined
  readonly period: string | undefined
  readonly label: string
}

/** Places down, periods across. A long series is shown a block of periods at a time, opened around the selected one. */
export function ComparisonTable({ rows, periods, peer, period, label }: ComparisonTableProps) {
  const { i18n } = useLingui()
  const names = useRef<HTMLTableCellElement>(null)
  const selected = useRef<HTMLTableCellElement>(null)
  // A block picked by hand lasts until another period is selected.
  const [picked, setPicked] = useState<{ readonly period: string | undefined; readonly start: number } | null>(null)

  const clamp = (start: number) => Math.max(0, Math.min(start, periods.length - MAX_COLUMNS))
  const index = period === undefined ? -1 : periods.indexOf(period)
  const opening = clamp(index < 0 ? periods.length : index - MAX_COLUMNS / 2)
  const start = picked !== null && picked.period === period ? clamp(picked.start) : opening
  const shown = periods.slice(start, start + MAX_COLUMNS)
  const isSelectedShown = index >= start && index < start + MAX_COLUMNS
  const move = (next: number) => setPicked({ period, start: clamp(next) })

  // Centres the selected period beside the fixed names, or starts at the end nearest to it. Only the table moves.
  useEffect(() => {
    const scroller = names.current?.closest('table')?.parentElement
    if (!scroller || !names.current) return
    const cell = selected.current
    if (cell) {
      const taken = names.current.offsetWidth
      scroller.scrollLeft = cell.offsetLeft - taken - (scroller.clientWidth - taken - cell.offsetWidth) / 2
    } else {
      scroller.scrollLeft = start < index ? scroller.scrollWidth : 0
    }
  }, [index, start, periods.length])

  const from = formatPeriod(i18n, shown[0] ?? '')
  const to = formatPeriod(i18n, shown[shown.length - 1] ?? '')
  const selectedName = formatPeriod(i18n, period ?? '')

  return (
    <>
      {periods.length > MAX_COLUMNS ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Button
            type="button"
            variant="outline"
            className="size-11 p-0 sm:size-9"
            aria-label={t`Perioadele anterioare`}
            disabled={start === 0}
            onClick={() => move(start - MAX_COLUMNS)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="size-11 p-0 sm:size-9"
            aria-label={t`Perioadele următoare`}
            disabled={start + MAX_COLUMNS >= periods.length}
            onClick={() => move(start + MAX_COLUMNS)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
          <p aria-live="polite" className="tabular-nums text-muted-foreground">
            <Trans>
              În tabel: {from} – {to}
            </Trans>
          </p>
          {index >= 0 && !isSelectedShown ? (
            <Button
              type="button"
              variant="link"
              className="h-11 px-0 text-primary underline underline-offset-4 sm:h-9"
              onClick={() => setPicked(null)}
            >
              <Trans>Înapoi la {selectedName}</Trans>
            </Button>
          ) : null}
        </div>
      ) : null}
      <Table containerClassName="max-h-[75dvh]" className="tabular-nums">
        <caption className="sr-only">
          <Trans>Comparație între teritorii. Seria selectată: {label}</Trans>
        </caption>
        <TableHeader className="sticky top-0 z-20 bg-background">
          <TableRow>
            <TableHead ref={names} scope="col" className={NAME}>
              <Trans>Teritoriu</Trans>
            </TableHead>
            {shown.map((item) => (
              <TableHead
                key={item}
                ref={item === period ? selected : undefined}
                scope="col"
                aria-current={item === period ? 'true' : undefined}
                className={cn(
                  'text-right whitespace-nowrap',
                  item === period && 'bg-muted font-semibold text-foreground'
                )}
              >
                {formatPeriod(i18n, item)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, position) => {
            const geo = row.dimensions[GEO]
            const points = new Map(row.observations.map((point) => [point.period, point]))
            return (
              <TableRow key={geo} className={cn(geo === peer && position === 1 && 'border-b-2')}>
                <TableHead scope="row" className={cn(NAME, position === 0 && 'font-semibold text-primary')}>
                  {codeName(GEO, geo, i18n.locale) ?? geo}
                </TableHead>
                {shown.map((item) => (
                  <TableCell
                    key={item}
                    className={cn(
                      'text-right whitespace-nowrap',
                      position === 0 && 'font-semibold',
                      item === period && 'bg-muted'
                    )}
                  >
                    <Value point={points.get(item)} />
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </>
  )
}

/** A dash is a cell published without a value. An empty one is a period that the series does not have. */
function Value({ point }: { readonly point: Point | undefined }) {
  const { i18n } = useLingui()
  if (point === undefined) {
    return (
      <span className="sr-only">
        <Trans>perioada nu este în serie</Trans>
      </span>
    )
  }
  return (
    <>
      {point.value === null ? (
        <span className="text-muted-foreground">
          <span aria-hidden="true">—</span>
          <span className="sr-only">
            <Trans>fără valoare</Trans>
          </span>
        </span>
      ) : (
        formatDecimal(i18n, point.value)
      )}
      {point.flag ? (
        <span className="text-xs font-normal text-muted-foreground">
          <span aria-hidden="true"> {point.flag}</span>
          <span className="sr-only">, {flagLabel(point.flag)}</span>
        </span>
      ) : null}
    </>
  )
}
