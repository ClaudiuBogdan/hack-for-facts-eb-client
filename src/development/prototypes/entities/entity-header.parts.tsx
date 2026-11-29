import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { useNavigate } from '@tanstack/react-router'
import { Bell, Calendar, ChevronDown, LayoutDashboard, MapPin } from 'lucide-react'
import { Suspense, useRef, type ComponentType, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { EntityPopulationBadge } from '@/components/entities/entity-population-badge'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import type { ChallengeLocale } from '@/features/challenges/types'
import type { GqlReportType } from '@/schemas/reporting'
import {
  CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME,
} from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { cn } from '@/lib/utils'
import { HEADER_FIXTURE_KEYS, HEADER_FIXTURES, useHeaderEntity, useHeaderFixture, type HeaderEntity } from './entity-header.fixtures'
import { entityHeadingName } from './entity-header.name'
import { useCompactHeader } from './entity-header.scroll'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

const CHIP = 'inline-flex min-w-0 items-center gap-2 rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground'

/**
 * The compact bar every version shares: one line whatever the name, about 48 px (the hubs' pinned bar,
 * `procurement/components/home/home-section-nav.tsx`), with the live bar's frame, entrance and year chip.
 */
export function CompactBar({
  name,
  yearLabel,
  frame,
  isVisible,
  onNameClick,
}: {
  readonly name: string
  readonly yearLabel: string
  readonly frame: { readonly left: number; readonly width: number } | null
  readonly isVisible: boolean
  readonly onNameClick: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <div
      data-testid="entity-header-compact-bar"
      aria-hidden={!isVisible}
      inert={!isVisible ? true : undefined}
      className={cn(
        'fixed top-0 z-40 overflow-hidden rounded-b-[20px] shadow-lg backdrop-blur-xl will-change-[translate,opacity]',
        'transition-[opacity,translate] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:transition-opacity',
        isVisible ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none -translate-y-5 opacity-0',
      )}
      style={frame ? { left: frame.left, width: frame.width } : undefined}
    >
      <div className="flex h-12 items-center gap-3 rounded-b-[20px] border-x border-b border-border/50 bg-background/90 px-4 supports-[backdrop-filter]:bg-background/78 sm:px-5">
        <button
          type="button"
          onClick={onNameClick}
          title={name}
          aria-label={name}
          className="min-w-0 flex-1 truncate text-left text-sm font-semibold tracking-tight text-foreground hover:text-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          {name}
        </button>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2.5 py-1 text-sm font-semibold tabular-nums text-foreground">
          <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
          {yearLabel}
          <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
        </span>
      </div>
    </div>
  )
}

/** The hero's controls as the live page shows them, without their menus: only the header's look is being decided. */
export function HeroControls({ yearLabel }: { readonly yearLabel: string }) {
  return (
    <div className={CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME}>
      <span className={cn(CHIP, 'col-span-2 justify-start sm:col-span-1')}>
        <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">{t`Execuții Bugetare`}</span>
        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
      </span>
      <span className={cn(CHIP, 'justify-center whitespace-nowrap tabular-nums sm:justify-start')}>
        <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
        {yearLabel}
        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
      </span>
      <span className="inline-flex h-9 w-9 items-center justify-center justify-self-end rounded-full border border-border/60 bg-muted/40">
        <Bell className="h-4 w-4" aria-hidden="true" />
      </span>
    </div>
  )
}

/** Picks the entity by name length; keeps every other search key (the variant, the layout). */
export function FixtureSwitcher() {
  const current = useHeaderFixture()
  const navigate = useNavigate()
  return (
    <nav aria-label={t`Alege entitatea`} className="mb-3 flex flex-wrap gap-1.5 text-xs" data-dev-marker={PROTOTYPE_MARKER}>
      {HEADER_FIXTURE_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === current}
          onClick={() =>
            void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, entity: key }), replace: true, resetScroll: false })
          }
          className={cn('rounded-full border px-2.5 py-1', key === current ? 'border-foreground font-semibold' : 'border-border/60 text-muted-foreground')}
        >
          {HEADER_FIXTURES[key].label}
        </button>
      ))}
    </nav>
  )
}

