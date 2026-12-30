import { useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { countText, moneyFigure, moneyText, monthText, percentText } from '../../lib/home-format'
import { shortMonthNames } from '../../lib/home-month-names'
import { PROCEDURE_OPEN, PROCEDURE_SIMPLIFIED, PROCEDURE_UNPUBLISHED, procedureShare, squarify, type MonthGrid, type ProcedureYear, type ValueBand } from '../../lib/home-trends'
import { PROCEDURE_TONES } from '../../lib/procedure-tones'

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
  const cells = grid.years.flatMap((row) => row.cells).filter((cell) => cell !== null)
  const current = cells.find((cell) => cell.month === tip?.key) ?? null
  const active = current?.month ?? null
  // One tab stop for the grid: the month last focused, at first the largest. The arrows go to the month before or after, and to
  // the same month of the other year; the tooltip follows the focus.
  const [focused, setFocused] = useState<string | null>(null)
  const stop = (cells.find((cell) => cell.month === focused) ?? cells.find((cell) => cell.value === grid.max) ?? cells[0])?.month
  const move = (event: KeyboardEvent<HTMLElement>, month: string) => {
    // An arrow with one of these is the browser's: Alt and ← goes back.
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const place = cells.findIndex((cell) => cell.month === month)
    const inYear = (years: number) => `${Number(month.slice(0, 4)) + years}${month.slice(4)}`
    const beside: Readonly<Record<string, string | undefined>> = { ArrowLeft: cells[place - 1]?.month, ArrowRight: cells[place + 1]?.month, ArrowUp: inYear(-1), ArrowDown: inYear(1) }
    const mark = ref.current?.querySelector<HTMLElement>(`[data-cell="${beside[event.key]}"]`)
    if (!mark) return
    event.preventDefault()
    mark.focus()
  }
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
                    data-cell={cell.month}
                    tabIndex={cell.month === stop ? 0 : -1}
                    onFocus={(event) => {
                      setFocused(cell.month)
                      bind(cell.month).onFocus(event)
                    }}
                    onKeyDown={(event) => move(event, cell.month)}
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
        {grid.years.some((row) => row.part) ? <span>{t`* an incomplet, fără total`}</span> : null}
      </div>
    </figure>
  )
}

// ─────────────────────────────────────────────────── procedure mix by year ──

const PROCEDURE_FILLS = {
  open: PROCEDURE_TONES[PROCEDURE_OPEN],
  simplified: PROCEDURE_TONES[PROCEDURE_SIMPLIFIED],
  unpublished: PROCEDURE_TONES[PROCEDURE_UNPUBLISHED],
  other: 'bg-muted-foreground/30',
} as const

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
