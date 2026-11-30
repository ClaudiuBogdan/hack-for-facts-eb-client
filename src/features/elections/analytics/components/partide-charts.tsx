import { partyScope } from '../lib/partide-notes'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { NAMED_LINES, lineLabel, lineStyle, onSwatch, type Line } from '../lib/lines'
import { seatsOf, shareOf, suspectOf, type Ballot, type Changes, type Series } from '../lib/parties'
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

const SW = 680
const SH = 320
const S_TOP = 24
const S_BOTTOM = 28
const S_LEFT = 36
const S_RIGHT = 560

/**
 * An office's elections from its first in the data to 2024, one line per party: its share at each election it ran
 * in, joined only between consecutive elections it ran in both (a party absent one year has a gap, never a zero).
 * Lines still running at the last election end in a label; every line is in the legend.
 */
export function SeriesChart({ label, series, lines }: { readonly label: string; readonly series: Series; readonly lines: readonly Line[] }) {
  const format = useAnalyticsFormat()
  const served = series.filter((item) => item.ballot !== null)
  if (served.length === 0) return <Absent label={label} />
  const step = (S_RIGHT - S_LEFT) / Math.max(1, series.length - 1)
  const xAt = (index: number) => S_LEFT + index * step
  const top = Math.max(0.05, ...lines.flatMap((line) => series.map((item) => shareOf(item.ballot, line) ?? 0)))
  const max = Math.ceil(top / 0.1) * 0.1
  const y = (share: number) => S_TOP + (1 - share / max) * (SH - S_TOP - S_BOTTOM)
  const last = series.length - 1
  const ends = spread(
    lines.flatMap((line) => {
      const share = shareOf(series[last]?.ballot ?? null, line)
      return share === null ? [] : [{ line, share, y: y(share) }]
    }),
    14,
    S_TOP,
    SH - S_BOTTOM,
  )
  const description = lines
    .map((line) => `${lineLabel(line)}: ${series.flatMap((item) => {
      const share = shareOf(item.ballot, line)
      return share === null ? [] : [`${item.year} ${format.pct(share)}${suspectOf(item.ballot, line) ? `, ${t`defect cunoscut`}` : ''}`]
    }).join(', ')}`)
    .join('; ')
  const ticks = Array.from({ length: Math.round(max / 0.1) + 1 }, (_, index) => index * 0.1)
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 text-sm font-medium text-foreground">{label}</figcaption>
      <svg viewBox={`0 0 ${SW} ${SH}`} className="w-full overflow-visible" role="img" aria-label={`${label}: ${description}`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={S_LEFT} x2={S_RIGHT} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeDasharray={tick === 0 ? undefined : '2 4'} />
            <text x={S_LEFT - 6} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
              {format.pct(tick, 0)}
            </text>
          </g>
        ))}
        {series.map((item, index) => (
          <text key={item.year} x={xAt(index)} y={SH - 8} textAnchor="middle" className={cn('text-[11px] tabular-nums', item.ballot ? 'fill-muted-foreground' : 'fill-muted-foreground/40')}>
            {item.year}
          </text>
        ))}
        {lines.map((line) => (
          <g key={line} data-line={line}>
            {series.slice(1).map((item, index) => {
              const a = shareOf(series[index]?.ballot ?? null, line)
              const b = shareOf(item.ballot, line)
              return a !== null && b !== null ? <line key={item.year} x1={xAt(index)} x2={xAt(index + 1)} y1={y(a)} y2={y(b)} strokeWidth={2} className={lineStyle(line).stroke} /> : null
            })}
            {series.map((item, index) => {
              const share = shareOf(item.ballot, line)
              return share === null ? null : (
                <circle key={item.year} cx={xAt(index)} cy={y(share)} r={3.5} strokeWidth={1.5} className={cn('stroke-background', lineStyle(line).fill)}>
                  <title>{`${lineLabel(line)}, ${item.year}: ${format.pct(share)}${suspectOf(item.ballot, line) ? ` · ${t`defect cunoscut`}` : ''}`}</title>
                </circle>
              )
            })}
          </g>
        ))}
        {ends.map((end) => (
          <text key={end.line} x={xAt(last) + 10} y={end.at} dy="0.32em" className="fill-foreground text-[11px] tabular-nums">
            {`${lineLabel(end.line)} ${format.pct(end.share)}`}
          </text>
        ))}
      </svg>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {lines.map((line) => (
          <li key={line} className="inline-flex items-center gap-1.5 text-xs">
            <span className={cn('size-2.5 shrink-0 rounded-[2px]', lineStyle(line).swatch)} aria-hidden="true" />
            <span className="text-foreground">{lineLabel(line)}</span>
            {series.some((item) => suspectOf(item.ballot, line)) ? <SuspectMark /> : null}
          </li>
        ))}
      </ul>
    </figure>
  )
}