/** Room below the header, so the page scrolls past the compact bar's 320 px threshold. */
export function PageFiller() {
  return (
    <div className="mt-6 space-y-4" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="h-64 rounded-[28px] bg-muted" />
      ))}
    </div>
  )
}

/** The hero while the entity loads, and when it cannot be read. */
export function HeaderStates({ status, cui }: { readonly status: 'pending' | 'error'; readonly cui: string }) {
  return (
    <section className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME} aria-busy={status === 'pending'}>
      <div className={CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME}>
        {status === 'pending' ? (
          <>
            <Skeleton className="h-10 w-4/5" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-9 w-56 rounded-full" />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t`Nu am putut încărca entitatea ${cui}.`}</p>
        )}
      </div>
    </section>
  )
}

/** What a version's hero gets: the loaded entity, its heading name, and the frame the compact bar follows. */
export type HeroProps = {
  readonly heroRef: RefObject<HTMLElement | null>
  readonly isCompactVisible: boolean
  readonly name: string
  readonly countyName: string | null
  readonly entity: HeaderEntity
  readonly cui: string
  readonly reportType?: GqlReportType
  readonly locale: ChallengeLocale
  readonly yearLabel: string
}

const YEAR_LABEL = '2025'

/**
 * One version of the header on its page: the entity picker, the hero while it loads, the hero, the shared compact
 * bar with the live scroll mechanics, and room to scroll. Only `Hero` differs between versions.
 */
export function VariantShell({ Hero }: { readonly Hero: ComponentType<HeroProps> }) {
  const fixture = HEADER_FIXTURES[useHeaderFixture()]
  return (
    <div className="w-full py-2" data-dev-marker={PROTOTYPE_MARKER}>
      <FixtureSwitcher />
      <Suspense fallback={<HeaderStates status="pending" cui={fixture.cui} />}>
        <LoadedHeader Hero={Hero} />
      </Suspense>
      <PageFiller />
    </div>
  )
}

function LoadedHeader({ Hero }: { readonly Hero: ComponentType<HeroProps> }) {
  const header = useHeaderEntity()
  const { i18n } = useLingui()
  const locale: ChallengeLocale = i18n.locale === 'en' ? 'en' : 'ro'
  const heroRef = useRef<HTMLElement | null>(null)
  const compact = useCompactHeader(heroRef)
  if (header.status === 'missing' || !header.entity) return <HeaderStates status="error" cui={header.cui} />
  const name = entityHeadingName(header.name, locale)
  const countyName = header.countyName ? entityHeadingName(header.countyName, locale) : null
  return (
    <>
      {compact.hasRendered ? (
        <CompactBar name={name} yearLabel={YEAR_LABEL} frame={compact.frame} isVisible={compact.isVisible} onNameClick={compact.scrollToTop} />
      ) : null}
      <Hero
        heroRef={heroRef}
        isCompactVisible={compact.isVisible}
        name={name}
        countyName={countyName}
        entity={header.entity}
        cui={header.cui}
        reportType={header.reportType}
        locale={locale}
        yearLabel={YEAR_LABEL}
      />
    </>
  )
}

/** The county and population badges, as the live hero shows them. */
export function HeroBadges({ countyName, entity, locale }: Pick<HeroProps, 'countyName' | 'entity' | 'locale'>) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
      {countyName ? (
        <Badge variant="outline" className="gap-1.5 px-3 py-1">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          {countyName}
        </Badge>
      ) : null}
      <EntityPopulationBadge entity={entity} locale={locale} />
    </div>
  )
}

/** The hero's frame, hidden from assistive technology while the compact bar stands in for it, as on the live page. */
export function HeroFrame({ heroRef, isCompactVisible, children }: Pick<HeroProps, 'heroRef' | 'isCompactVisible'> & { readonly children: ReactNode }) {
  return (
    <section ref={heroRef} aria-hidden={isCompactVisible} inert={isCompactVisible ? true : undefined} className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
      <div className={CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME}>{children}</div>
    </section>
  )
}

/** The hero type every version shares (the hub heroes' settings, never `font-black`). */
export const HERO_TYPE = 'scroll-mt-24 text-balance break-words font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground'
