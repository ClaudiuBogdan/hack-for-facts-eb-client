import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { lineLabel, lineStyle, onSwatch, type Line } from '../lib/lines'
import { seatsOf, shareOf, suspectOf, type Ballot, type Changes } from '../lib/parties'
import { Absent, SuspectMark } from './analytics-charts'

/**
 * The Partide view's charts. Every one draws a line only where the election
 * has a row for it: a line missing in one year has a single point, no change
 * and no zero.
 */

/** Labels at least `gap` apart, kept inside [top, bottom], each as near its own point as the others allow. */
function spread<T extends { readonly y: number }>(items: readonly T[], gap: number, top: number, bottom: number): readonly (T & { readonly at: number })[] {
  const sorted = [...items].sort((a, b) => a.y - b.y).map((item) => ({ ...item, at: item.y }))
  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i]
    if (item) item.at = Math.max(item.at, i === 0 ? top : (sorted[i - 1]?.at ?? top) + gap)
  }
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const item = sorted[i]
    if (item) item.at = Math.min(item.at, i === sorted.length - 1 ? bottom : (sorted[i + 1]?.at ?? bottom) - gap)
  }
  return sorted
}

const W = 400
const H = 300
const TOP = 30
const BOTTOM = 16
const LEFT = 128
const RIGHT = 272

/** Two elections joined by a line per party: the share in each, the slope between them. */
export function Slope({ label, years, from, to, lines }: { readonly label: string; readonly years: readonly [string, string]; readonly from: Ballot | null; readonly to: Ballot | null; readonly lines: readonly Line[] }) {
  const format = useAnalyticsFormat()
  if (!from && !to) return <Absent label={label} />
  const points = lines.flatMap((line) => {
    const a = shareOf(from, line)
    const b = shareOf(to, line)
    return a === null && b === null ? [] : [{ line, a, b }]
  })
  const top = Math.max(0.05, ...points.flatMap((point) => [point.a ?? 0, point.b ?? 0]))
  const max = Math.ceil(top / 0.05) * 0.05
  const y = (share: number) => TOP + (1 - share / max) * (H - TOP - BOTTOM)
  const left = spread(
    points.flatMap((point) => (point.a === null ? [] : [{ line: point.line, value: point.a, y: y(point.a) }])),
    15,
    TOP,
    H - BOTTOM,
  )
  const right = spread(
    points.flatMap((point) => (point.b === null ? [] : [{ line: point.line, value: point.b, y: y(point.b) }])),
    15,
    TOP,
    H - BOTTOM,
  )
  const say = (share: number | null) => (share === null ? t`nu apare în date` : format.pct(share))
  const description = points.map((point) => `${lineLabel(point.line)}: ${years[0]} ${say(point.a)}, ${years[1]} ${say(point.b)}`).join('; ')
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 text-sm font-medium text-foreground">{label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xl overflow-visible" role="img" aria-label={`${label}: ${description}`}>
        {[LEFT, RIGHT].map((x, index) => (
          <g key={x}>
            <line x1={x} x2={x} y1={TOP - 6} y2={H - BOTTOM} className="stroke-border" />
            <text x={x} y={14} textAnchor="middle" className="fill-muted-foreground text-[12px] tabular-nums">
              {years[index]}
            </text>
          </g>
        ))}
        {points.map((point) =>
          point.a !== null && point.b !== null ? <line key={point.line} x1={LEFT} x2={RIGHT} y1={y(point.a)} y2={y(point.b)} strokeWidth={2.5} className={lineStyle(point.line).stroke} /> : null,
        )}
        {points.map((point) => (
          <g key={point.line} className={lineStyle(point.line).fill}>
            {point.a !== null ? <circle cx={LEFT} cy={y(point.a)} r={4} /> : null}
            {point.b !== null ? <circle cx={RIGHT} cy={y(point.b)} r={4} /> : null}
          </g>
        ))}
        {left.map((item) => (
          <text key={item.line} x={LEFT - 10} y={item.at} dy="0.32em" textAnchor="end" className="fill-foreground text-[11px] tabular-nums">
            {`${lineLabel(item.line)} ${format.pct(item.value)}`}
          </text>
        ))}
        {right.map((item) => (
          <text key={item.line} x={RIGHT + 10} y={item.at} dy="0.32em" className="fill-foreground text-[11px] tabular-nums">
            {`${lineLabel(item.line)} ${format.pct(item.value)}`}
          </text>
        ))}
      </svg>
    </figure>
  )
}

/** One election's figure for a line on a card: the share and seats, then the earlier election's beside it. */
function CardRow({ label, line, now, before }: { readonly label: string; readonly line: Line; readonly now: Ballot | null; readonly before?: Ballot | null }) {
  const format = useAnalyticsFormat()
  const share = shareOf(now, line)
  const seats = seatsOf(now, line)
  // `undefined`: no earlier election on this row; `null`: the earlier one has no row for the line.
  const was = before === undefined ? undefined : shareOf(before, line)
  const wasSeats = before === undefined ? null : seatsOf(before, line)
  const seatsChange = seats !== null && wasSeats !== null ? ` · ${t`${format.signed(seats - wasSeats)} mandate`}` : ''
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 border-t py-2 first:border-t-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right">
        {share === null ? (
          <span className="text-sm text-muted-foreground">{t`nu apare în date`}</span>
        ) : (
          <>
            <span className="text-base font-semibold tabular-nums text-foreground">{format.pct(share)}</span>
            {seats !== null ? <span className="ml-2 text-sm tabular-nums text-muted-foreground">{t`${format.n(seats)} mandate`}</span> : null}
            {suspectOf(now, line) ? <SuspectMark /> : null}
          </>
        )}
        {was === undefined ? null : (
          <span className="block text-xs tabular-nums text-muted-foreground">
            {share !== null && was !== null
              ? `${format.points(share - was)}${seatsChange}`
              : was === null
                ? t`în 2020 nu apare în date`
                : t`în 2020: ${format.pct(was)}`}
          </span>
        )}
      </dd>
    </div>
  )
}

