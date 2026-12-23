import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { seatGroups, seatRadius, seatsInHalfCircle } from '../lib/chamber'
import { strengths, type Contender } from '../lib/contenders'
import { LegendItem } from './result-marks'

/** The marks of a whole country's result: a chamber's seats, the mayoralties, and two rounds one after the other. */

const LEGEND = 'flex flex-wrap gap-x-5 gap-y-1.5 text-sm'

/** A chamber, one dot a seat. The order is by size, not by politics. */
export function Hemicycle({ rows, label }: { readonly rows: readonly Contender[]; readonly label: string }) {
  const format = useAnalyticsFormat()
  const groups = seatGroups(rows)
  const strength = strengths(groups)
  const total = groups.reduce((sum, row) => sum + (row.seats ?? 0), 0)
  const places = useMemo(() => seatsInHalfCircle(total), [total])
  if (total === 0) return null
  const fills = groups.flatMap((row) => Array.from({ length: row.seats ?? 0 }, () => cn(row.paint.fill, strength.get(row.key))))
  const words = groups.map((row) => `${row.name} ${format.n(row.seats ?? 0)}`).join(', ')
  return (
    <figure className="min-w-0">
      <div className="relative mx-auto max-w-lg">
        <svg viewBox="0 0 208 110" className="w-full" role="img" aria-label={`${label}: ${words}`}>
          {places.map((seat, index) => (
            <circle key={index} cx={seat.x} cy={seat.y} r={seatRadius(total)} className={fills[index]} />
          ))}
        </svg>
        <p className="absolute inset-x-0 bottom-0 text-center" aria-hidden="true">
          <span className="block text-3xl font-semibold tabular-nums tracking-tight text-foreground sm:text-4xl">{format.n(total)}</span>
          <span className="block text-xs text-muted-foreground">{t`mandate`}</span>
        </p>
      </div>
      <figcaption className="mt-5">
        <ul className={LEGEND}>
          {groups.map((row) => (
            <LegendItem key={row.key} row={row} strength={strength.get(row.key)} count={format.n(row.seats ?? 0)} />
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

const MAYORALTIES_A_SQUARE = 10

/** The mayoralties, one square for ten. A list too small for a square keeps its count in the legend. */
export function MayorSquares({ rows }: { readonly rows: readonly Contender[] }) {
  const format = useAnalyticsFormat()
  const strength = strengths(rows)
  const words = rows.map((row) => `${row.name} ${format.n(row.seats ?? 0)}`).join(', ')
  return (
    <figure className="min-w-0">
      <div className="grid grid-cols-[repeat(25,minmax(0,1fr))] gap-[3px]" role="img" aria-label={t`Primării câștigate: ${words}`}>
        {rows.flatMap((row) =>
          Array.from({ length: Math.round((row.seats ?? 0) / MAYORALTIES_A_SQUARE) }, (_, at) => <span key={`${row.key}-${at}`} className={cn('aspect-square rounded-[2px]', row.paint.swatch, strength.get(row.key))} />),
        )}
      </div>
      <figcaption className="mt-4">
        <ul className={LEGEND}>
          {rows.map((row) => (
            <LegendItem key={row.key} row={row} strength={strength.get(row.key)} count={format.n(row.seats ?? 0)} />
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">{t`Un pătrat: ${MAYORALTIES_A_SQUARE} primării`}</p>
      </figcaption>
    </figure>
  )
}

/** The finalists from one round to the other: the first round's votes, then what the second brought. Nothing where a count is missing or fell. */
export function BetweenRounds({ first, second }: { readonly first: readonly Contender[]; readonly second: readonly Contender[] }) {
  const format = useAnalyticsFormat()
  const finalists = second.map((row) => ({ row, before: first.find((other) => other.name === row.name)?.votes ?? null, after: row.votes }))
  const counted = finalists.filter((entry): entry is typeof entry & { before: number; after: number } => entry.before !== null && entry.after !== null && entry.after >= entry.before)
  if (finalists.length !== 2 || counted.length !== 2) return null
  const strength = strengths(second)
  const most = Math.max(...counted.map(({ after }) => after))
  return (
    <ol className="space-y-5">
      {counted.map(({ row, before, after }) => (
        <li key={row.key}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <span className="font-medium text-foreground">{row.name}</span>
            <span className="tabular-nums text-muted-foreground">{t`${format.n(before)} în turul 1, ${format.n(after)} în turul 2`}</span>
          </div>
          <div className="mt-1.5 flex h-5 w-full gap-[2px] bg-muted/60" aria-hidden="true">
            <span className={cn(row.paint.swatch, strength.get(row.key))} style={{ width: `${(100 * before) / most}%` }} />
            <span className="rounded-r-[3px]" style={{ width: `${(100 * (after - before)) / most}%` }}>
              <span className={cn('block h-full rounded-r-[3px] opacity-50', row.paint.swatch)} />
            </span>
          </div>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">{t`+${format.n(after - before)} între tururi`}</p>
        </li>
      ))}
    </ol>
  )
}
