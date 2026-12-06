import { EntityPopulationBadge } from '@/components/entities/entity-population-badge'
import type { MouseEvent, ReactNode } from 'react'
import { Calendar, ChevronDown, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Badge } from '@/components/ui/badge'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { EntityNotificationBell } from '@/features/notifications/components/EntityNotificationBell'
import { FUNKY_NOTIFICATION_ENTITY_UPDATES } from '@/features/notifications/campaign-notification-keys'
import type { EntityDetailsData } from '@/lib/api/entities'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import {
  ChallengeEntityViewMenu,
  type ChallengeEntityViewOption,
  VIEW_ICONS,
} from './challenge-entity-view-menu'
import type { ChallengeEntityAnalysisView } from '@/features/challenges/schemas/challenge-entity-analysis-route-search-schema'
import { cn } from '@/lib/utils'
import {
  CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_ATTACHED_CLASS_NAME,
} from './challenge-entity-analysis-frames'
import type { ChallengeLocale } from '../../types'
import type { GqlReportType } from '@/schemas/reporting'
import { ChallengeEntityLatestReportLine } from './challenge-entity-latest-report-line'
import { HubWayHome } from '@/features/statistics/components/hub/hub-chrome'

type ChallengeEntityAnalysisHeaderProps = {
  readonly entity: Pick<EntityDetailsData, 'name' | 'cui' | 'is_uat' | 'is_territorial_executive' | 'uat' | 'annualPopulation'>
  readonly reportControlsLabel: string
  readonly renderReportControls: () => ReactNode
  readonly activeView: ChallengeEntityAnalysisView
  readonly availableViews: readonly ChallengeEntityViewOption[]
  readonly onViewChange: (view: ChallengeEntityAnalysisView) => void
  readonly showInflationBadge?: boolean
  readonly languageQuery?: ChallengeLocale
  /** The report type and main creditor the page's figures and reports list use: the newest report's month is theirs. */
  readonly reportType?: GqlReportType
  readonly mainCreditorCui?: string
}

const COMPACT_HEADER_SHOW_THRESHOLD = 320

const HEADER_COPY = {
  ro: {
    inhabitants: 'locuitori',
    openReportControls: 'Deschide filtrele de raportare',
    viewMenuTitle: 'Alege Vizualizarea',
    openViewMenu: 'Alege vizualizarea entității',
  },
  en: {
    inhabitants: 'inhabitants',
    openReportControls: 'Open reporting filters',
    viewMenuTitle: 'Choose View',
    openViewMenu: 'Choose entity view',
  },
} as const

const NOTIFICATION_TRIGGER_BASE =
  '!shrink-0 !rounded-full !border !border-border/60 !bg-muted/40 !text-foreground !shadow-2xs hover:!bg-muted/70 hover:!text-muted-foreground focus-visible:!outline-none focus-visible:!ring-2 focus-visible:!ring-primary/60'

const HERO_NOTIFICATION_TRIGGER = `!h-9 !w-9 ${NOTIFICATION_TRIGGER_BASE}`

// The head writes the same name (`entity-share-seo.ts`): one formatter for both.
const normalizeDisplayText = (value: string, locale: ChallengeLocale | undefined): string =>
  formatEntityDisplayName(value, locale)

// „Acasă" and the list keep only the language.
const keepLanguage = (previous: Record<string, unknown>) => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

