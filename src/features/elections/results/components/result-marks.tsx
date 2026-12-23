import { useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { SuspectMark } from '../../analytics/components/analytics-charts'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { hundredOf, isDuel, strengths, type Contender, type HundredPart, type SeatPhase } from '../lib/contenders'

/**
 * The marks a result is drawn with (owner, 22 December 2026). Every colour stands beside a name, every picture is also
 * words, and the bars take the whole width, so a phone reads them as a desktop does.
 */

const votesText = (count: number) => plural(count, { one: '# vot', few: '# voturi', other: '# de voturi' })
const seatsText = (count: number) => plural(count, { one: '# mandat', few: '# mandate', other: '# de mandate' })
const townHallsText = (count: number) => plural(count, { one: '# primărie', few: '# primării', other: '# de primării' })

export function Swatch({ row, className }: { readonly row: Contender; readonly className?: string }) {
  return <span className={cn('inline-block size-2.5 shrink-0 rounded-[2px]', row.paint.swatch, className)} aria-hidden="true" />
}

export function LegendItem({ row, strength, count }: { readonly row: Contender; readonly strength?: string; readonly count: ReactNode }) {
  return (
    <li className="inline-flex min-w-0 items-center gap-1.5" title={row.full}>
      <Swatch row={row} className={strength} />
      <span className="min-w-0 break-words text-foreground">{row.name}</span>
      <span className="tabular-nums text-muted-foreground">{count}</span>
      {row.suspect ? <SuspectMark /> : null}
    </li>
  )
}

export function Ranking({
  rows,
  top = 6,
  marked,
  compact = false,
  columns = false,
  townHalls = false,
}: {
  readonly rows: readonly Contender[]
  readonly top?: number
  /** Contenders by name, and what to say of them („în turul 2"). */
  readonly marked?: { readonly names: ReadonlySet<string>; readonly text: string }
  /** Beside a map or in a column: thinner bars, one decimal, no line of votes. */
  readonly compact?: boolean
  /** Nothing stands beside it: two columns from `lg`. */
  readonly columns?: boolean
  /** The seats counted are mayoralties. */
  readonly townHalls?: boolean
}) {
  const format = useAnalyticsFormat()
  const [open, setOpen] = useState(false)
  const strength = strengths(rows)
  const bySeats = rows.every((row) => row.votes === null && row.share === null)
  // A share the API leaves out is a dash; the bar then stands on the votes, which are served.
  const byVotes = !bySeats && rows.some((row) => row.share === null)
  const sizeOf = (row: Contender) => (bySeats ? row.seats : byVotes ? row.votes : row.share) ?? 0
  const largest = Math.max(...rows.map(sizeOf))
  // Two answers in one: the seat's holder named without a count has no bar to stand on.
  const measured = largest > 0
  return (
    <div>
      <ol className={columns ? 'gap-x-14 lg:columns-2 [&>li]:mb-4 [&>li]:break-inside-avoid' : compact ? 'space-y-3' : 'space-y-4'}>
        {rows.map((row, index) => (
          // Every contender is in the page's HTML; the rest wait for the button.
          <li key={row.key} title={row.full} hidden={!open && index >= top}>
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="min-w-0 break-words">
                <span className="font-medium text-foreground">{row.name}</span>
                {row.line === 'ind' && !row.bucket ? <span className="text-muted-foreground"> · {t`independent`}</span> : row.party ? <span className="text-muted-foreground"> · {row.party}</span> : null}
                {row.suspect ? <SuspectMark /> : null}
                {row.awarded ? <span className="ml-2 text-xs font-medium text-primary">{t`a primit mandatul`}</span> : null}
                {marked?.names.has(row.name) ? <span className="ml-2 whitespace-nowrap text-xs font-medium text-primary">{marked.text}</span> : null}
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                {bySeats ? (row.seats === null ? null : (townHalls ? townHallsText : seatsText)(row.seats)) : row.share === null ? <span aria-label={t`Fără procent`}>–</span> : format.pct(row.share, compact ? 1 : 2)}
              </span>
            </div>
            {measured ? (
              <div className={cn('mt-1.5 w-full bg-muted/60', compact ? 'h-2' : 'h-3')} aria-hidden="true">
                {sizeOf(row) > 0 ? <div className={cn('h-full rounded-r-[3px]', row.paint.swatch, strength.get(row.key))} style={{ width: `${Math.max(0.4, (100 * sizeOf(row)) / largest)}%` }} /> : null}
              </div>
            ) : null}
            {!compact && row.votes !== null ? (
              <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                {votesText(row.votes)}
                {row.seats !== null ? ` · ${seatsText(row.seats)}` : null}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      {rows.length > top ? (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0">
          {open ? t`Arată mai puțin` : t`Arată toate rândurile (${rows.length})`}
        </button>
      ) : null}
    </div>
  )
}

/** Two contenders against each other: a runoff, or „Da" and „Nu". The mark in the middle is half of the valid votes. */
export function Duel({ rows, large = false }: { readonly rows: readonly Contender[]; readonly large?: boolean }) {
  const format = useAnalyticsFormat()
  const [first, second] = rows
  if (!isDuel(rows) || !first || !second || first.share === null || second.share === null) return null
  const strength = strengths([first, second])
  const side = (row: Contender, share: number, right: boolean) => (
    <div className={cn('min-w-0', right && 'text-right')}>
      <p className={cn('font-semibold tabular-nums tracking-tight text-foreground', large ? 'text-3xl sm:text-4xl' : 'text-2xl')}>{format.pct(share, 2)}</p>
      <p className="mt-1 break-words text-sm font-medium leading-snug text-foreground">{row.name}</p>
      {(row.line === 'ind' && !row.bucket) || row.party ? <p className="text-xs text-muted-foreground">{row.party ?? t`independent`}</p> : null}
      {row.suspect ? <SuspectMark /> : null}
      {row.awarded ? <p className="text-xs font-medium text-primary">{t`a primit mandatul`}</p> : null}
      {row.votes !== null ? <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{votesText(row.votes)}</p> : null}
    </div>
  )
  return (
    <div>
      <div className="grid grid-cols-2 gap-6">
        {side(first, first.share, false)}
        {side(second, second.share, true)}
      </div>
      <div className="relative mt-4" aria-hidden="true">
        <div className={cn('flex w-full gap-[2px]', large ? 'h-8' : 'h-5')}>
          <span className={cn('rounded-l-[3px]', first.paint.swatch)} style={{ width: `${100 * first.share}%` }} />
          <span className={cn('flex-1 rounded-r-[3px]', second.paint.swatch, strength.get(second.key))} />
        </div>
        <span className="absolute -inset-y-1.5 left-1/2 w-px bg-foreground" />
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">50%</p>
    </div>
  )
}

/** Votes the list does not account for are outlined, not filled: nobody's. */
const restClass = (part: HundredPart) => (part.unlisted ? 'border border-dashed border-muted-foreground/60' : 'bg-muted-foreground/25')

/** „Din 100 de voturi": the picture every result with shares can have, the oldest included. */
export function HundredVotes({ rows, named = 6 }: { readonly rows: readonly Contender[]; readonly named?: number }) {
  const parts = hundredOf(rows, named)
  const strength = strengths(rows)
  if (parts.length === 0) return null
  const nameOf = (part: HundredPart) => part.row?.name ?? (part.unlisted ? t`nelistate în sursă` : t`ceilalți`)
  const words = parts.map((part) => `${nameOf(part)} ${part.squares}`).join(', ')
  return (
    <figure className="min-w-0">
      <div className="grid grid-flow-col grid-cols-[repeat(20,minmax(0,1fr))] grid-rows-5 gap-[3px] sm:gap-1" role="img" aria-label={t`Din 100 de voturi valabile: ${words}`}>
        {parts.flatMap((part, index) =>
          Array.from({ length: part.squares }, (_, at) => (
            <span key={`${index}-${at}`} className={cn('aspect-square rounded-[2px]', part.row ? cn(part.row.paint.swatch, strength.get(part.row.key))   : restClass(part))} />
          )),
        )}
      </div>
      <figcaption className="mt-4">
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {parts.map((part, index) =>
            part.row ? (
              <LegendItem key={part.row.key} row={part.row} strength={strength.get(part.row.key)} count={part.squares} />
            ) : (
              <li key={index} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-[2px]', restClass(part))} aria-hidden="true" />
                <span className="text-foreground first-letter:uppercase">{nameOf(part)}</span>
                <span className="tabular-nums text-muted-foreground">{part.squares}</span>
              </li>
            ),
          )}
        </ul>
      </figcaption>
    </figure>
  )
}

function phaseTitle(key: SeatPhase['key'], total: string): string {
  if (key === 'man_1') return t`Mandate, prima repartizare: ${total}`
  if (key === 'man_2') return t`Mandate, a doua repartizare: ${total}`
  return t`Mandate: ${total}`
}

/** A small body's seats are dots, one each; a larger one's are a bar. */
const MOST_DOTS = 60

/** Seats by allocation, each with its own total: two allocations stand apart, never summed. */
export function SeatPhases({ phases, top = 20 }: { readonly phases: readonly SeatPhase[]; readonly top?: number }) {
  const format = useAnalyticsFormat()
  return phases.map(({ key, rows }) => {
    const total = rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)
    const strength = strengths(rows)
    const shown = rows.slice(0, top)
    const rest = total - shown.reduce((sum, row) => sum + (row.seats ?? 0), 0)
    return (
      <div key={key}>
        <h3 className="mb-3 text-sm font-semibold">{phaseTitle(key, format.n(total))}</h3>
        {total <= MOST_DOTS ? (
          <div className="flex flex-wrap gap-1.5" aria-hidden="true">
            {rows.flatMap((row) => Array.from({ length: row.seats ?? 0 }, (_, at) => <span key={`${row.key}-${at}`} className={cn('size-4 rounded-full', row.paint.swatch, strength.get(row.key))} />))}
          </div>
        ) : (
          <div className="flex h-4 gap-[2px] bg-muted-foreground/25" aria-hidden="true">
            {shown.map((row) => (
              <span key={row.key} className={cn(row.paint.swatch, strength.get(row.key))} style={{ width: `${(100 * (row.seats ?? 0)) / total}%` }} />
            ))}
          </div>
        )}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          {shown.map((row) => (
            <LegendItem key={row.key} row={row} strength={strength.get(row.key)} count={format.n(row.seats ?? 0)} />
          ))}
          {rest > 0 ? <li className="text-muted-foreground">{t`alte liste: ${format.n(rest)}`}</li> : null}
        </ul>
      </div>
    )
  })
}