export type CardBallots = { readonly c2020: Ballot | null; readonly c2024: Ballot | null; readonly s2020: Ballot | null; readonly s2024: Ballot | null; readonly eu2024: Ballot | null; readonly lc2024: Ballot | null }

/** A card per line: the Chamber and the Senate in 2024 against 2020, the European Parliament and the local councils in 2024. */
export function PartyCard({ line, ballots }: { readonly line: Line; readonly ballots: CardBallots }) {
  const style = lineStyle(line)
  return (
    <li className="min-w-0">
      <span className={cn('block h-1 rounded-[1px]', style.swatch)} aria-hidden="true" />
      <p className="mt-3 flex items-center gap-2">
        <span className={cn('size-3 rounded-[2px]', style.swatch)} aria-hidden="true" />
        <span className="font-semibold text-foreground">{style.label}</span>
      </p>
      <dl className="mt-2">
        <CardRow label={t`Camera 2024`} line={line} now={ballots.c2024} before={ballots.c2020} />
        <CardRow label={t`Senatul 2024`} line={line} now={ballots.s2024} before={ballots.s2020} />
        <CardRow label={t`Europarlamentare 2024`} line={line} now={ballots.eu2024} />
        <CardRow label={t`Consilii locale 2024`} line={line} now={ballots.lc2024} />
      </dl>
    </li>
  )
}

/** Gains to the right of the axis, losses to the left; the lines only one election names listed under, without a bar. */
export function GainBars({ title, changes, format }: { readonly title: string; readonly changes: Changes; readonly format: (delta: number) => string }) {
  const max = Math.max(...changes.rows.map((row) => Math.abs(row.delta)), 1e-9)
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 text-sm font-medium text-foreground">{title}</figcaption>
      <ol className="space-y-1.5">
        {changes.rows.map(({ line, delta }) => {
          const width = `${((50 * Math.abs(delta)) / max).toFixed(2)}%`
          return (
            <li key={line} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
              <span className="truncate text-foreground">{lineLabel(line)}</span>
              <span className="relative h-4" aria-hidden="true">
                <span className="absolute inset-y-[-2px] left-1/2 w-px bg-foreground/40" />
                <span className={cn('absolute inset-y-0', lineStyle(line).swatch)} style={delta >= 0 ? { left: '50%', width } : { right: '50%', width }} />
              </span>
              <span className={cn('text-right tabular-nums', delta >= 0 ? 'text-foreground' : 'text-muted-foreground')}>{format(delta)}</span>
            </li>
          )
        })}
      </ol>
      {changes.after.length || changes.before.length ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {changes.after.length ? t`Doar în 2024: ${changes.after.map(lineLabel).join(', ')}.` : null} {changes.before.length ? t`Doar în 2020: ${changes.before.map(lineLabel).join(', ')}.` : null}
        </p>
      ) : null}
    </figure>
  )
}

/** The order the lines are stacked in, the same in every column. */
const STACK: readonly Line[] = ['psd', 'psdpnl', 'pnl', 'pdl', 'alde', 'usr', 'adu', 'pmp', 'udmr', 'aur', 'sos', 'pot', 'pro', 'prm', 'ind', 'other']

export type ShareColumn = { readonly key: string; readonly label: string; readonly ballot: Ballot | null; readonly note?: string }

/** Each election one column of 100% of its votes, the lines stacked in one order; a line without a row has no block. */
export function ShareColumns({ columns }: { readonly columns: readonly ShareColumn[] }) {
  const format = useAnalyticsFormat()
  const shown = STACK.filter((line) => columns.some((column) => shareOf(column.ballot, line) !== null))
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-5">
        {columns.map((column) =>
          column.ballot ? (
            <figure key={column.key} className="min-w-0">
              <div
                className="flex h-72 flex-col-reverse overflow-hidden rounded-[2px] bg-muted"
                role="img"
                aria-label={`${column.label}: ${STACK.flatMap((line) => {
                  const share = shareOf(column.ballot, line)
                  return share === null ? [] : [`${lineLabel(line)} ${format.pct(share)}`]
                }).join(', ')}`}
              >
                {STACK.map((line) => {
                  const share = shareOf(column.ballot, line)
                  if (share === null) return null
                  return (
                    <div
                      key={line}
                      className={cn('flex shrink-0 items-center justify-center overflow-hidden border-t border-background/60 text-[11px] font-semibold', lineStyle(line).swatch, onSwatch(line))}
                      style={{ height: `${(100 * share).toFixed(2)}%` }}
                      title={`${lineLabel(line)}: ${format.pct(share)}`}
                    >
                      {share >= 0.06 ? `${lineLabel(line)} ${format.pct(share, 0)}` : null}
                    </div>
                  )
                })}
              </div>
              <figcaption className="mt-2 text-sm font-semibold text-foreground">{column.label}</figcaption>
              {column.note ? <p className="text-xs text-muted-foreground">{column.note}</p> : null}
            </figure>
          ) : (
            <Absent key={column.key} label={column.label} />
          ),
        )}
      </div>
      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1">
        {shown.map((line) => (
          <li key={line} className="inline-flex items-center gap-1.5 text-sm">
            <span className={cn('size-2.5 shrink-0 rounded-[2px]', lineStyle(line).swatch)} aria-hidden="true" />
            <span className="text-foreground">{lineLabel(line)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
