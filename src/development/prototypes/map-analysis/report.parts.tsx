import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { MapPin, Table as TableIcon } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import type { Axis } from './report.scale'
import { axisPosition } from './report.scale'
import { formatTick } from './report.format'

/**
 * The report's small shared pieces: a section, the charts' tooltip, the scale switch, the link to the map, the „show
 * all” button and the measured width every chart draws to.
 */

/** Every chart's horizontal room around its plot, so the histogram, the strip and the group strips line up. */
export const PLOT_LEFT = 44
export const PLOT_RIGHT = 16

export interface ElementSize {
  readonly width: number
  readonly height: number
}

/** An element's content box, measured in the browser (a ResizeObserver); 0 × 0 before the first measure. */
export function useElementSize<T extends HTMLElement>(): readonly [(element: T | null) => void, ElementSize] {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 })
  const observer = useRef<ResizeObserver | null>(null)
  const ref = useCallback((element: T | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!element || typeof ResizeObserver === 'undefined') return
    const next = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (!box) return
      const width = Math.round(box.width)
      const height = Math.round(box.height)
      setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }))
    })
    next.observe(element)
    observer.current = next
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])
  return [ref, size]
}

/** One of the report's four sections: a hairline above, a title, one line of what it answers, its controls. */
export function ReportSection({
  id,
  title,
  lead,
  controls,
  children,
}: Readonly<{ id: string; title: string; lead: string; controls?: ReactNode; children: ReactNode }>) {
  const headingId = useId()
  return (
    <section id={id} aria-labelledby={headingId} data-report-section={id} className="scroll-mt-4 border-t py-6 @2xl:py-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <h3 id={headingId} className="text-lg font-semibold">
            {title}
          </h3>
          <p className="text-sm text-muted-foreground">{lead}</p>
        </div>
        {controls ? <div className="flex flex-wrap items-center gap-2">{controls}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** A state a section shows in place of a chart: said plainly, never a blank. */
export function SectionNote({ children, className }: Readonly<{ children: ReactNode; className?: string }>) {
  return <p className={cn('max-w-prose border-l-2 border-border pl-3 text-sm text-muted-foreground', className)}>{children}</p>
}

/**
 * The charts' tooltip: beside the pointer, flipped to stay inside the chart. For the pointer only; the same facts are
 * in each chart's table or list.
 */
export function ChartTip({ x, y, boxWidth, children }: Readonly<{ x: number; y: number; boxWidth: number; children: ReactNode }>) {
  const toRight = x < boxWidth / 2
  const above = y > 76
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 w-max max-w-56 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md"
      style={{
        left: toRight ? Math.min(x + 12, Math.max(0, boxWidth - 120)) : undefined,
        right: toRight ? undefined : Math.max(0, boxWidth - x + 12),
        top: above ? y - 10 : y + 14,
        transform: above ? 'translateY(-100%)' : undefined,
      }}
    >
      {children}
    </div>
  )
}

/** A tooltip's lines: the value leads, the name follows, the rest is quiet. */
export function TipLines({ value, name, lines }: Readonly<{ value: string; name?: string; lines?: readonly (string | undefined)[] }>) {
  return (
    <>
      <p className="font-semibold tabular-nums">{value}</p>
      {name ? <p className="break-words">{name}</p> : null}
      {lines?.map((line) => (line ? <p key={line} className="text-muted-foreground tabular-nums">{line}</p> : null))}
    </>
  )
}

// The page's own segments (`MapViewerControls`): square, a quiet border, the chosen one filled in the text's colour.
const SEGMENT =
  'h-8 gap-1.5 rounded-none border-foreground/25 bg-background px-2.5 text-sm font-normal text-muted-foreground shadow-none hover:bg-background hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground data-[state=on]:hover:text-background'

export interface SegmentOption<V extends string> {
  readonly value: V
  readonly label: string
  readonly disabled?: boolean
}

export function Segments<V extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: Readonly<{ value: V; options: readonly SegmentOption<V>[]; onChange: (value: V) => void; label: string; className?: string }>) {
  return (
    <ToggleGroup type="single" variant="outline" value={value} onValueChange={(next) => next && onChange(next as V)} aria-label={label} className={cn('gap-0', className)}>
      {options.map((option, index) => (
        <ToggleGroupItem key={option.value} value={option.value} disabled={option.disabled} className={cn(SEGMENT, index > 0 && '-ml-px')}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Opens a chart's table: its equivalent for a screen reader, a keyboard, or a reader who wants the numbers. */
export function TableToggle({ open, onToggle, controls }: Readonly<{ open: boolean; onToggle: () => void; controls: string }>) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 border border-foreground/25 px-2.5 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
        open && 'bg-foreground text-background hover:text-background',
      )}
    >
      <TableIcon className="size-4" aria-hidden="true" />
      {t`Tabel`}
    </button>
  )
}

/** „Arată pe hartă”: selects the place and switches to the map view. */
export function MapLink({ name, onClick, className }: Readonly<{ name: string; onClick: () => void; className?: string }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t`Arată pe hartă: ${name}`}
      title={t`Arată pe hartă`}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <MapPin className="size-4" aria-hidden="true" />
    </button>
  )
}

export function ShowAllButton({ shown, total, expanded, onToggle }: Readonly<{ shown: number; total: number; expanded: boolean; onToggle: () => void }>) {
  if (total <= shown && !expanded) return null
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggle}
      className="mt-2 inline-flex h-9 items-center text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      {expanded ? t`Arată mai puține` : t`Arată toate (${total})`}
    </button>
  )
}

/** A value axis along the bottom of a plot: a baseline, ticks on round numbers, labels kept inside the chart. */
export function BottomAxis({
  axis,
  left,
  width,
  y,
  gridTop,
}: Readonly<{ axis: Axis; left: number; width: number; y: number; /** Draw quiet grid lines up to here. */ gridTop?: number }>) {
  return (
    <g>
      {axis.ticks.map((tick, index) => {
        const x = left + axisPosition(axis, tick) * width
        const first = index === 0 && x - left < 18
        const last = index === axis.ticks.length - 1 && left + width - x < 18
        return (
          <g key={tick}>
            {gridTop !== undefined ? <line x1={x} x2={x} y1={gridTop} y2={y} className="stroke-foreground/[0.07]" /> : null}
            <line x1={x} x2={x} y1={y} y2={y + 4} className="stroke-foreground/30" />
            <text x={x} y={y + 16} textAnchor={first ? 'start' : last ? 'end' : 'middle'} className="fill-muted-foreground text-[11px] tabular-nums">
              {formatTick(tick)}
            </text>
          </g>
        )
      })}
      <line x1={left} x2={left + width} y1={y} y2={y} className="stroke-foreground/30" />
    </g>
  )
}

/** The words under an axis: the unit, and that the scale is logarithmic when it is. */
export function axisCaption(unit: string | undefined, axis: Pick<Axis, 'scale'>): string {
  const log = axis.scale === 'log'
  if (unit) return log ? t`${unit}, scară logaritmică` : unit
  return log ? t`scară logaritmică` : ''
}
