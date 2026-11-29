import { ChallengeEntityLatestReportLine } from '@/features/challenges/components/analysis/challenge-entity-latest-report-line'
import { cn } from '@/lib/utils'
import { HERO_TYPE, HeroBadges, HeroControls, HeroFrame, VariantShell, type HeroProps } from './entity-header.parts'

/**
 * A · today's bold title, its size stepped down by the name's length so a long name takes about four lines on a phone
 * instead of seven. The steps are the hub heroes' phone size (2.75rem) for short names, then 2.25rem and 1.875rem.
 */
function titleSize(length: number): string {
  const phone = length <= 24 ? 'text-[2.75rem]' : length <= 45 ? 'text-[2.25rem]' : 'text-[1.875rem]'
  const wide = length <= 36 ? 'lg:text-5xl' : length <= 76 ? 'lg:text-[2.5rem]' : 'lg:text-[2.125rem]'
  return `${phone} ${wide}`
}

function SizeHero(props: HeroProps) {
  return (
    <HeroFrame heroRef={props.heroRef} isCompactVisible={props.isCompactVisible}>
      <div className="space-y-2">
        <h1 className={cn(HERO_TYPE, 'hyphens-auto', titleSize(props.name.length))}>{props.name}</h1>
        <ChallengeEntityLatestReportLine entityCui={props.cui} reportType={props.reportType} locale={props.locale} />
      </div>
      <HeroBadges countyName={props.countyName} entity={props.entity} locale={props.locale} />
      <HeroControls yearLabel={props.yearLabel} />
    </HeroFrame>
  )
}

export function EntityHeaderSize() {
  return <VariantShell Hero={SizeHero} />
}
