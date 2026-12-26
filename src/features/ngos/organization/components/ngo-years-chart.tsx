import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { t } from '@lingui/core/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { formatNgoMoneyTick } from '@/features/ngos/hub/ngo-format'
import { ChartGridLines, ChartPeriodAxis, ChartRule, ChartTooltip, ChartValueTicks } from '@/features/statistics/components/charts/period-chart-parts'
import { CHART_HEIGHT, CHART_PLOT_CLASS, CHART_WIDTH, niceScale } from '@/features/statistics/lib/period-chart'
import { cn } from '@/lib/utils'
import { needsReview, resultOf, type YearPoint } from '../model'
import { money, resultLabel, yearReading } from '../year-reading'

/**
 * The NGO's years as the company profile draws its own (`CompanyYearsChart`):
 * revenue a wide pale bar, the year's result a narrow solid bar in front of it
 * from the same zero — a surplus above it, a deficit red and below it. Built
 * on the INS charts' parts (ticks in the gutter, HTML over a stretched SVG, a
 * rule and a tooltip on the year being read). A year with no statement on the
 * platform keeps its slot, shaded: unknown, never a zero. Nothing is read at
 * rest; pointing at a year (a tap; the arrow keys) reads its revenue, its
 * expenses and its result in a tooltip.
 */

const GUTTER = 56
const TOOLTIP_GAP = 12

/** The reading of a year: the pointer, a tap (held until a tap elsewhere) or the keyboard. */
function useYearReading(count: number) {
  const [selection, setSelection] = useState<{ readonly index: number; readonly held: boolean } | null>(null)
  const active = selection === null ? null : Math.min(selection.index, count - 1)
  const held = selection?.held ?? false
  const plotRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [tooltipLeft, setTooltipLeft] = useState(0)

  useEffect(() => {
    if (!held) return
    const release = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && plotRef.current?.contains(event.target)) return
      setSelection(null)
    }
    document.addEventListener('pointerdown', release)
    return () => document.removeEventListener('pointerdown', release)
  }, [held])

  useLayoutEffect(() => {
    const plot = plotRef.current
    const tooltip = tooltipRef.current
    if (active === null || !plot || !tooltip) return
    const width = plot.clientWidth
    const size = tooltip.offsetWidth
    const x = ((active + 0.5) / count) * width
    const right = x + TOOLTIP_GAP
    const left = x - TOOLTIP_GAP - size
    setTooltipLeft(right + size <= width ? right : left >= -GUTTER ? left : Math.min(Math.max(-GUTTER, x - size / 2), width - size))
  }, [active, count])

  const choose = (index: number | null, hold = false) =>
    setSelection((current) => {
      if (index === null) return current === null ? current : null
      return current && current.index === index && current.held === hold ? current : { index, held: hold }
    })
  const indexAt = (clientX: number) => {
    const rect = plotRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return count - 1
    return Math.min(count - 1, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * count)))
  }
  const handlers = {
    onPointerDown: (event: PointerEvent) => choose(indexAt(event.clientX), event.pointerType !== 'mouse'),
    onPointerMove: (event: PointerEvent) => choose(indexAt(event.clientX), event.pointerType !== 'mouse'),
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === 'mouse') choose(null)
    },
    onPointerCancel: (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') choose(null)
    },
    onFocus: () => {
      if (active === null) choose(count - 1)
    },
    onBlur: () => choose(null),
    onKeyDown: (event: KeyboardEvent) => {
      const from = active ?? count - 1
      const next =
        event.key === 'ArrowLeft'
          ? Math.max(0, active === null ? from : from - 1)
          : event.key === 'ArrowRight'
            ? Math.min(count - 1, active === null ? from : from + 1)
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? count - 1
                : undefined
      if (next !== undefined) {
        event.preventDefault()
        choose(next)
      } else if (event.key === 'Escape') {
        choose(null)
      }
    },
  }
  return { active, plotRef, tooltipRef, tooltipLeft, handlers }
}

