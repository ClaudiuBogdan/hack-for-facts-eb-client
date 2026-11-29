import { t } from '@lingui/core/macro'
import { ChallengeEntityLatestReportLine } from '@/features/challenges/components/analysis/challenge-entity-latest-report-line'
import { useLatestEntityReport } from '@/features/challenges/components/analysis/challenge-entity-latest-report'
import { supportsEntityPopulation } from '@/lib/entity-population'
import { HeroControls, HeroFrame, VariantShell, type HeroProps } from './entity-header.parts'

/**
 * C · a calm title at every length (about 26 px on a phone), with the facts on one quiet row beneath it: the county,
 * the population and the newest report. The page below gets the room the poster title took.
 */
function CalmHero(props: HeroProps) {
  // The same query as the line's (deduplicated): it only decides whether the row needs a separator before the line.
  const latest = useLatestEntityReport({ entityCui: props.cui, reportType: props.reportType })
  const population = supportsEntityPopulation(props.entity)
    ? new Intl.NumberFormat(props.locale === 'en' ? 'en-US' : 'ro-RO').format(props.entity.uat.population)
    : null
  const facts = [props.countyName, population ? t`${population} locuitori` : null].filter((fact): fact is string => Boolean(fact))
  const showsLatest = latest.status === 'pending' || latest.status === 'ready'

  return (
    <HeroFrame heroRef={props.heroRef} isCompactVisible={props.isCompactVisible}>
      <h1 className="scroll-mt-24 text-balance break-words text-[1.625rem] font-bold leading-tight tracking-tight text-foreground sm:text-3xl lg:text-4xl">
        {props.name}
      </h1>
      <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        {facts.map((fact, index) => (
          <span key={fact} className="inline-flex items-center gap-2">
            {index > 0 ? <span aria-hidden="true">·</span> : null}
            {fact}
          </span>
        ))}
        {showsLatest ? (
          <span className="inline-flex items-center gap-2">
            {facts.length > 0 ? <span aria-hidden="true">·</span> : null}
            <ChallengeEntityLatestReportLine entityCui={props.cui} reportType={props.reportType} locale={props.locale} className="min-h-0" />
          </span>
        ) : null}
      </div>
      <HeroControls yearLabel={props.yearLabel} />
    </HeroFrame>
  )
}

export function EntityHeaderCalm() {
  return <VariantShell Hero={CalmHero} />
}
