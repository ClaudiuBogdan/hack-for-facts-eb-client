import { useRef, useState } from 'react'
import type { FocusEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { countText, dayText, moneyFigure, moneyText, monthText, percentText } from '../../lib/home-format'
import { shortMonthNames } from '../../lib/home-month-names'
import { PROCEDURE_OPEN, PROCEDURE_SIMPLIFIED, PROCEDURE_UNPUBLISHED, procedureShare, squarify, type MonthGrid, type ProcedureYear, type ValueBand } from '../../lib/home-trends'

/**
 * The front door's charts: HTML blocks sized in percent, no chart library, in
 * the hubs' own marks — the primary blue and the map's five blues for what
 * is measured, a hatch for what is not attributed, grey for the rest. Every
 * chart reads without a pointer (labels on the marks that matter, a list or
 * rows beside it); pointing at a mark, focusing it or tapping it opens the
 * same tooltip, the value first.
 */

interface Tip {
  readonly key: string
  /** Px from the plot's left and top edges; the plot's width, to keep the box inside it. */
  readonly left: number
  readonly top: number
  readonly width: number
}

/**
 * One tooltip per chart: it follows the pointer over a mark, stands over a
 * mark that has focus, and opens on a tap. `bind(key)` gives a mark its
 * handlers; the chart's root takes `ref` and `onPointerLeave={hide}`.
 */
function useTip() {
  const ref = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const at = (key: string, x: number, y: number) => {
    const box = ref.current?.getBoundingClientRect()
    if (box) setTip({ key, left: x - box.left, top: y - box.top, width: box.width })
  }
  const overMark = (key: string, mark: Element) => {
    const rect = mark.getBoundingClientRect()
    at(key, rect.left + rect.width / 2, rect.top)
  }
  const hide = () => setTip(null)
  const bind = (key: string) => ({
    onPointerEnter: (event: PointerEvent<HTMLElement>) => (event.pointerType === 'mouse' ? at(key, event.clientX, event.clientY - 6) : undefined),
    onPointerMove: (event: PointerEvent<HTMLElement>) => (event.pointerType === 'mouse' ? at(key, event.clientX, event.clientY - 6) : undefined),
    onFocus: (event: FocusEvent<HTMLElement>) => overMark(key, event.currentTarget),
    onBlur: hide,
    // A tap (and a click): the tooltip over the mark itself.
    onClick: (event: MouseEvent<HTMLElement>) => overMark(key, event.currentTarget),
  })
  return { ref, tip, hide, bind }
}

const TIP_CLASS = 'pointer-events-none absolute z-20 w-max max-w-60 border bg-popover px-2.5 py-1.5 text-xs leading-snug text-muted-foreground shadow-md'

/** The tooltip's box, over its point, kept inside the plot's width. */
function TipBox({ tip, children }: { readonly tip: Tip; readonly children: ReactNode }) {
  const half = Math.min(120, tip.width / 2)
  const left = Math.min(Math.max(tip.left, half), tip.width - half)
  return (
    <div role="tooltip" className={cn(TIP_CLASS, '-translate-x-1/2 -translate-y-full')} style={{ left, top: tip.top - 6 }}>
      {children}
    </div>
  )
}

/** A tooltip's leading line: the value, in the page's ink. */
function TipValue({ children }: { readonly children: ReactNode }) {
  return <span className="block text-sm font-semibold tabular-nums text-foreground">{children}</span>
}

export function LegendMark({ className, children }: { readonly className: string; readonly children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('size-3 shrink-0 rounded-[2px]', className)} aria-hidden="true" />
      <span>{children}</span>
    </span>
  )
}

/** How a segment is filled: by its rank among the named ones, hatched for what no one party holds, a grey hatch for the rest. */
export type ShareFill = 'first' | 'second' | 'third' | 'unattributed' | 'rest'