/** First, last, and the years ending in 0 or 5 well clear of both. */
function yearTicks(years: readonly number[]): readonly number[] {
  const last = years.length - 1
  if (last < 1) return last === 0 ? [0] : []
  const inner = years.flatMap((year, index) => (year % 5 === 0 && index >= 3 && last - index >= 3 ? [index] : []))
  return [0, ...inner, last]
}

/** About `count` ticks over zero and the values; a small negative part takes only the room it needs, never half the plot (as the company chart's). */
function scaleOf(values: readonly number[], count: number): { readonly from: number; readonly to: number; readonly ticks: readonly number[] } {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  if (low < 0 && high > 0 && -low < high / 2) {
    const up = niceScale(0, high, count)
    const step = (up.ticks[1] ?? up.to) - (up.ticks[0] ?? 0) || up.to
    const from = Math.min(low * 1.15, -step / 10)
    const below = Array.from({ length: Math.floor(-from / step) }, (_, index) => -(index + 1) * step).reverse()
    return { from, to: up.to, ticks: [...below, ...up.ticks] }
  }
  return niceScale(low, high, count)
}

export function NgoYearsChart({ series, className }: { readonly series: readonly YearPoint[]; readonly className?: string }) {
  const count = series.length
  const { active, plotRef, tooltipRef, tooltipLeft, handlers } = useYearReading(count)
  const hintId = useId()
  if (count === 0) return null

  const years = series.map((point) => point.year)
  const results = series.map((point) => (point.statement ? resultOf(point.statement) : null))
  const lei = [...series.map((point) => point.revenue), ...results].filter((value): value is number => value !== null)
  const scale = scaleOf(lei, 4)
  const yAt = (value: number) => (1 - (value - scale.from) / (scale.to - scale.from)) * 100
  const slot = CHART_WIDTH / count
  const wide = Math.min(slot * 0.62, 34)
  const narrow = Math.min(slot * 0.26, 14)
  const centre = (index: number) => ((index + 0.5) / count) * 100
  const empty = (index: number) => !series[index]?.statement
  const surpluses = results.some((value) => value !== null && value >= 0)
  const deficits = results.some((value) => value !== null && value < 0)
  const range = years[0] === years[count - 1] ? String(years[0]) : `${years[0]}–${years[count - 1]}`
  const reading = active === null ? null : (series[active] ?? null)
  const readingResult = active === null ? null : (results[active] ?? null)

  return (
    <figure className={className}>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-primary/30" aria-hidden="true" />
          {t`Venituri totale`}
        </span>
        {surpluses ? (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-primary" aria-hidden="true" />
            {t`Excedent`}
          </span>
        ) : null}
        {deficits ? (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-destructive/70" aria-hidden="true" />
            {t`Deficit`}
          </span>
        ) : null}
        {series.some((point) => point.statement && point.revenue === null) ? (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] border border-dashed border-muted-foreground/60" aria-hidden="true" />
            {t`Fără cifră pe platformă`}
          </span>
        ) : null}
        {series.some((point) => !point.statement) ? (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-muted" aria-hidden="true" />
            {t`Fără situație pe platformă`}
          </span>
        ) : null}
      </figcaption>
      <div className="mt-4 pl-14">
        <div
          ref={plotRef}
          tabIndex={0}
          role="slider"
          aria-label={`${t`Venituri și rezultat pe an`}, ${range}`}
          aria-describedby={hintId}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={count - 1}
          aria-valuenow={active ?? count - 1}
          aria-valuetext={yearReading(series[active ?? count - 1]!)}
          className={cn(CHART_PLOT_CLASS, 'h-44 sm:h-52 lg:h-60')}
          {...handlers}
        >
          <span id={hintId} className="sr-only">
            {t`Săgețile stânga și dreapta trec de la un an la altul; Home și End duc la primul și la ultimul.`}
          </span>
          <ChartValueTicks ticks={scale.ticks} top={yAt} format={formatNgoMoneyTick} />
          <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} preserveAspectRatio="none" className="block size-full overflow-visible" aria-hidden="true">
            {years.map((year, index) =>
              empty(index) ? <rect key={`gap-${year}`} x={index * slot + 1} width={slot - 2} y={0} height={CHART_HEIGHT} className="fill-muted/60" /> : null,
            )}
            <ChartGridLines ticks={scale.ticks} top={yAt} emphasis={scale.from < 0 ? 0 : undefined} />
            {series.map((point, index) =>
              [
                { key: 'revenue', value: point.revenue, width: wide },
                { key: 'result', value: results[index] ?? null, width: narrow },
              ].map((bar) => {
                // A filed year whose form gives no revenue figure: a dashed mark on the zero line, never read as a zero.
                if (bar.key === 'revenue' && bar.value === null && point.statement) {
                  const zero = (yAt(0) * CHART_HEIGHT) / 100
                  const height = CHART_HEIGHT * 0.04
                  return (
                    <rect
                      key={`missing-${point.year}`}
                      x={index * slot + (slot - bar.width) / 2}
                      width={bar.width}
                      y={zero - height}
                      height={height}
                      data-bar="missing"
                      className={cn('fill-none stroke-muted-foreground/60', active !== null && active !== index && 'opacity-40')}
                      strokeDasharray="3 2"
                      vectorEffect="non-scaling-stroke"
                    />
                  )
                }
                if (bar.value === null || bar.value === 0) return null
                const from = yAt(Math.max(bar.value, 0))
                const to = yAt(Math.min(bar.value, 0))
                return (
                  <rect
                    key={`${bar.key}-${point.year}`}
                    x={index * slot + (slot - bar.width) / 2}
                    width={bar.width}
                    y={(from * CHART_HEIGHT) / 100}
                    height={Math.max(((to - from) * CHART_HEIGHT) / 100, 0.8)}
                    data-bar={bar.key}
                    className={cn(
                      'transition-opacity',
                      bar.key === 'revenue' ? 'fill-primary/30' : bar.value < 0 ? 'fill-destructive/70' : 'fill-primary',
                      active !== null && active !== index && 'opacity-40',
                    )}
                  />
                )
              }),
            )}
          </svg>
          {active !== null && reading ? (
            <>
              <ChartRule left={centre(active)} />
              <ChartTooltip tooltipRef={tooltipRef} left={tooltipLeft}>
                <MonoLabel className="block text-muted-foreground">{reading.year}</MonoLabel>
                {reading.statement ? (
                  <dl className="mt-2 grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1">
                    <dt className="flex items-center gap-1.5">
                      <span className="size-2 rounded-[2px] bg-primary/30" />
                      {t`Venituri totale`}
                    </dt>
                    <dd className="text-right font-medium tabular-nums">{money(reading.revenue)}</dd>
                    <dt className="flex items-center gap-1.5">
                      <span className="size-2" />
                      {t`Cheltuieli totale`}
                    </dt>
                    <dd className="text-right font-medium tabular-nums">{money(reading.expenses)}</dd>
                    <dt className="flex items-center gap-1.5">
                      <span className={cn('size-2 rounded-[2px]', readingResult !== null && readingResult < 0 ? 'bg-destructive/70' : 'bg-primary')} />
                      {resultLabel(readingResult)}
                    </dt>
                    <dd className={cn('text-right font-medium tabular-nums', readingResult !== null && readingResult < 0 && 'text-destructive')}>
                      {money(readingResult === null ? null : Math.abs(readingResult))}
                    </dd>
                  </dl>
                ) : (
                  <p className="mt-2 text-muted-foreground">{t`Nicio situație pe platformă pentru acest an`}</p>
                )}
                {reading.statement && needsReview(reading.statement) ? (
                  <p className="mt-2 border-t pt-1.5 text-amber-800 dark:text-amber-300">{t`Venituri de verificat`}</p>
                ) : null}
              </ChartTooltip>
            </>
          ) : null}
        </div>
        <ChartPeriodAxis periods={years.map(String)} ticks={yearTicks(years)} left={centre} active={active} />
      </div>
    </figure>
  )
}