/** One election's figure for a line on a card: the share and seats, then the earlier election's beside it. */
function CardRow({ label, line, now, before }: { readonly label: string; readonly line: Line; readonly now: Ballot | null; readonly before?: Ballot | null }) {
  const format = useAnalyticsFormat()
  const share = shareOf(now, line)
  const seats = seatsOf(now, line)
  const voteScope = partyScope(now?.missingVotes)
  const seatScope = partyScope(now?.missingSeats)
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
            <span className="text-base font-semibold tabular-nums text-foreground">{format.pct(share)}{voteScope ? ` (${voteScope})` : null}</span>
            {seats !== null ? <span className="ml-2 text-sm tabular-nums text-muted-foreground">{t`${format.n(seats)} mandate`}{seatScope ? ` (${seatScope})` : null}</span> : null}
            {suspectOf(now, line) || (before !== undefined && suspectOf(before, line)) ? <SuspectMark /> : null}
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

/**
 * A card per line: the Chamber and the Senate in 2024 against 2020, the European Parliament and the local councils
 * in 2024.
 */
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
export function GainBars({ title, changes, format }: { readonly title: string; readonly changes: Changes | null; readonly format: (delta: number) => string }) {
  // Without both years' figures there is no change, and no list of who ran in only one of them.
  if (!changes) return <Absent label={title}>{t`Una dintre cele două alegeri nu e încă în date.`}</Absent>
  const max = Math.max(...changes.rows.map((row) => Math.abs(row.delta)), 1e-9)
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 text-sm font-medium text-foreground">{title}</figcaption>
      <ol className="space-y-1.5">
        {changes.rows.map(({ line, delta, suspect }) => {
          const width = `${((50 * Math.abs(delta)) / max).toFixed(2)}%`
          return (
            <li key={line} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span className="truncate text-foreground">{lineLabel(line)}</span>
              <span className="relative h-4" aria-hidden="true">
                <span className="absolute inset-y-[-2px] left-1/2 w-px bg-foreground/40" />
                <span className={cn('absolute inset-y-0', lineStyle(line).swatch)} style={delta >= 0 ? { left: '50%', width } : { right: '50%', width }} />
              </span>
              <span className={cn('min-w-[4.5rem] text-right tabular-nums', delta >= 0 ? 'text-foreground' : 'text-muted-foreground')}>
                {format(delta)}
                {suspect ? <SuspectMark /> : null}
              </span>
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
/** The order lines stack in a column, bottom up: the social-democrat family, the liberals and their alliances, the rest. */
const ORDER: readonly Line[] = ['psd', 'fdsn', 'pdsr', 'pdsr2000', 'psdpur', 'psdpc', 'psdunprpc', 'usl', 'psdpnl', 'pnl', 'da', 'pdl', 'pd', 'fsn', 'usd', 'ard', 'pld', 'alde', 'usr', 'adu', 'pmp', 'cdr', 'cdr2000', 'apr', 'udmr', 'aur', 'sos', 'pot', 'ppdd', 'prm', 'punr', 'psm', 'pdar', 'pngcd', 'pro']
const STACK: readonly Line[] = [...ORDER, ...NAMED_LINES.filter((line) => !ORDER.includes(line)), 'ind', 'other']

export type ShareColumn = { readonly key: string; readonly label: string; readonly ballot: Ballot | null; readonly note?: string }

/** Each election one column of 100% of its votes, the lines stacked in one order; a line without a row has no block. */
export function ShareColumns({ columns }: { readonly columns: readonly ShareColumn[] }) {
  const format = useAnalyticsFormat()
  const shown = STACK.filter((line) => columns.some((column) => shareOf(column.ballot, line) !== null))
  return (
    <div>
      <div className={cn('grid gap-x-3 gap-y-6 sm:gap-5', columns.length <= 4 ? 'grid-cols-2 sm:grid-cols-4' : columns.length <= 6 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-9')}>
        {columns.map((column) =>
          column.ballot ? (
            <figure key={column.key} className="min-w-0">
              <div
                className="flex h-72 flex-col-reverse overflow-hidden rounded-[2px] bg-muted"
                role="img"
                aria-label={`${column.note ? `${column.label}, ${column.note}` : column.label}: ${STACK.flatMap((line) => {
                  const share = shareOf(column.ballot, line)
                  return share === null ? [] : [`${lineLabel(line)} ${format.pct(share)}${suspectOf(column.ballot, line) ? `, ${t`defect cunoscut`}` : ''}`]
                }).join(', ')}`}
              >
                {STACK.map((line) => {
                  const share = shareOf(column.ballot, line)
                  if (share === null) return null
                  // Grown by its votes from a zero basis: the blocks fill the column exactly, the separator drawn inside.
                  return (
                    <div
                      key={line}
                      data-line={line}
                      className={cn(
                        'flex min-h-0 basis-0 items-center justify-center overflow-hidden text-[11px] font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]',
                        lineStyle(line).swatch,
                        onSwatch(line),
                      )}
                      style={{ flexGrow: share }}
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
            {columns.some((column) => suspectOf(column.ballot, line)) ? <SuspectMark /> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
