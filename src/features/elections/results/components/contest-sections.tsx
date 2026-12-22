import { useMemo, useRef } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useInView } from 'react-intersection-observer'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import type { UatMapControls } from '@/components/maps/uat/uat-choropleth'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionEvent } from '@/schemas/elections-catalog'
import { CountyPlacesShapes, LocalityTable } from '../../analytics/components/county-places-shapes'
import { useLocalityTable, useMapGeometry } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { ballotDayKindLabel, formatIsoDate, officeLabel } from '../../catalog/elections-catalog-text'
import { electionResultQueryOptions } from '../../hooks/use-elections-catalog'
import { contendersOf, type Contender } from '../lib/contenders'
import { localityLeaders } from '../lib/locality-leaders'
import { pastDays, yearOfDay } from '../lib/past-days'
import { ResultBand } from './result-frame'
import { Ranking } from './result-marks'

/**
 * What stands around one contest: the same race's other days, its localities, the same office here in other years, and
 * what else this place voted that day. Each contest is asked on its own: one the API does not have, or a read that
 * fails, leaves its place empty and the others standing. The sections below the result read when they come near.
 */

const NEAR = '600px 0px'

type Target = { readonly occurrenceKey: string; readonly office: string; readonly contestKey: string; readonly jurisdiction: { readonly placeKey: string } }
const targetOf = (occurrenceKey: string, office: string, placeKey: string): Target => ({ occurrenceKey, office, contestKey: `${occurrenceKey}:${office}:${placeKey}`, jurisdiction: { placeKey } })

/** The contests' contenders, `null` where the API has no such contest, no figures, or the read failed. */
function useContenders(targets: readonly Target[], enabled: boolean) {
  const reads = useQueries({ queries: targets.map((target) => ({ ...electionResultQueryOptions(target), enabled, retry: false })) })
  return {
    pending: enabled && reads.some((read) => read.isPending),
    rows: targets.map((target, index): readonly Contender[] | null => {
      const data = reads[index]?.data
      const rows = data ? contendersOf(data, target.office) : []
      return rows.length > 0 ? rows : null
    }),
  }
}

function ContestLink({ contestKey, className, children }: { readonly contestKey: string; readonly className?: string; readonly children: React.ReactNode }) {
  return (
    <Link to="/alegeri/contest/$contestKey" params={{ contestKey }} search={{ loc: undefined }} className={cn('underline-offset-4', className)}>
      {children}
    </Link>
  )
}

const DAY_LINK = 'inline-flex min-h-11 items-center font-medium underline sm:min-h-0'

/** The first round, the runoff or the repeat of the same race, and the contest that replaced it. */
export function OtherDays({ contest, event }: { readonly contest: ElectionContest; readonly event: ElectionEvent }) {
  const { i18n } = useLingui()
  const days = contest.jurisdiction.placeType === 'national' ? [] : event.occurrences.filter((day) => day.occurrenceKey !== contest.occurrenceKey && day.offices.some((item) => item.office === contest.office && item.contests > 0))
  const targets = days.map((day) => targetOf(day.occurrenceKey, contest.office, contest.jurisdiction.placeKey))
  const { rows } = useContenders(targets, true)
  const found = days.flatMap((day, index) => (rows[index] ? [{ day, contestKey: targets[index]!.contestKey }] : []))
  if (found.length === 0 && contest.replacedBy === null) return null
  return (
    <p className="mt-2 flex flex-wrap gap-x-5 text-sm">
      {found.map(({ day, contestKey }) => (
        <ContestLink key={contestKey} contestKey={contestKey} className={DAY_LINK}>
          {formatIsoDate(i18n.locale, day.ballotDate)}, {ballotDayKindLabel(i18n, day.kind)}
        </ContestLink>
      ))}
      {contest.replacedBy !== null && !found.some((item) => item.contestKey === contest.replacedBy) ? (
        <ContestLink contestKey={contest.replacedBy} className={DAY_LINK}>
          <Trans>Scrutinul care l-a înlocuit</Trans>
        </ContestLink>
      ) : null}
    </p>
  )
}

const placesText = (count: number) => plural(count, { one: '# localitate', few: '# localități', other: '# de localități' })