const FILLS: Readonly<Record<ShareFill, string>> = {
  first: 'bg-choropleth-5',
  second: 'bg-choropleth-4',
  third: 'bg-choropleth-3',
  unattributed: 'bg-[repeating-linear-gradient(135deg,hsl(var(--primary))_0_2px,transparent_2px_6px)] bg-primary/15',
  rest: 'bg-[repeating-linear-gradient(135deg,hsl(var(--muted-foreground)/0.3)_0_1.5px,transparent_1.5px_7px)] bg-muted/70',
}

// ────────────────────────────────────────────────────────── share bar ──

export interface ShareSegment {
  readonly key: string
  readonly label: string
  /** 0–1 of the bar's whole: the segment's width. */
  readonly width: number
  /** The figure the tooltip leads with — a share the API served, as text; none for a segment the API serves no figure for. */
  readonly figure?: string
  readonly fill: ShareFill
}

/**
 * One whole as a bar of segments. The legend under it names the fills and
 * prints the figures the API served; a segment's tooltip (pointer, focus,
 * tap) names it.
 */
export function ShareBar({
  title,
  segments,
  legend,
}: {
  /** What the bar is the whole of: its accessible name. */
  readonly title: string
  readonly segments: readonly ShareSegment[]
  readonly legend: readonly { readonly key: string; readonly label: ReactNode; readonly figure?: string; readonly fill: ShareFill }[]
}) {
  const { ref, tip, hide, bind } = useTip()
  const current = segments.find((segment) => segment.key === tip?.key) ?? null
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div ref={ref} className="relative flex h-9 w-full gap-0.5" onPointerLeave={hide}>
        {segments
          .filter((segment) => segment.width > 0)
          .map((segment) => (
            <button
              key={segment.key}
              type="button"
              className={cn('block h-full min-w-1 outline-hidden transition-opacity focus-visible:ring-2 focus-visible:ring-ring', FILLS[segment.fill], current !== null && current.key !== segment.key && 'opacity-50')}
              style={{ width: `${(segment.width * 100).toFixed(2)}%` }}
              aria-label={segment.figure ? `${segment.label}: ${segment.figure}` : segment.label}
              {...bind(segment.key)}
            />
          ))}
        {tip && current ? (
          <TipBox tip={tip}>
            {current.figure ? <TipValue>{current.figure}</TipValue> : null}
            {current.label}
          </TipBox>
        ) : null}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        {legend.map((entry) => (
          <li key={entry.key}>
            <LegendMark className={FILLS[entry.fill]}>
              {entry.figure ? <span className="font-semibold tabular-nums text-foreground">{entry.figure} </span> : null}
              {entry.label}
            </LegendMark>
          </li>
        ))}
      </ul>
    </figure>
  )
}

// ──────────────────────────────────────────────────────────── treemap ──

export interface TreemapItem {
  readonly key: string
  readonly label: string
  /** The tile's area. */
  readonly value: number
  /** The figure the tile shows: its share when the page has one, else its money; and the same in a small tile's room. */
  readonly figure: string
  readonly shortFigure: string
  readonly detail: string
}

/** Tiles by rank: the largest in the darkest blue, the tail in the lightest. Text on the two dark steps is the surface's colour. */
function tileTone(rank: number): string {
  if (rank === 0) return 'bg-choropleth-5 text-white dark:text-background'
  if (rank <= 2) return 'bg-choropleth-4 text-white dark:text-background'
  if (rank <= 5) return 'bg-choropleth-3 text-foreground'
  if (rank <= 9) return 'bg-choropleth-2 text-foreground'
  return 'bg-choropleth-1 text-foreground'
}

