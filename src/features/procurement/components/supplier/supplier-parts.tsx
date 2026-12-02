import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import { MarkTip, TipLines } from '../profile/mark-tip'

/**
 * The supplier page's shared parts, in the company profile's and the national
 * budget page's language: an unnumbered band whose title carries its one
 * caveat marker and ends with its way into the analysis, a share strip with a
 * text legend, rows with an inline fill, and the links into
 * `/procurement/analytics`.
 */

/** The two populations' colours, the same wherever both are drawn: direct purchases navy, contract awards the neutral step. */
export const DIRECT_FILL = 'bg-primary'
export const CONTRACT_FILL = 'bg-chart-2'
export const DIRECT_INK = 'text-primary'
export const CONTRACT_INK = 'text-chart-2'

/** A list's caption, in plain text (not mono capitals). */
export const CAPTION_CLASS = 'block text-sm font-semibold text-foreground'
export const QUIET_NOTE_CLASS = 'text-xs leading-relaxed text-muted-foreground'
export const EMPTY_CLASS = 'border-y py-4 text-sm text-muted-foreground'
export const OUT_LINK_CLASS = 'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

/** A quiet link under a row or a list: what it opens, then the arrow. */
export const QUIET_LINK_CLASS =
  'inline-flex items-center gap-0.5 rounded-[1px] text-xs text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * A link into the analytics page on one question (`lib/supplier-links.ts`). `hint` says where it leads, on a
 * pointer and to assistive technology after the link's own words, as the company profile's facts do. A question the
 * analytics page cannot answer exactly has no address: the words then stand unlinked.
 */
export function AnalyticsLink({
  search,
  hint,
  kind,
  className,
  children,
}: {
  readonly search: AnalyticsUrlSearch | null
  readonly hint: string
  /** What kind of question the link asks: names the link in the DOM, for tests. */
  readonly kind: string
  readonly className?: string
  readonly children: ReactNode
}) {
  if (!search) return <>{children}</>
  return (
    <Link to="/procurement/analytics" search={search} title={hint} data-analytics-link={kind} className={className}>
      {children}
      <span className="sr-only"> ({hint})</span>
    </Link>
  )
}

/** A band's way into the analysis, carrying the band's own filters. */
export interface BandAnalysis {
  readonly search: AnalyticsUrlSearch | null
  readonly hint: string
  readonly kind: string
}

/** One band: the company profile's frame, a title, and — behind one marker beside it — everything a reader must know to not misread the figures. */
export function Band({
  id,
  title,
  lede,
  note,
  noteLabel,
  aside,
  analysis,
  last = false,
  idPrefix = 'supplier',
  children,
}: {
  readonly id: string
  readonly title: ReactNode
  /** One computed sentence at most; none when the data has nothing worth saying. */
  readonly lede?: ReactNode
  /** The band's caveats, behind its marker. */
  readonly note?: ReactNode
  readonly noteLabel?: string
  readonly aside?: ReactNode
  /** The band's question in the analysis: „Vezi în analiză", at the band's foot. */
  readonly analysis?: BandAnalysis
  readonly last?: boolean
  /** The page's own prefix for the title's id (`supplier-clienti-title`, `institution-ani-title`). */
  readonly idPrefix?: string
  readonly children: ReactNode
}) {
  const titleId = `${idPrefix}-${id}-title`
  return (
    <section id={id} className={cn('scroll-mt-14', !last && 'border-b')} aria-labelledby={titleId}>
      <RuledFrame className="py-12 sm:py-16">
        <HubSectionHead
          titleId={titleId}
          title={
            <span className="inline-flex items-center gap-2">
              {title}
              {note ? <HubInfoNote label={noteLabel ?? t`Despre aceste cifre`}>{note}</HubInfoNote> : null}
            </span>
          }
          lede={lede}
          aside={aside}
        />
        <div className="mt-8">{children}</div>
        {analysis?.search ? (
          <div className="mt-6 flex justify-end">
            <AnalyticsLink search={analysis.search} hint={analysis.hint} kind={analysis.kind} className={OUT_LINK_CLASS}>
              <Trans>Vezi în analiză</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </AnalyticsLink>
          </div>
        ) : null}
      </RuledFrame>
    </section>
  )
}

export interface StripSegment {
  readonly key: string
  readonly label: string
  /** 0..1 of the strip. */
  readonly fraction: number
  /** What the legend prints after the label. */
  readonly figure: string
  readonly rest?: boolean
}

const STRIP_TONES = ['bg-primary', 'bg-primary/75', 'bg-primary/55', 'bg-primary/40', 'bg-primary/25'] as const
const REST_TONE = 'bg-muted-foreground/25'

