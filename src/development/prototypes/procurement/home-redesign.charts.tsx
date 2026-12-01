import { useRef, useState } from 'react'
import type { FocusEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'
import { dayText, moneyFigure, moneyText, monthText, percentText } from '@/features/procurement/lib/home-format'
import type { LargestRow, MonthGrid, ProcedureYear } from './home-redesign.data'

/**
 * The redesign's charts: HTML blocks sized in percent, no chart library, in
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

/** Money or parties no one firm holds: hatched, as the budget page hatches what is not revenue. */
export const UNATTRIBUTED_FILL = 'bg-[repeating-linear-gradient(135deg,hsl(var(--primary))_0_2px,transparent_2px_6px)] bg-primary/15'
/** The rest of a whole, past what is named. */
export const REST_FILL = 'bg-[repeating-linear-gradient(135deg,hsl(var(--muted-foreground)/0.3)_0_1.5px,transparent_1.5px_7px)] bg-muted/70'

// ────────────────────────────────────────────────────────── share bar ──

export interface ShareSegment {
  readonly key: string
  readonly label: string
  /** 0–1 of the bar's whole. */
  readonly share: number
  readonly className: string
}

/**
 * One whole as a bar of segments. The groups under it carry the figures in
 * text; pointing at a segment names it above the bar.
 */
export function ShareBar({
  title,
  segments,
  groups,
}: {
  /** What the bar is the whole of: its accessible name. */
  readonly title: string
  readonly segments: readonly ShareSegment[]
  readonly groups: readonly { readonly key: string; readonly label: ReactNode; readonly share: number; readonly className: string }[]
}) {
  const { ref, tip, hide, bind } = useTip()
  const current = segments.find((segment) => segment.key === tip?.key) ?? null
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div ref={ref} className="relative flex h-9 w-full gap-0.5" onPointerLeave={hide}>
        {segments
          .filter((segment) => segment.share > 0)
          .map((segment) => (
            <button
              key={segment.key}
              type="button"
              className={cn('block h-full min-w-1 outline-hidden transition-opacity focus-visible:ring-2 focus-visible:ring-ring', segment.className, current !== null && current.key !== segment.key && 'opacity-50')}
              style={{ width: `${(segment.share * 100).toFixed(2)}%` }}
              aria-label={`${segment.label}: ${percentText(segment.share)}`}
              {...bind(segment.key)}
            />
          ))}
        {tip && current ? (
          <TipBox tip={tip}>
            <TipValue>{percentText(current.share)}</TipValue>
            {current.label}
          </TipBox>
        ) : null}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        {groups.map((group) => (
          <li key={group.key}>
            <LegendMark className={group.className}>
              <span className="font-semibold tabular-nums text-foreground">{percentText(group.share)}</span> {group.label}
            </LegendMark>
          </li>
        ))}
      </ul>
    </figure>
  )
}

// ──────────────────────────────────────────────────────────── treemap ──

interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** A squarified treemap of values (largest first) in a `width` × 1 box; rectangles as fractions of the box. */
export function squarify(values: readonly number[], width: number): readonly Rect[] {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return []
  const areas = values.map((value) => (value / total) * width)
  const rects: Rect[] = []
  let x = 0
  let y = 0
  let w = width
  let h = 1
  let row: number[] = []
  const worst = (candidate: readonly number[], side: number) => {
    const sum = candidate.reduce((acc, area) => acc + area, 0)
    const max = Math.max(...candidate)
    const min = Math.min(...candidate)
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min))
  }
  const flush = () => {
    const sum = row.reduce((acc, area) => acc + area, 0)
    if (w >= h) {
      const thick = sum / h
      let at = y
      for (const area of row) {
        rects.push({ x: x / width, y: at, w: thick / width, h: area / thick })
        at += area / thick
      }
      x += thick
      w -= thick
    } else {
      const thick = sum / w
      let at = x
      for (const area of row) {
        rects.push({ x: at / width, y, w: area / thick / width, h: thick })
        at += area / thick
      }
      y += thick
      h -= thick
    }
    row = []
  }
  for (const area of areas) {
    if (area <= 0) continue
    const side = Math.min(w, h)
    if (row.length > 0 && worst([...row, area], side) > worst(row, side)) flush()
    row.push(area)
  }
  if (row.length > 0) flush()
  return rects
}

