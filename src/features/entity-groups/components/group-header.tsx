import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { Calendar, ChevronDown, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { Skeleton } from '@/components/ui/skeleton'
import {
  CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME,
} from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { ChallengeEntityReportControls, type ChallengeEntityReportControlsChange } from '@/features/challenges/components/analysis/challenge-entity-report-controls'
import { cn, formatNumber } from '@/lib/utils'
import { defaultYearRange } from '@/schemas/chart-defaults'
import type { ReportPeriodInput } from '@/schemas/reporting'
import { groupPopulationQueryOptions, type GroupFilterBase } from '../api/group-queries'
import type { GroupView } from '../lib/group-search'

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'
const YEARS = Array.from({ length: defaultYearRange.end - defaultYearRange.start + 1 }, (_, index) => defaultYearRange.end - index)
/** As the entity header: the bar shows past this scroll depth while the reader scrolls down. */
const COMPACT_BAR_SHOW_AFTER = 320

type GroupHeaderProps = {
  readonly title: string
  /** The automatic title, shown under a given name. */
  readonly automaticLine: string | null
  readonly base: GroupFilterBase
  readonly reportPeriod: ReportPeriodInput
  readonly periodLabel: string
  readonly view: GroupView
  readonly locale: 'ro' | 'en'
  readonly onControlsChange: (patch: ChallengeEntityReportControlsChange) => void
  readonly onToggleMeasure: () => void
}

/** The group's header in the entity header's form: the whole title, a facts line, the period and measure controls. */
export function GroupHeader({ title, automaticLine, base, reportPeriod, periodLabel, view, locale, onControlsChange, onToggleMeasure }: GroupHeaderProps) {
  const heroRef = useRef<HTMLElement | null>(null)
  const bar = useCompactBar(heroRef)
  const barVisible = bar?.visible === true
  const renderControls = () => (
    <ChallengeEntityReportControls
      locale={locale}
      periodType={view.periodType}
      selectedYear={view.year}
      quarter={view.quarter}
      month={view.month}
      availableYears={YEARS}
      reportType={view.reportType}
      reportTypeOptions={['PRINCIPAL_AGGREGATED', 'DETAILED']}
      reportCopyVariant="entity"
      onChange={onControlsChange}
    />
  )

  return (
    <>
      {bar === null ? null : (
        <div
          data-testid="entity-group-compact-header"
          aria-hidden={!barVisible}
          inert={barVisible ? undefined : true}
          className={cn(
            'fixed top-0 z-40 overflow-hidden rounded-b-[20px] shadow-lg backdrop-blur-xl will-change-[translate,opacity]',
            'transition-[opacity,translate] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:transition-opacity',
            barVisible ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none -translate-y-5 opacity-0',
          )}
          style={{ left: bar.left, width: bar.width }}
        >
          <div className="flex h-12 w-full items-center gap-3 rounded-b-[20px] border-x border-b border-border/50 bg-linear-to-br from-background/92 via-background/88 to-primary/[0.08] px-4 supports-[backdrop-filter]:bg-background/78 sm:px-5">
            <button
              type="button"
              onClick={scrollToTop}
              title={title}
              className="min-w-0 flex-1 truncate text-left text-sm font-semibold tracking-tight text-foreground touch-manipulation transition-colors hover:text-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              {title}
            </button>
            <PeriodPopover periodLabel={periodLabel} renderControls={renderControls} compact />
          </div>
        </div>
      )}

      <section ref={heroRef} aria-hidden={barVisible} inert={barVisible ? true : undefined} className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
        <div className={CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME}>
          <div className="space-y-2">
            {/* The whole title, never clamped (owner's entity-header decision, 29 Nov). */}
            <h1 className="scroll-mt-24 text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl">{title}</h1>
            <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
              {automaticLine === null ? null : (
                <>
                  <span>{automaticLine}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <GroupPopulation base={base} reportPeriod={reportPeriod} />
              <span>{periodLabel}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PeriodPopover periodLabel={periodLabel} renderControls={renderControls} />
            <Button type="button" variant="outline" size="sm" className={PILL} aria-pressed={view.measure === 'per_capita'} onClick={onToggleMeasure}>
              <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {view.measure === 'total' ? t`Arată per capita` : t`Arată total`}
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}

/** The combined population and its separator; nothing when the API gives none (never the members' rows added up). */
function GroupPopulation({ base, reportPeriod }: { readonly base: GroupFilterBase; readonly reportPeriod: ReportPeriodInput }) {
  const population = useQuery(groupPopulationQueryOptions(base, reportPeriod))
  if (population.isError) {
    return (
      <>
        <span>
          {t`Populația nu s-a putut citi.`}{' '}
          <button
            type="button"
            onClick={() => void population.refetch()}
            className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            {t`Încearcă din nou`}
          </button>
        </span>
        <span aria-hidden="true">·</span>
      </>
    )
  }
  if (population.data === undefined) {
    return (
      <>
        <Skeleton className="inline-block h-4 w-28 align-middle" />
        <span aria-hidden="true">·</span>
      </>
    )
  }
  if (population.data === null) return null
  return (
    <>
      <span>{`${formatNumber(population.data, 'standard')} ${t`locuitori`}`}</span>
      <span aria-hidden="true">·</span>
    </>
  )
}

function PeriodPopover({ periodLabel, renderControls, compact = false }: { readonly periodLabel: string; readonly renderControls: () => ReactNode; readonly compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const icon = compact ? 'h-3 w-3 shrink-0' : 'h-4 w-4 shrink-0'
  return (
    <ResponsivePopover
      open={open}
      onOpenChange={setOpen}
      align={compact ? 'end' : 'start'}
      mobileSide="bottom"
      title={t`Perioadă și tip de raport`}
      className="min-h-0 max-h-[70vh] sm:w-auto sm:p-0"
      trigger={
        <button
          type="button"
          aria-label={`${periodLabel} — ${t`Deschide filtrele de raportare`}`}
          className={
            compact
              ? 'inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2.5 py-1 text-sm font-semibold text-foreground tabular-nums transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60'
              : 'inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground tabular-nums transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:justify-start'
          }
        >
          <Calendar className={icon} aria-hidden="true" />
          <span>{periodLabel}</span>
          <ChevronDown className={icon} aria-hidden="true" />
        </button>
      }
      content={open ? renderControls() : null}
    />
  )
}

function scrollToTop() {
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
}

type CompactBar = { readonly visible: boolean; readonly left: number; readonly width: number }

/**
 * The entity header's scroll rule, kept local (its bar is not exported): past 320 px and scrolling down, a one-line bar
 * over the hero's column; scrolling up hides it. Null until first shown, so the server renders none.
 */
function useCompactBar(heroRef: RefObject<HTMLElement | null>): CompactBar | null {
  const [bar, setBar] = useState<CompactBar | null>(null)
  useEffect(() => {
    let frame: number | null = null
    let lastY = window.scrollY
    const update = () => {
      frame = null
      const y = window.scrollY
      const show = y > COMPACT_BAR_SHOW_AFTER && y > lastY
      lastY = y
      const rect = heroRef.current?.getBoundingClientRect()
      setBar((current) => {
        if (!show) return current?.visible ? { ...current, visible: false } : current
        if (rect === undefined || rect.width <= 0) return current
        if (current?.visible && current.left === rect.left && current.width === rect.width) return current
        return { visible: true, left: rect.left, width: rect.width }
      })
    }
    const onScroll = () => {
      if (frame === null) frame = window.requestAnimationFrame(update)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [heroRef])
  return bar
}