/**
 * Parts of a whole as one strip, largest first, the rest grey; under it the
 * same parts as a legend.
 */
export function ShareStrip({
  segments,
  label,
  className,
  track = false,
}: {
  readonly segments: readonly StripSegment[]
  readonly label: string
  readonly className?: string
  /** Leave the parts not drawn as an unlabelled track (no figure the API does not serve), instead of a „rest" segment. */
  readonly track?: boolean
}) {
  const shown = segments.filter((segment) => segment.fraction > 0)
  if (shown.length === 0) return null
  let tone = 0
  const toned = shown.map((segment) => ({ segment, tone: segment.rest ? REST_TONE : (STRIP_TONES[Math.min(tone++, STRIP_TONES.length - 1)] ?? REST_TONE) }))
  return (
    <div className={className}>
      {/* Each part says its name and figure in a tooltip and as its name; its target is taller than the strip, so a thin strip is not a thin target. */}
      <div className={cn('flex w-full', track && 'rounded-[2px] bg-muted')} role="group" aria-label={label}>
        {toned.map(({ segment, tone: fill }) => (
          <MarkTip key={segment.key} tip={<TipLines value={segment.figure} label={segment.label} />}>
            <button
              type="button"
              aria-label={`${segment.label}: ${segment.figure}`}
              className="group -my-2 block min-w-[3px] py-2 pr-px outline-none last:pr-0"
              style={{ width: `${(segment.fraction * 100).toFixed(2)}%` }}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'block h-3 w-full group-first:rounded-l-[2px] group-last:rounded-r-[2px] group-hover:opacity-80 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-1 group-data-[state$=open]:opacity-80',
                  fill,
                )}
              />
            </button>
          </MarkTip>
        ))}
      </div>
      {/* The legend, for the eye: the parts above carry the same names and figures. */}
      <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        {toned.map(({ segment, tone: fill }) => (
          <li key={segment.key} className="inline-flex min-w-0 items-center gap-1.5">
            <span className={cn('size-2 shrink-0 rounded-[1px]', fill)} aria-hidden="true" />
            <span className="max-w-56 truncate">{segment.label}</span>
            <span className="font-medium tabular-nums text-foreground">{segment.figure}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface FillRow {
  readonly key: string
  readonly label: ReactNode
  /** Under the label, quiet. */
  readonly meta?: ReactNode
  readonly figure: ReactNode
  /** 0..1 of the widest row; null draws no bar. */
  readonly fraction: number | null
  readonly strong?: boolean
}

/** Rows in their own order (a scale's steps, a ranking), each with an inline fill: the site's ranked-list row. */
export function FillRows({
  rows,
  fill = 'bg-primary/70',
  className,
  label,
}: {
  readonly rows: readonly FillRow[]
  readonly fill?: string
  readonly className?: string
  readonly label?: string
}) {
  return (
    <ol aria-label={label} className={cn('divide-y divide-border/70 border-y border-border/70', className)}>
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1 py-2.5">
          <span className="min-w-0">
            <span className={cn('block text-sm leading-snug text-foreground', row.strong && 'font-semibold')}>{row.label}</span>
            {row.fraction !== null && row.fraction > 0 ? (
              <span className="mt-1 block h-1 bg-muted" aria-hidden="true">
                <span className={cn('block h-1', fill)} style={{ width: `${Math.min(Math.max(row.fraction * 100, 0.8), 100).toFixed(1)}%` }} />
              </span>
            ) : null}
            {row.meta ? <span className="mt-1 block text-xs leading-snug tabular-nums text-muted-foreground">{row.meta}</span> : null}
          </span>
          <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">{row.figure}</span>
        </li>
      ))}
    </ol>
  )
}

/** A figure with what it is and short notes under it: the national budget page's `Stat`. */
export function Stat({
  value,
  unit,
  label,
  notes,
  ink,
}: {
  readonly value: string
  readonly unit?: string
  readonly label: ReactNode
  readonly notes?: readonly ReactNode[]
  readonly ink?: string
}) {
  const lines = (notes ?? []).filter(Boolean)
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-baseline gap-x-1.5 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
        {value}
        {unit ? <span className="whitespace-nowrap text-sm font-medium tracking-normal text-muted-foreground">{unit}</span> : null}
      </p>
      <p className="mt-2 flex items-center gap-2 text-sm font-medium">
        {ink ? <span className={cn('size-2 shrink-0 rounded-[1px]', ink)} aria-hidden="true" /> : null}
        {label}
      </p>
      {lines.length > 0 ? (
        <p className={cn('mt-1.5', QUIET_NOTE_CLASS)}>
          {lines.map((line, index) => (
            <span key={index} className="block">
              {line}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  )
}