export interface TreemapItem {
  readonly key: string
  readonly label: string
  readonly value: number
  readonly share: number | null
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
                <span className={cn('block font-semibold tabular-nums leading-none', w >= 200 && h >= 120 ? 'text-3xl' : 'text-sm')}>{item.share !== null ? percentText(item.share) : moneyFigure(item.value)}</span>
                <span className={cn('mt-1 block hyphens-auto break-words leading-tight', w >= 200 && h >= 120 ? 'text-sm' : 'text-xs', h >= 92 ? 'line-clamp-3' : h >= 72 ? 'line-clamp-2' : 'truncate')}>{item.label}</span>
              </>
            ) : figure ? (
              <span className="block text-[0.6875rem] font-semibold tabular-nums leading-none">{item.share !== null ? percentText(item.share, 0) : ''}</span>
            ) : null}
          </button>
        )
      })}
      {tip && current ? (
        <TipBox tip={tip}>
          <TipValue>{current.share !== null ? percentText(current.share) : moneyText(current.value)}</TipValue>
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

const narrowMonths = new Map<string, readonly string[]>()

/** The twelve months' short names, in the page's language. */
export function shortMonths(): readonly string[] {
  const locale = hubNumberLocale()
  let names = narrowMonths.get(locale)
  if (!names) {
    const formatter = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
    names = Array.from({ length: 12 }, (_, index) => formatter.format(new Date(Date.UTC(2024, index, 1))).replace('.', ''))
    narrowMonths.set(locale, names)
  }
  return names
}

function yearFraction(date: string, year: number): number | null {
  const at = Date.parse(`${date.slice(0, 10)}T00:00:00Z`)
  const from = Date.UTC(year, 0, 1)
  const to = Date.UTC(year + 1, 0, 1)
  return Number.isNaN(at) || at < from || at >= to ? null : (at - from) / (to - from)
}

/**
 * The year's largest contracts along its months: a spike per contract, where
 * it was signed, as tall as its value. The rows under it are the contracts'
 * names and links; a row and its spike light together.
 */
export function ContractSpikes({ rows, year, active, onActive, label }: { /** A contract's name, as the rows under the chart write it. */ readonly label: (row: LargestRow) => string; readonly rows: readonly LargestRow[]; readonly year: number; readonly active: string | null; readonly onActive: (id: string | null) => void }) {
  const placed = rows.flatMap((row) => {
    const at = row.date ? yearFraction(row.date, year) : null
    return at === null || row.value === null ? [] : [{ row, at, value: row.value }]
  })
  const max = Math.max(...placed.map((spike) => spike.value), 1)
  const months = shortMonths()
  const current = placed.find((spike) => spike.row.id === active) ?? null
  return (
    <div aria-hidden="true">
      <div className="relative h-44 border-b border-foreground/30 sm:h-52" onPointerLeave={() => onActive(null)}>
        {Array.from({ length: 11 }, (_, index) => (
          <span key={index} className="absolute inset-y-0 w-px bg-border/60" style={{ left: `${(((index + 1) / 12) * 100).toFixed(2)}%` }} />
        ))}
        <span className="absolute left-0 top-0 text-xs tabular-nums text-muted-foreground">{moneyText(max)}</span>
        {placed.map(({ row, at, value }) => (
          // The hit area is wider than the spike and as tall as the plot: a pointer aims at a day, not at 6 px.
          <span key={row.id} className="group absolute inset-y-0 -ml-2 flex w-4 items-end justify-center" style={{ left: `${(at * 100).toFixed(2)}%` }} onPointerEnter={() => onActive(row.id)} onClick={() => onActive(row.id)}>
            <span className={cn('block w-1.5 transition-colors', active === row.id ? 'bg-foreground' : 'bg-primary/70 group-hover:bg-primary')} style={{ height: `${Math.max((value / max) * 100, 2).toFixed(1)}%` }} />
          </span>
        ))}
        {current ? (
          <div
            role="tooltip"
            className={cn(TIP_CLASS, 'mb-1.5', current.at < 0.3 ? '' : current.at > 0.7 ? '-translate-x-full' : '-translate-x-1/2')}
            style={{ left: `${(current.at * 100).toFixed(2)}%`, bottom: `${Math.min(Math.max((current.value / max) * 100, 2), 70).toFixed(1)}%` }}
          >
            <TipValue>{moneyText(current.value)}</TipValue>
            <span className="line-clamp-3 block text-foreground">{label(current.row)}</span>
            {current.row.date ? dayText(current.row.date) : ''}
            {current.row.authority.name ? ` · ${current.row.authority.name}` : ''}
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 grid grid-cols-12 text-center text-xs text-muted-foreground">
        {months.map((month, index) => (
          <span key={month} className={cn(index % 2 === 1 && 'max-sm:invisible')}>
            {month}
          </span>
        ))}
      </div>
    </div>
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
  const months = shortMonths()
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
        {grid.years.some((row) => row.part) ? <span>{t`* an în curs, doar lunile complete`}</span> : null}
      </div>
    </figure>
  )
}

// ─────────────────────────────────────────────────── procedure mix by year ──

export interface ProcedureGroup {
  readonly key: string
  readonly label: string
  readonly className: string
  /** Whether a procedure type (as SEAP writes it, lower case) belongs here; the last group takes the rest. */
  readonly holds: (procedure: string) => boolean
}

/** How the year's contract awards were made, as shares of their number: a bar per year, the same groups in the same order. */
export function ProcedureYears({ years, groups, lead }: { readonly years: readonly ProcedureYear[]; readonly groups: readonly ProcedureGroup[]; /** The group whose share is written beside each bar. */ readonly lead: string }) {
  const { ref, tip, hide, bind } = useTip()
  const active = tip?.key ?? null
  const rows = years
    .filter((year) => year.total > 0)
    .map((year) => {
      const counts = groups.map(() => 0)
      for (const row of year.rows) {
        const at = groups.findIndex((group) => group.holds(row.key.trim().toLowerCase()))
        const slot = at === -1 ? groups.length - 1 : at
        counts[slot] = (counts[slot] ?? 0) + row.count
      }
      return { year: year.year, shares: counts.map((count) => count / year.total) }
    })
  const leadAt = groups.findIndex((group) => group.key === lead)
  const [activeYear, activeGroup] = active?.split(':') ?? []
  const current = rows.find((row) => String(row.year) === activeYear)
  const currentAt = groups.findIndex((group) => group.key === activeGroup)
  return (
    <figure>
      <figcaption className="sr-only">{t`Contractele atribuite pe tip de procedură, ca pondere din numărul fiecărui an`}</figcaption>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        {groups.map((group) => (
          <li key={group.key}>
            <LegendMark className={group.className}>{group.label}</LegendMark>
          </li>
        ))}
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
                    className={cn('block h-full min-w-1 outline-hidden transition-opacity focus-visible:ring-2 focus-visible:ring-ring', group.className, active !== null && active !== `${row.year}:${group.key}` && 'opacity-60')}
                    style={{ width: `${((row.shares[at] ?? 0) * 100).toFixed(2)}%` }}
                    aria-label={`${row.year}, ${group.label}: ${percentText(row.shares[at] ?? 0)}`}
                    {...bind(`${row.year}:${group.key}`)}
                  />
                ) : null,
              )}
            </span>
            <span className="text-right text-xs font-semibold tabular-nums text-foreground">{percentText(row.shares[leadAt] ?? 0)}</span>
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

// ───────────────────────────────────────────────────────── paired bars ──

/** Two shares of the same band side by side: of the number, and of the money. Each on the one 0–100% scale. */
export function PairedShare({ count, value }: { readonly count: number; readonly value: number }) {
  const bar = (share: number, className: string) => (
    <span className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-x-2">
      <span className="block h-2 bg-muted" aria-hidden="true">
        <span className={cn('block h-2', className)} style={{ width: `${Math.max(share * 100, 0.6).toFixed(1)}%` }} />
      </span>
      <span className="text-right text-xs tabular-nums text-foreground">{percentText(share)}</span>
    </span>
  )
  return (
    <span className="mt-1.5 grid gap-1">
      {bar(count, 'bg-muted-foreground/60')}
      {bar(value, 'bg-primary')}
    </span>
  )
}