function TreemapPlot({ items, width, height, className }: { readonly items: readonly TreemapItem[]; readonly width: number; readonly height: number; readonly className: string }) {
  const { ref, tip, hide, bind } = useTip()
  const current = items.find((item) => item.key === tip?.key) ?? null
  const active = current?.key ?? null
  const rects = squarify(
    items.map((item) => item.value),
    width / height,
  )
  return (
    <div ref={ref} className={cn('relative w-full', className)} style={{ aspectRatio: `${width} / ${height}` }} onPointerLeave={hide}>
      {items.map((item, rank) => {
        const rect = rects[rank]
        if (!rect) return null
        const w = rect.w * width
        const h = rect.h * height
        // A tile names itself when its name fits: two lines from 86 × 44 px, the share alone in a smaller one.
        const named = w >= 86 && h >= 44
        const figure = !named && w >= 40 && h >= 22
        return (
          <button
            key={item.key}
            type="button"
            className={cn(
              'absolute overflow-hidden border border-background p-1.5 text-left outline-hidden transition-opacity focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring sm:p-2',
              tileTone(rank),
              active !== null && active !== item.key && 'opacity-60',
            )}
            style={{ left: `${(rect.x * 100).toFixed(3)}%`, top: `${(rect.y * 100).toFixed(3)}%`, width: `${(rect.w * 100).toFixed(3)}%`, height: `${(rect.h * 100).toFixed(3)}%` }}
            aria-label={`${item.label}: ${item.detail}`}
            {...bind(item.key)}
          >
            {named ? (
              <>
                <span className={cn('block font-semibold tabular-nums leading-none', w >= 200 && h >= 120 ? 'text-3xl' : 'text-sm')}>{item.figure}</span>
                <span className={cn('mt-1 block hyphens-auto break-words leading-tight', w >= 200 && h >= 120 ? 'text-sm' : 'text-xs', h >= 92 ? 'line-clamp-3' : h >= 72 ? 'line-clamp-2' : 'truncate')}>{item.label}</span>
              </>
            ) : figure ? (
              <span className="block text-[0.6875rem] font-semibold tabular-nums leading-none">{item.shortFigure}</span>
            ) : null}
          </button>
        )
      })}
      {tip && current ? (
        <TipBox tip={tip}>
          <TipValue>{current.figure}</TipValue>
          <span className="block text-foreground">{current.label}</span>
          {current.detail}
        </TipBox>
      ) : null}
    </div>
  )
}

/** A whole split by area. Two layouts of the same tiles, a wide one and a phone's tall one; only one is shown. */
export function Treemap({ title, items }: { readonly title: string; readonly items: readonly TreemapItem[] }) {
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <TreemapPlot items={items} width={640} height={400} className="hidden sm:block" />
      <TreemapPlot items={items} width={340} height={440} className="sm:hidden" />
    </figure>
  )
}

// ───────────────────────────────────────────── the year's largest contracts ──

function yearFraction(date: string, year: number): number | null {
  const at = Date.parse(`${date.slice(0, 10)}T00:00:00Z`)
  const from = Date.UTC(year, 0, 1)
  const to = Date.UTC(year + 1, 0, 1)
  return Number.isNaN(at) || at < from || at >= to ? null : (at - from) / (to - from)
}

export interface SpikeItem {
  readonly id: string
  /** `YYYY-MM-DD`; an item without a day of the year takes no spike. */
  readonly date: string | null
  readonly value: number
  readonly title: string
  /** The line under the title in the tooltip: who bought. */
  readonly note: string
}

/**
 * The year's largest contracts along its months: a spike per contract, where
 * it was signed, as tall as its value. Each spike is a button a pointer, a
 * tap or the keyboard opens the tooltip of; the rows under the chart carry
 * the contracts' names and links.
 */
