import { useId, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { MapPin, Table as TableIcon } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { formatTick } from '../stats/format'
import { axisPosition, type Axis } from '../stats/scale'

/** The report's small shared pieces: a section, the charts' tooltip, the segments, the link to the map, „show all”. */

/** One of the report's sections: a hairline above, a title, one line of what it answers, its controls. */
export function ReportSection({
  id,
  title,
  lead,
  controls,
  children,
}: Readonly<{ id: string; title: string; lead: string; controls?: ReactNode; children: ReactNode }>) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} data-report-section={id} className="scroll-mt-4 border-t py-6 @2xl:py-8">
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
 * in each chart's table or list. A chart that keeps it mounted between points hides it with `hidden` (a node added or
 * removed under the page's `:has()` rules recalculates the style of the whole page).
 */
export function ChartTip({ x, y, boxWidth, hidden = false, children }: Readonly<{ x: number; y: number; boxWidth: number; hidden?: boolean; children: ReactNode }>) {
  const toRight = x < boxWidth / 2
  const above = y > 76
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute z-10 w-max max-w-56 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md',
        hidden && 'invisible',
      )}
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

/**
 * A tooltip's lines: the value leads, the name follows, the rest is quiet. Each line keeps its element from one point to
 * the next (an empty one is hidden), so moving between points changes only text.
 */
export function TipLines({ value, name, lines }: Readonly<{ value: string; name?: string; lines?: readonly (string | undefined)[] }>) {
  return (
    <>
      <p className="font-semibold tabular-nums">{value}</p>
      {name !== undefined ? <p className="break-words">{name}</p> : null}
      {lines?.map((line, index) => (
        <p key={index} hidden={!line} className="text-muted-foreground tabular-nums">
          {line}
        </p>
      ))}
    </>
  )
}

// The map page's own segments: square, a quiet border, the chosen one filled in the text's colour.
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
        <ToggleGroupItem key={option.value} value={option.value} data-value={option.value} disabled={option.disabled} className={cn(SEGMENT, index > 0 && '-ml-px')}>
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
      {t`Table`}
    </button>
  )
}

/** „Arată pe hartă”: selects the place on the map, on the analysed series. */
export function MapLink({ name, onClick, className }: Readonly<{ name: string; onClick: () => void; className?: string }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t`Show on the map: ${name}`}
      title={t`Show on the map`}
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
      {expanded ? t`Show fewer` : t`Show all (${total})`}
    </button>
  )
}

/** A value axis along the bottom of a plot: a baseline, ticks on round numbers, labels kept inside the chart. */
export function BottomAxis({
  axis,
  left,
  width,
  y,
  format = formatTick,
}: Readonly<{ axis: Axis; left: number; width: number; y: number; format?: (value: number) => string }>) {
  return (
    <g>
      {axis.ticks.map((tick, index) => {
        const x = left + axisPosition(axis, tick) * width
        const first = index === 0 && x - left < 18
        const last = index === axis.ticks.length - 1 && left + width - x < 18
        return (
          <g key={tick}>
            <line x1={x} x2={x} y1={y} y2={y + 4} className="stroke-foreground/30" />
            <text x={x} y={y + 16} textAnchor={first ? 'start' : last ? 'end' : 'middle'} className="fill-muted-foreground text-[11px] tabular-nums">
              {format(tick)}
            </text>
          </g>
        )
      })}
      <line x1={left} x2={left + width} y1={y} y2={y} className="stroke-foreground/30" />
    </g>
  )
}
