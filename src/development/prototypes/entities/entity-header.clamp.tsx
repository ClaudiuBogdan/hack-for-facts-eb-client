import { t } from '@lingui/core/macro'
import { useEffect, useId, useRef, useState } from 'react'
import { ChallengeEntityLatestReportLine } from '@/features/challenges/components/analysis/challenge-entity-latest-report-line'
import { cn } from '@/lib/utils'
import { HERO_TYPE, HeroBadges, HeroControls, HeroFrame, VariantShell, type HeroProps } from './entity-header.parts'

/**
 * B · the title stays large but stops at three lines; a name that needs more gets a "show the full name" toggle. The
 * whole name is always in the heading, so search engines and screen readers read it all. The toggle appears only in
 * the browser, once the heading is measured: the server render has none, so hydration agrees.
 */
function ClampHero(props: HeroProps) {
  const titleId = useId()
  const titleRef = useRef<HTMLHeadingElement | null>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const [isClipped, setIsClipped] = useState(false)

  useEffect(() => {
    const measure = () => {
      const title = titleRef.current
      if (!title || isExpanded) return
      setIsClipped(title.scrollHeight > title.clientHeight + 1)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [isExpanded, props.name])

  return (
    <HeroFrame heroRef={props.heroRef} isCompactVisible={props.isCompactVisible}>
      <div className="space-y-2">
        <h1 id={titleId} ref={titleRef} className={cn(HERO_TYPE, 'text-[2.25rem] lg:text-5xl', !isExpanded && 'line-clamp-3')}>
          {props.name}
        </h1>
        {isClipped || isExpanded ? (
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={titleId}
            onClick={() => setIsExpanded((expanded) => !expanded)}
            className="text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            {isExpanded ? t`Arată mai puțin` : t`Arată numele întreg`}
          </button>
        ) : null}
        <ChallengeEntityLatestReportLine entityCui={props.cui} reportType={props.reportType} locale={props.locale} />
      </div>
      <HeroBadges countyName={props.countyName} entity={props.entity} locale={props.locale} />
      <HeroControls yearLabel={props.yearLabel} />
    </HeroFrame>
  )
}

export function EntityHeaderClamp() {
  return <VariantShell Hero={ClampHero} />
}
