import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { CountUpValue } from '@/features/landing/components/count-up'
import type { NumberLocale } from '@/features/landing/lib/national-facts'
import { cn } from '@/lib/utils'
import type { StatisticsHubIndicator } from '@/schemas/statistics'
import { describeValueStatus } from '../../lib/value-status'
import { HubSparkline } from './hub-charts'
import { useIndicatorLabel } from './hub-labels'
import { formatIndicatorValue } from '../../lib/units'
import { formatHubPeriod } from '../../lib/period'
import { indicatorDetailSearch } from '../../lib/hub-indicators'

// ───────────────────────────────────────────────────── figures band ──

export type HubFact = {
  readonly key: string
  readonly value: number
  /** Decimal places, as the source published them. */
  readonly digits: number
  /** `%` sits against the figure; a word („lei") sits after it, a step quieter. */
  readonly unit?: string
  readonly label: ReactNode
  readonly note: ReactNode
  /** Wraps the term in its link; the caller owns the route. */
  readonly link: (label: ReactNode, className: string) => ReactNode
  /** This tile's own arrow, where its link goes elsewhere than the band's other tiles (another page, a part above). */
  readonly arrow?: boolean | 'down'
}

/** A band of fewer than four figures spreads them over the width rather than leaving cells empty. */
const FIGURE_COLUMNS: Readonly<Record<number, string>> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 lg:grid-cols-3',
}

/**
 * Up to four figures, a description list with the value on top. Counts up on
 * arrival. Each cell is `div > dt + dd` — the only content the `dl` model
 * allows — with the term as the link, so the pairing survives assistive
 * technology and the whole cell still answers hover.
 */
export function HubFiguresBand({
  facts,
  locale,
  className,
  plain = false,
  arrow = false,
}: {
  readonly facts: readonly HubFact[]
  readonly locale: NumberLocale
  readonly className?: string
  /** A page whose labels and notes are words sets them as plain text in their own casing, not as mono capitals. */
  readonly plain?: boolean
  /**
   * The landing's cue that a tile leads somewhere: an arrow in its corner, decorative, drawn only on a tile
   * whose label is a link (`group-has-[dt>a:first-child]`: a link in the note does not count), with the landing's rule for when it shows
   * (`national-facts-band.tsx`): on hover or focus where a pointer hovers, always on a touch screen. `'down'` for
   * tiles that jump to a band of the same page, as the national budget's do.
   */
  readonly arrow?: boolean | 'down'
}) {
  return (
    <dl className={cn('grid', FIGURE_COLUMNS[facts.length] ?? 'grid-cols-2 lg:grid-cols-4', className)}>
      {facts.map((fact, index) => (
        <div
          key={fact.key}
          data-reveal
          className={cn(
            'group relative flex flex-col px-5 py-6 transition-colors hover:bg-muted/40 sm:py-7',
            index % 2 === 1 && 'border-l',
            index >= 2 && 'border-t lg:border-t-0',
            index >= 1 && 'lg:border-l',
          )}
        >
          <dt className="order-2 mt-2.5 flex flex-1 flex-col">
            {fact.link(
              plain ? (
                <span className="block text-sm font-medium leading-snug text-foreground">{fact.label}</span>
              ) : (
                <MonoLabel className="block leading-relaxed text-foreground">{fact.label}</MonoLabel>
              ),
              'after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring',
            )}
            {fact.note ? (
              plain ? (
                <span className="mt-auto block pt-3 text-xs leading-relaxed text-muted-foreground">{fact.note}</span>
              ) : (
                <MonoLabel className="mt-auto block pt-3 leading-relaxed text-muted-foreground">{fact.note}</MonoLabel>
              )
            ) : null}
            {(fact.arrow ?? arrow) ? <FigureArrow down={(fact.arrow ?? arrow) === 'down'} /> : null}
          </dt>
          <dd className="order-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-4xl">
            <CountUpValue value={fact.value} digits={fact.digits} locale={locale} />
            {fact.unit === '%' ? (
              '%'
            ) : fact.unit ? (
              <span className="ml-1.5 text-base font-medium tracking-normal text-muted-foreground sm:text-xl">{fact.unit}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function FigureArrow({ down }: { readonly down: boolean }) {
  const Arrow = down ? ArrowDown : ArrowUpRight
  return (
    <Arrow
      aria-hidden="true"
      className="pointer-events-none absolute right-2 top-2 hidden size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 group-has-[dt>a:first-child]:block motion-reduce:transition-none [@media(hover:none)]:opacity-100"
    />
  )
}

// ─────────────────────────────────────────────────── figure rows ──

/** One national indicator per row: label and period, the sparkline, the value. */
export function HubFigureRows({
  indicators,
  className,
}: {
  readonly indicators: readonly StatisticsHubIndicator[]
  readonly className?: string
}) {
  const labelOf = useIndicatorLabel()
  return (
    <ol className={cn('divide-y divide-border/70 border-y border-border/70', className)}>
      {indicators.map((indicator) => {
        const formatted = formatIndicatorValue(indicator)
        return (
          <li key={indicator.code}>
            <Link
              to="/ins/seturi/$cod"
              params={{ cod: indicator.code }}
              search={indicatorDetailSearch(indicator)}
              className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-3 transition-colors hover:bg-muted/40 sm:grid-cols-[1fr_6rem_8.5rem]"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm text-foreground">{labelOf(indicator)}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {indicator.period ? formatHubPeriod(indicator.period) : '—'} · <span className="font-mono">{indicator.code}</span>
                  {indicator.valueStatus ? ` · ${describeValueStatus(indicator.valueStatus)}` : null}
                </span>
              </span>
              {/* The INS series colour: the chart the row opens draws the same line. */}
              <span className="hidden justify-self-end text-chart-sky sm:block">
                {indicator.series.length > 1 ? <HubSparkline points={indicator.series} width={96} height={24} /> : null}
              </span>
              <span className="text-right">
                {formatted ? (
                  <>
                    <span className="block text-base font-semibold tabular-nums tracking-tight text-foreground">{formatted.value}</span>
                    {formatted.unit ? <span className="block text-xs text-muted-foreground">{formatted.unit}</span> : null}
                  </>
                ) : (
                  <span className="block text-xs text-muted-foreground">—</span>
                )}
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