export function ChallengeEntityAnalysisHeader({
  entity,
  reportControlsLabel,
  renderReportControls,
  activeView,
  availableViews,
  onViewChange,
  showInflationBadge = false,
  languageQuery,
  reportType,
  mainCreditorCui,
}: ChallengeEntityAnalysisHeaderProps) {
  const locale = languageQuery === 'en' ? 'en' : 'ro'
  const copy = HEADER_COPY[locale]
  const countyNameRaw = entity.uat?.county_name?.trim() || null
  const countyName = countyNameRaw
    ? normalizeDisplayText(countyNameRaw, languageQuery)
    : null
  const displayName = normalizeDisplayText(entity.name, languageQuery)
  const heroHeaderRef = useRef<HTMLElement | null>(null)
  const compactHeaderEnterFrameRef = useRef<number | null>(null)
  const compactHeaderScrollFrameRef = useRef<number | null>(null)
  const compactHeaderLastScrollYRef = useRef(0)
  const shouldShowCompactHeaderRef = useRef(false)
  const [shouldShowCompactHeader, setShouldShowCompactHeader] = useState(false)
  const [hasRenderedCompactHeader, setHasRenderedCompactHeader] = useState(false)
  const [isCompactHeaderVisible, setIsCompactHeaderVisible] = useState(false)
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false)
  const [isYearMenuOpen, setIsYearMenuOpen] = useState(false)
  const [isCompactYearMenuOpen, setIsCompactYearMenuOpen] = useState(false)
  const [compactHeaderFrame, setCompactHeaderFrame] = useState<{
    readonly left: number
    readonly width: number
  } | null>(null)
  const activeViewLabel =
    availableViews.find((view) => view.id === activeView)?.label ??
    availableViews[0]?.label ??
    ''
  const ActiveViewIcon = VIEW_ICONS[activeView]

  useEffect(() => {
    const syncCompactHeaderFrame = () => {
      const heroHeaderElement = heroHeaderRef.current
      if (!heroHeaderElement) {
        return
      }

      const nextFrame = heroHeaderElement.getBoundingClientRect()
      if (nextFrame.width <= 0) {
        return
      }

      setCompactHeaderFrame((currentFrame) => {
        if (
          currentFrame &&
          currentFrame.left === nextFrame.left &&
          currentFrame.width === nextFrame.width
        ) {
          return currentFrame
        }

        return {
          left: nextFrame.left,
          width: nextFrame.width,
        }
      })
    }

    syncCompactHeaderFrame()
    window.addEventListener('resize', syncCompactHeaderFrame)

    return () => {
      window.removeEventListener('resize', syncCompactHeaderFrame)
    }
  }, [])

  useEffect(() => {
    const getScrollY = () =>
      window.pageYOffset || document.documentElement.scrollTop || 0

    compactHeaderLastScrollYRef.current = getScrollY()

    const handleScroll = () => {
      if (compactHeaderScrollFrameRef.current !== null) {
        return
      }

      compactHeaderScrollFrameRef.current = window.requestAnimationFrame(() => {
        compactHeaderScrollFrameRef.current = null

        const currentY = getScrollY()
        const delta = currentY - compactHeaderLastScrollYRef.current
        const nextShouldShowCompactHeader =
          currentY > COMPACT_HEADER_SHOW_THRESHOLD &&
          delta > 0

        if (nextShouldShowCompactHeader !== shouldShowCompactHeaderRef.current) {
          shouldShowCompactHeaderRef.current = nextShouldShowCompactHeader
          setShouldShowCompactHeader(nextShouldShowCompactHeader)
        }

        compactHeaderLastScrollYRef.current = currentY
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', handleScroll)

      if (compactHeaderScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(compactHeaderScrollFrameRef.current)
        compactHeaderScrollFrameRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const syncCompactHeaderFrame = () => {
      const heroHeaderElement = heroHeaderRef.current
      if (!heroHeaderElement) {
        return
      }

      const nextFrame = heroHeaderElement.getBoundingClientRect()
      if (nextFrame.width <= 0) {
        return
      }

      setCompactHeaderFrame((currentFrame) => {
        if (
          currentFrame &&
          currentFrame.left === nextFrame.left &&
          currentFrame.width === nextFrame.width
        ) {
          return currentFrame
        }

        return {
          left: nextFrame.left,
          width: nextFrame.width,
        }
      })
    }

    if (shouldShowCompactHeader) {
      syncCompactHeaderFrame()

      if (!hasRenderedCompactHeader) {
        setHasRenderedCompactHeader(true)
        return
      }

      compactHeaderEnterFrameRef.current = window.requestAnimationFrame(() => {
        setIsCompactHeaderVisible(true)
      })

      return
    }

    setIsCompactHeaderVisible(false)

    return () => {
      if (compactHeaderEnterFrameRef.current !== null) {
        window.cancelAnimationFrame(compactHeaderEnterFrameRef.current)
        compactHeaderEnterFrameRef.current = null
      }
    }
  }, [hasRenderedCompactHeader, shouldShowCompactHeader])

  useEffect(() => {
    return () => {
      if (compactHeaderEnterFrameRef.current !== null) {
        window.cancelAnimationFrame(compactHeaderEnterFrameRef.current)
      }
    }
  }, [])

  const inflationBadgeLabel =
    languageQuery === 'en'
      ? 'Inflation-adjusted values'
      : 'Valori ajustate cu inflația'

  const stopCompactHeaderClickPropagation = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation()
  }

  const handleCompactHeaderNameClick = (
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    event.stopPropagation()

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }

  const handleViewSelection = (view: ChallengeEntityAnalysisView) => {
    setIsViewMenuOpen(false)
    onViewChange(view)
  }

  return (
    <>
      {hasRenderedCompactHeader ? (
        <div
          data-testid="challenge-entity-compact-header"
          aria-hidden={!isCompactHeaderVisible}
          inert={!isCompactHeaderVisible ? true : undefined}
          onClick={stopCompactHeaderClickPropagation}
          className={cn(
            'fixed top-0 z-40 overflow-hidden rounded-b-[20px] shadow-lg backdrop-blur-xl will-change-[translate,opacity]',
            'transition-[opacity,translate] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:transition-opacity',
            isCompactHeaderVisible ? 'pointer-events-auto' : 'pointer-events-none',
            isCompactHeaderVisible
              ? 'translate-y-0 opacity-100'
              : '-translate-y-5 opacity-0',
          )}
          style={
            compactHeaderFrame
              ? {
                left: compactHeaderFrame.left,
                width: compactHeaderFrame.width,
              }
              : undefined
          }
        >
          {/* One line whatever the name (owner's pick from /development/entities/entity-header): the name cut short, the year. */}
          <div className="flex h-12 w-full items-center gap-3 rounded-b-[20px] border-x border-b border-border/50 bg-linear-to-br from-background/92 via-background/88 to-primary/[0.08] px-4 supports-[backdrop-filter]:bg-background/78 sm:px-5">
            <button
              type="button"
              onClick={handleCompactHeaderNameClick}
              title={displayName}
              className="min-w-0 flex-1 truncate text-left text-sm font-semibold tracking-tight text-foreground touch-manipulation transition-colors hover:text-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              {displayName}
            </button>
            <ResponsivePopover
              open={isCompactYearMenuOpen}
              onOpenChange={setIsCompactYearMenuOpen}
              align="end"
              mobileSide="bottom"
              className="min-h-0 max-h-[70vh] sm:w-auto sm:p-0"
              trigger={
                <button
                  type="button"
                  aria-label={`${reportControlsLabel} — ${copy.openReportControls}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2.5 py-1 text-sm font-semibold text-foreground tabular-nums transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{reportControlsLabel}</span>
                  <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
              }
              content={isCompactYearMenuOpen ? renderReportControls() : null}
            />
          </div>
        </div>
      ) : null}

      <section
        ref={heroHeaderRef}
        aria-hidden={isCompactHeaderVisible}
        inert={isCompactHeaderVisible ? true : undefined}
        className={CHALLENGE_ENTITY_HERO_ATTACHED_CLASS_NAME}
      >
        <div className={CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME}>
          {/* The way home, as on the main pages (owner, 6 Dec 2026): the list it belongs to; the name is the title below. */}
          <HubWayHome
            here={
              <Link to="/public-institutions" search={keepLanguage as never} className="-my-3 inline-block py-3 transition-colors hover:text-muted-foreground">
                {t`Instituții publice`}
              </Link>
            }
          />
          <div className="space-y-2">
            {/* The whole name, always (owner's pick): the hub heroes' type, sized so a long name stays readable on a phone. */}
            <h1 className="scroll-mt-24 text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl">
              {displayName}
            </h1>
            <ChallengeEntityLatestReportLine entityCui={entity.cui} reportType={reportType} mainCreditorCui={mainCreditorCui} locale={locale} />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {showInflationBadge ? (
              <Badge variant="secondary" className="gap-1.5 px-3 py-1">
                {inflationBadgeLabel}
              </Badge>
            ) : null}
            {countyName ? (
              <Badge variant="outline" className="gap-1.5 px-3 py-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {countyName}
              </Badge>
            ) : null}
            <EntityPopulationBadge entity={entity} locale={locale} />
          </div>

          <div className={CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME}>
            <ResponsivePopover
              open={isViewMenuOpen}
              onOpenChange={setIsViewMenuOpen}
              align="start"
              mobileSide="bottom"
              className="min-h-0 max-h-[70vh] sm:w-auto sm:p-0"
              trigger={
                <button
                  type="button"
                  aria-label={`${activeViewLabel} — ${copy.openViewMenu}`}
                  className="col-span-2 inline-flex min-w-0 items-center justify-start gap-2 rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:col-span-1"
                >
                  <ActiveViewIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 truncate">{activeViewLabel}</span>
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              }
              content={
                <ChallengeEntityViewMenu
                  title={copy.viewMenuTitle}
                  views={availableViews}
                  activeView={activeView}
                  onViewChange={handleViewSelection}
                />
              }
            />
            <ResponsivePopover
              open={isYearMenuOpen}
              onOpenChange={setIsYearMenuOpen}
              align="start"
              mobileSide="bottom"
              className="min-h-0 max-h-[70vh] sm:w-auto sm:p-0"
              trigger={
                <button
                  type="button"
                  aria-label={`${reportControlsLabel} — ${copy.openReportControls}`}
                  className="inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground tabular-nums transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:justify-start"
                >
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{reportControlsLabel}</span>
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              }
              content={isYearMenuOpen ? renderReportControls() : null}
            />
            <div className="justify-self-end">
              <EntityNotificationBell
                cui={entity.cui}
                entityName={entity.name}
                triggerClassName={HERO_NOTIFICATION_TRIGGER}
                notificationTypes={[FUNKY_NOTIFICATION_ENTITY_UPDATES]}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