export function LocalityLeaders({ contest, county, name }: { readonly contest: ElectionContest; readonly county: string; readonly name: string }) {
  const format = useAnalyticsFormat()
  const controls = useRef<UatMapControls>(null)
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const table = useLocalityTable(inView ? { occurrence: contest.occurrenceKey, office: contest.office, county, actorKeys: [] } : undefined)
  const geometry = useMapGeometry(inView)
  const leaders = useMemo(() => (table.data ? localityLeaders(table.data, county, (share) => format.pct(share)) : null), [table.data, county, format])
  const failed = table.isError ? table : geometry.isError ? geometry : null
  const columns = [t`Localitate`, t`Cele mai multe voturi`, t`Partea din voturi`]
  const title = t`Cine a avut cele mai multe voturi în localitățile din ${name}`
  return (
    <ResultBand id="localitati" title={<Trans>Pe localități</Trans>} lede={<Trans>Culoarea arată cine a avut cele mai multe voturi în fiecare localitate.</Trans>}>
      <div ref={ref}>
        {failed ? (
          <ElectionsLoadError onRetry={() => void failed.refetch()}>
            <Trans>Harta localităților nu s-a încărcat.</Trans>
          </ElectionsLoadError>
        ) : leaders && geometry.data ? (
          <div className="space-y-8">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-8">
                <CountyPlacesShapes geometry={geometry.data} county={county} rows={leaders.rows} columns={columns} label={title} controls={controls} />
              </div>
              <ul className="space-y-2 text-sm lg:col-span-4">
                {leaders.legend.map((item) => (
                  <li key={item.label} className="flex items-center gap-2">
                    <span className={cn('size-3 shrink-0 rounded-[2px]', item.paint.swatch)} aria-hidden="true" />
                    <span className="min-w-0 break-words">{item.label}</span>
                    <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">{placesText(item.places)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <LocalityTable rows={leaders.rows} columns={columns} title={title} controls={controls} open={false} />
          </div>
        ) : (
          <div className="h-80 animate-pulse bg-muted/40" aria-hidden="true" />
        )}
      </div>
    </ResultBand>
  )
}

/** The same office in the same place at the other elections, each on its deciding day. */
export function OtherEditions({ contest }: { readonly contest: ElectionContest }) {
  const { i18n } = useLingui()
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const { office, occurrenceKey, jurisdiction } = contest
  const editions = jurisdiction.placeType === 'national' ? [] : pastDays(office, jurisdiction.sirutaCode).filter((days) => yearOfDay(days[0] ?? '') !== yearOfDay(occurrenceKey))
  const targets = editions.flatMap((days) => days.map((day) => targetOf(day, office, jurisdiction.placeKey)))
  const { rows, pending } = useContenders(targets, inView)
  if (editions.length === 0) return null
  // The latest day served is the edition's: a runoff comes before its first round.
  const shown = editions.flatMap((days) => {
    const at = targets.findIndex((target, index) => days.includes(target.occurrenceKey) && rows[index] !== null)
    return at === -1 ? [] : [{ target: targets[at]!, rows: rows[at]! }]
  })
  if (inView && !pending && shown.length === 0) return null
  return (
    <div ref={ref}>
      <ResultBand id="alte-alegeri" title={<Trans>Aici, la celelalte alegeri</Trans>}>
        {shown.length > 0 ? (
          <ol className={cn('grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2', shown.length > 3 ? 'lg:grid-cols-4' : shown.length === 3 && 'lg:grid-cols-3')}>
            {shown.map(({ target, rows: contenders }) => (
              <li key={target.contestKey} className="min-w-0 border-t-2 border-foreground pt-3">
                <ContestLink contestKey={target.contestKey} className="mb-4 flex min-h-11 flex-wrap items-baseline gap-x-2 hover:underline sm:min-h-0">
                  <span className="text-lg font-semibold tabular-nums">{yearOfDay(target.occurrenceKey)}</span>
                  <span className="text-xs text-muted-foreground">{formatIsoDate(i18n.locale, target.occurrenceKey.slice(-10))}</span>
                </ContestLink>
                <Ranking rows={contenders.slice(0, 4)} top={4} compact />
              </li>
            ))}
          </ol>
        ) : (
          <div className="h-40 animate-pulse bg-muted/40" aria-hidden="true" />
        )}
      </ResultBand>
    </div>
  )
}

/** The place's and its county's other contests of the day. */
function sameDayTargets(contest: ElectionContest, event: ElectionEvent): readonly Target[] {
  const { jurisdiction, occurrenceKey } = contest
  const day = event.occurrences.find((item) => item.occurrenceKey === occurrenceKey)
  const county = jurisdiction.countyCode !== null && jurisdiction.countyCode !== 'B' ? `county:${jurisdiction.countyCode}` : null
  const at = (offices: readonly string[], placeKey: string) => offices.map((office) => targetOf(occurrenceKey, office, placeKey))
  const targets = [
    ...(jurisdiction.placeType === 'uat' ? at(['mayor', 'general_mayor', 'local_council', 'general_council'], jurisdiction.placeKey) : []),
    ...(county && event.family === 'local' ? at(['county_council', 'county_council_president'], county) : []),
    ...(event.family === 'parliamentary' && jurisdiction.placeType !== 'national' ? at(['chamber', 'senate'], jurisdiction.placeKey) : []),
  ]
  return targets.filter((target) => target.contestKey !== contest.contestKey && day?.offices.some((item) => item.office === target.office && item.contests > 0))
}

export function SameDay({ contest, event }: { readonly contest: ElectionContest; readonly event: ElectionEvent }) {
  const { i18n } = useLingui()
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const targets = sameDayTargets(contest, event)
  const { rows, pending } = useContenders(targets, inView)
  const cards = targets.flatMap((target, index) => (rows[index] ? [{ target, rows: rows[index] }] : []))
  if (targets.length === 0 || (inView && !pending && cards.length === 0)) return null
  return (
    <div ref={ref}>
      <ResultBand id="aceeasi-zi" title={<Trans>În aceeași zi</Trans>}>
        {cards.length > 0 ? (
          <ul className="grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map(({ target, rows: contenders }) => (
              <li key={target.contestKey} className="min-w-0 border-t pt-3">
                <ContestLink contestKey={target.contestKey} className="inline-flex min-h-11 items-center font-semibold hover:underline sm:min-h-0">
                  {officeLabel(i18n, target.office)}
                </ContestLink>
                <p className="mb-4 text-xs text-muted-foreground">{target.jurisdiction.placeKey === contest.jurisdiction.placeKey ? t`în același loc` : t`în tot județul`}</p>
                <Ranking rows={contenders.slice(0, 3)} top={3} compact />
              </li>
            ))}
          </ul>
        ) : (
          <div className="h-40 animate-pulse bg-muted/40" aria-hidden="true" />
        )}
      </ResultBand>
    </div>
  )
}