export function ContractSpikes({ title, items, year }: { /** The chart's accessible name. */ readonly title: string; readonly items: readonly SpikeItem[]; readonly year: number }) {
  const [active, setActive] = useState<string | null>(null)
  const placed = items.flatMap((row) => {
    const at = row.date ? yearFraction(row.date, year) : null
    return at === null ? [] : [{ row, at, value: row.value }]
  })
  const max = Math.max(...placed.map((spike) => spike.value), 1)
  const months = shortMonthNames()
  const current = placed.find((spike) => spike.row.id === active) ?? null
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div className="relative h-44 border-b border-foreground/30 sm:h-52" onPointerLeave={() => setActive(null)}>
        {Array.from({ length: 11 }, (_, index) => (
          <span key={index} className="absolute inset-y-0 w-px bg-border/60" style={{ left: `${(((index + 1) / 12) * 100).toFixed(2)}%` }} aria-hidden="true" />
        ))}
        <span className="absolute left-0 top-0 text-xs tabular-nums text-muted-foreground" aria-hidden="true">
          {moneyText(max)}
        </span>
        {placed.map(({ row, at, value }) => (
          // The hit area is wider than the spike and as tall as the plot: a pointer aims at a day, not at 6 px.
          <button
            key={row.id}
            type="button"
            className="group absolute inset-y-0 -ml-2 flex w-4 items-end justify-center outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            style={{ left: `${(at * 100).toFixed(2)}%` }}
            onPointerEnter={() => setActive(row.id)}
            onFocus={() => setActive(row.id)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(row.id)}
            aria-label={`${moneyText(value)}, ${row.date ? dayText(row.date) : ''}: ${row.title}`}
          >
            <span className={cn('block w-1.5 transition-colors', active === row.id ? 'bg-foreground' : 'bg-primary/70 group-hover:bg-primary')} style={{ height: `${Math.max((value / max) * 100, 2).toFixed(1)}%` }} />
          </button>
        ))}
        {current ? (
          <div
            role="tooltip"
            className={cn(TIP_CLASS, 'mb-1.5', current.at < 0.3 ? '' : current.at > 0.7 ? '-translate-x-full' : '-translate-x-1/2')}
            style={{ left: `${(current.at * 100).toFixed(2)}%`, bottom: `${Math.min(Math.max((current.value / max) * 100, 2), 70).toFixed(1)}%` }}
          >
            <TipValue>{moneyText(current.value)}</TipValue>
            <span className="line-clamp-3 block text-foreground">{current.row.title}</span>
            {current.row.date ? dayText(current.row.date) : ''}
            {current.row.note ? ` · ${current.row.note}` : ''}
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 grid grid-cols-12 text-center text-xs text-muted-foreground" aria-hidden="true">
        {months.map((month, index) => (
          <span key={month} className={cn(index % 2 === 1 && 'max-sm:invisible')}>
            {month}
          </span>
        ))}
      </div>
    </figure>
  )
}

// ──────────────────────────────────────────────────────── month grid ──

const HEAT = ['bg-choropleth-1', 'bg-choropleth-2', 'bg-choropleth-3', 'bg-choropleth-4', 'bg-choropleth-5'] as const
const INCOMPLETE_CELL = 'border border-dashed border-primary/50 bg-primary/5'

/**
 * The direct purchases' months, a row per year: the darker a month, the more
 * was bought in it. Months past the source's newest complete one are dashed:
 * still filling, never a fall.
 */
export function MonthHeat({ grid, cutoff }: { readonly grid: MonthGrid; readonly cutoff: string | null }) {
  const { ref, tip, hide, bind } = useTip()
  const months = shortMonthNames()
  const cells = grid.years.flatMap((row) => row.cells)
  const current = cells.find((cell) => cell?.month === tip?.key) ?? null
  const active = current?.month ?? null
  const step = (value: number) => HEAT[Math.min(Math.floor((value / grid.max) * HEAT.length), HEAT.length - 1)] ?? HEAT[0]
  return (
    <figure>
      <figcaption className="sr-only">{t`Valoarea achizițiilor directe pe luni, lei fără TVA`}</figcaption>
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_3.75rem] items-center gap-x-2 gap-y-1 sm:grid-cols-[2.5rem_minmax(0,1fr)_4.5rem] relative mt-3" ref={ref} onPointerLeave={hide}>
        <span />
        <div className="grid grid-cols-12 gap-1 text-center text-xs text-muted-foreground" aria-hidden="true">
          {months.map((month, index) => (
            <span key={month} className={cn(index % 2 === 1 && 'max-sm:invisible')}>
              {month}
            </span>
          ))}
        </div>
        <span className="text-right text-xs text-muted-foreground">{t`pe an`}</span>
        {grid.years.map((row) => (
          <div key={row.year} className="contents">
            <span className="text-xs tabular-nums text-muted-foreground">{row.year}</span>
            <div className="grid grid-cols-12 gap-1">
              {row.cells.map((cell, index) =>
                cell === null ? (
                  <span key={index} className="h-7 sm:h-8" />
                ) : (
                  <button
                    key={cell.month}
                    type="button"
                    className={cn(
                      'h-7 outline-hidden transition-transform focus-visible:ring-2 focus-visible:ring-ring sm:h-8',
                      cell.incomplete || cell.value === null ? INCOMPLETE_CELL : step(cell.value),
                      active === cell.month && 'ring-2 ring-foreground',
                    )}
                    {...bind(cell.month)}
                    aria-label={`${monthText(cell.month)}: ${cell.value === null ? '—' : moneyText(cell.value)}${cell.incomplete ? `, ${t`lună încă incompletă`}` : ''}`}
                  />
                ),
              )}
            </div>
            <span className="text-right text-xs tabular-nums text-foreground">
              {row.total === null ? '—' : moneyFigure(row.total)}
              {row.part ? <span className="text-muted-foreground">*</span> : null}
            </span>
          </div>
        ))}
        {tip && current ? (
          <TipBox tip={tip}>
            <TipValue>{current.value === null ? '—' : moneyText(current.value)}</TipValue>
            {monthText(current.month)}
            {current.incomplete ? `, ${t`lună încă incompletă`}` : ''}
          </TipBox>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          {t`mai puțin`}
          <span className="flex gap-0.5" aria-hidden="true">
            {HEAT.map((tone) => (
              <span key={tone} className={cn('h-3 w-5', tone)} />
            ))}
          </span>
          {t`mai mult, până la ${moneyText(grid.max)} pe lună`}
        </span>
        {cutoff && grid.years.some((row) => row.cells.some((cell) => cell?.incomplete)) ? <LegendMark className={INCOMPLETE_CELL}>{t`după ${monthText(cutoff)}: luni încă incomplete`}</LegendMark> : null}
        {grid.years.some((row) => row.part) ? <span>{t`* an incomplet, doar lunile cu destule date`}</span> : null}
      </div>
    </figure>
  )
}

// ─────────────────────────────────────────────────── procedure mix by year ──

const PROCEDURE_FILLS = { open: 'bg-choropleth-5', simplified: 'bg-choropleth-3', unpublished: 'bg-foreground/75', other: 'bg-muted-foreground/30' } as const

/**
 * How each year's contract awards were made: a bar per year, three procedure
 * types at the share the API served for each, and the rest of the bar for
 * every other type (drawn, with no figure of its own). The share of awards
 * negotiated without a prior notice is written beside each bar.
 */
export function ProcedureYears({ years }: { readonly years: readonly ProcedureYear[] }) {
  const { ref, tip, hide, bind } = useTip()
  const active = tip?.key ?? null
  const groups = [
    { key: 'open', procedure: PROCEDURE_OPEN, label: t`Licitație deschisă` },
    { key: 'simplified', procedure: PROCEDURE_SIMPLIFIED, label: t`Procedură simplificată` },
    { key: 'unpublished', procedure: PROCEDURE_UNPUBLISHED, label: t`Negociere fără anunț prealabil` },
  ] as const
  const rows = years
    .filter((year) => year.rows.length > 0)
    .map((year) => {
      const shares = groups.map((group) => procedureShare(year, group.procedure))
      // The bar's remainder is only a width: the other types' buckets are not added up into a figure.
      return { year: year.year, shares, rest: Math.max(1 - shares.reduce<number>((sum, share) => sum + (share ?? 0), 0), 0) }
    })
  const [activeYear, activeGroup] = active?.split(':') ?? []
  const current = rows.find((row) => String(row.year) === activeYear)
  const currentAt = groups.findIndex((group) => group.key === activeGroup)
  return (
    <figure>
      <figcaption className="sr-only">{t`Contractele atribuite pe tip de procedură, ca pondere din numărul fiecărui an`}</figcaption>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        {groups.map((group) => (
          <li key={group.key}>
            <LegendMark className={PROCEDURE_FILLS[group.key]}>{group.label}</LegendMark>
          </li>
        ))}
        <li>
          <LegendMark className={PROCEDURE_FILLS.other}>{t`Alte proceduri`}</LegendMark>
        </li>
      </ul>
      <div ref={ref} className="relative mt-4" onPointerLeave={hide}>
        <ol className="space-y-1.5">
          {rows.map((row) => (
            <li key={row.year} className="grid grid-cols-[2.5rem_minmax(0,1fr)_3.25rem] items-center gap-x-2">
              <span className="text-xs tabular-nums text-muted-foreground">{row.year}</span>
              <span className="flex h-6 gap-0.5">
                {groups.map((group, at) =>
                  (row.shares[at] ?? 0) > 0 ? (
                    <button
                      key={group.key}
                      type="button"
                      className={cn('block h-full min-w-1 outline-hidden transition-opacity focus-visible:ring-2 focus-visible:ring-ring', PROCEDURE_FILLS[group.key], active !== null && active !== `${row.year}:${group.key}` && 'opacity-60')}
                      style={{ width: `${((row.shares[at] ?? 0) * 100).toFixed(2)}%` }}
                      aria-label={`${row.year}, ${group.label}: ${percentText(row.shares[at] ?? 0)}`}
                      {...bind(`${row.year}:${group.key}`)}
                    />
                  ) : null,
                )}
                {row.rest > 0 ? <span className={cn('block h-full min-w-px', PROCEDURE_FILLS.other)} style={{ width: `${(row.rest * 100).toFixed(2)}%` }} aria-hidden="true" /> : null}
              </span>
              <span className="text-right text-xs font-semibold tabular-nums text-foreground">{row.shares[2] == null ? '—' : percentText(row.shares[2])}</span>
            </li>
          ))}
        </ol>
        {tip && current && currentAt >= 0 ? (
          <TipBox tip={tip}>
            <TipValue>{percentText(current.shares[currentAt] ?? 0)}</TipValue>
            {groups[currentAt]?.label}, {current.year}
          </TipBox>
        ) : null}
      </div>
    </figure>
  )
}

// ───────────────────────────────────────────────────────── value bands ──

/**
 * A value band's two served figures as two bars, each on its own measure's
 * scale (the largest band's): how many purchases fall in the band, and how
 * much money they carry. The figures beside the bars are the API's.
 */
export function BandBars({ band, maxCount, maxValue }: { readonly band: ValueBand; readonly maxCount: number; readonly maxValue: number }) {
  const bar = (amount: number | null, max: number, className: string, text: string) => (
    <span className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-center gap-x-2">
      <span className="block h-2 bg-muted" aria-hidden="true">
        {amount !== null && max > 0 ? <span className={cn('block h-2', className)} style={{ width: `${Math.max((amount / max) * 100, 0.6).toFixed(1)}%` }} /> : null}
      </span>
      <span className="text-right text-xs tabular-nums text-foreground">{text}</span>
    </span>
  )
  return (
    <span className="mt-1.5 grid gap-1">
      {bar(band.count, maxCount, 'bg-muted-foreground/60', band.count === null ? '—' : countText(band.count))}
      {bar(band.value, maxValue, 'bg-primary', band.value === null ? '—' : moneyText(band.value))}
    </span>
  )
}
