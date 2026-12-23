import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LegendRow, SuspectMark } from '../../analytics/components/analytics-charts'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import type { Line, LineCount } from '../../analytics/lib/lines'
import { lineLabel, lineStyle, ordered, total } from '../../analytics/lib/lines'

/**
 * Mandates as one bar split by line, the largest first, the total at the right and a legend under it with each
 * line's count. The bar is a picture of the legend, so it is hidden from a screen reader; the legend is read.
 */
export function StackBar({ rows, label, top = 6 }: { readonly rows: readonly LineCount[]; readonly label: ReactNode; readonly top?: number }) {
  const format = useAnalyticsFormat()
  const sorted = ordered(rows)
  const whole = total(sorted)
  const shown = sorted.slice(0, top)
  const rest = sorted.slice(top)
  const legend: LineCount[] = rest.length ? [...shown, { line: 'other', value: total(rest), suspect: rest.some((row) => row.suspect) }] : shown
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
        <h3 className="font-medium text-foreground">{label}</h3>
        <span className="tabular-nums text-muted-foreground">{format.n(whole)}</span>
      </div>
      <div className="flex h-4 w-full overflow-hidden bg-muted/60" aria-hidden="true">
        {sorted.map((row) => (
          <span key={row.line} className={lineStyle(row.line).swatch} style={{ width: `${(100 * row.value) / Math.max(1, whole)}%` }} title={`${lineLabel(row.line)}: ${row.value}`} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {legend.map((row) => (
          <LegendRow key={row.line} row={row} />
        ))}
      </ul>
    </div>
  )
}

/**
 * Where a band's figures will appear while they load: a quiet box that says what loads there, so a server render
 * whose read missed its deadline, or a band read when it comes near, never shows a bare grey block (SEO model, C6).
 */
export function BandPending({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <div className={cn('mt-10 flex min-h-48 items-center justify-center bg-muted/30 px-6 text-center text-sm text-muted-foreground motion-safe:animate-pulse', className)} role="status">
      {children}
    </div>
  )
}

/** A band's one link onward, beside its title: the words, then the arrow that says it leads to another page. */
export function BandMore({ link, children }: { readonly link: (className: string, children: ReactNode) => ReactNode; readonly children: ReactNode }) {
  return link(
    'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0',
    <>
      {children}
      <ArrowUpRight className="size-4" aria-hidden="true" />
    </>,
  )
}

export type ShareRow<Share extends number | null = number> = {
  readonly key: string
  /** What the row is called: a party's short name, or a candidate's name as on the ballot. */
  readonly name: string
  /** The printed label, where the name shortens it. */
  readonly full?: string
  readonly line: Line
  /** Of the election's valid votes (0–1). */
  readonly share: Share
  readonly reportedBasis?: boolean
  /** The same line's share at the earlier election (0–1); none where it did not run or is not linked. */
  readonly before?: number
  /** A known defect behind the row's figure (a SUSPECT vote row): said beside the name. */
  readonly suspect?: boolean
}

/**
 * Vote shares as bars, the largest first: the 5% threshold drawn where there is one, an earlier election's share as
 * a short mark on the same row. The names, the shares and the earlier shares are words beside the bars. On a phone the
 * bar takes the whole width under its name; a name is never cut.
 */
export function ShareBars({
  rows,
  pct,
  threshold = false,
  beforeYear,
  wide = false,
}: {
  readonly rows: readonly ShareRow<number | null>[]
  readonly pct: (share: number) => string
  readonly threshold?: boolean
  readonly beforeYear?: string
  /** Room for a candidate's or an alliance's full name, where the bar stands beside it. */
  readonly wide?: boolean
}) {
  const max = Math.max(0.05, ...rows.map((row) => Math.max(row.share ?? 0, row.before ?? 0)))
  return (
    <ol className="space-y-4 sm:space-y-2.5">
      {rows.map((row) => (
        <li
          key={row.key}
          className={cn(
            'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm',
            wide ? 'sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_3.75rem]' : 'sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_3.75rem]',
          )}
        >
          <span className="min-w-0 break-words text-foreground" title={row.full ?? row.name}>
            {row.name}
            {row.suspect ? <SuspectMark /> : null}
          </span>
          <span className="relative col-span-full row-start-2 h-3 bg-muted/60 sm:col-span-1 sm:row-start-auto" aria-hidden="true">
            {row.share !== null ? <span className={cn('absolute inset-y-0 left-0', lineStyle(row.line).swatch)} style={{ width: `${(100 * row.share) / max}%` }} /> : null}
            {row.before !== undefined ? <span className="absolute -inset-y-1 w-0.5 bg-foreground/60" style={{ left: `${(100 * row.before) / max}%` }} /> : null}
            {threshold ? <span className="absolute -inset-y-1.5 w-px bg-foreground/40" style={{ left: `${(100 * 0.05) / max}%` }} /> : null}
          </span>
          <span className="text-right tabular-nums text-foreground">
            {row.share === null ? '—' : pct(row.share)}
            {row.before !== undefined && beforeYear ? <span className="sr-only">{`, ${beforeYear}: ${pct(row.before)}`}</span> : null}
          </span>
          {row.share !== null && row.reportedBasis ? <small className="col-span-full text-right sm:-mt-1 text-muted-foreground">{' '}{t`din voturile raportate`}</small> : null}
        </li>
      ))}
    </ol>
  )
}
