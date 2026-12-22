import { useMemo, useRef, type ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useInView } from 'react-intersection-observer'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import type { UatMapControls } from '@/components/maps/uat/uat-choropleth'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionEvent, ElectionResult } from '@/schemas/elections-catalog'
import { CountyPlacesShapes, LocalityTable } from '../../analytics/components/county-places-shapes'
import { useLocalityTable, useMapGeometry } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { ballotDayKindLabel, formatIsoDate, officeLabel } from '../../catalog/elections-catalog-text'
import { electionResultQueryOptions } from '../../hooks/use-elections-catalog'
import { contendersOf, isIncompleteRoster, type Contender } from '../lib/contenders'
import { localityLeaders } from '../lib/locality-leaders'
import { decidingAnswer, pastDays, yearOfDay } from '../lib/past-days'
import { ResultBand, ResultLoading } from './result-frame'
import { Ranking } from './result-marks'

/**
 * What stands around one contest: the same race's other days, its localities, the same office here in other years, and
 * what else this place voted that day. Each contest is asked on its own. One the API does not have answers `null` and
 * leaves its place empty; a read that failed is said, with a retry, and never read as „none". The sections below the
 * result read when they come near.
 */

const NEAR = '600px 0px'
/** The Capital's own contests, its general mayor and General Council, are held at its city, not at a sector. */
const CAPITAL_PLACE = 'uat:179132'

type Target = { readonly occurrenceKey: string; readonly office: string; readonly contestKey: string; readonly jurisdiction: { readonly placeKey: string } }
const targetOf = (occurrenceKey: string, office: string, placeKey: string): Target => ({ occurrenceKey, office, contestKey: `${occurrenceKey}:${office}:${placeKey}`, jurisdiction: { placeKey } })

type Served = { readonly state: 'served'; readonly target: Target; readonly rows: readonly Contender[]; readonly caveats: readonly string[]; readonly annulled: boolean; readonly oldBoundaries: boolean }
type Answer = Served | { readonly state: 'pending' | 'failed' | 'none' }

/** What a card must say of its figures, beside the numbers. */
function caveatsOf(result: ElectionResult): readonly string[] {
  return [
    ...(result.contest?.status === 'annulled' ? [t`scrutin anulat`] : []),
    ...(isIncompleteRoster(result) ? [t`listă de candidați incompletă, fără clasament`] : []),
    ...(result.race?.tied ? [t`egalitate la voturi`] : []),
    ...(result.tallies.some((row) => row.geographicCompleteness === 'partial') ? [t`cifre parțiale`] : []),
  ]
}

function useAnswers(targets: readonly Target[], enabled: boolean) {
  const reads = useQueries({ queries: targets.map((target) => ({ ...electionResultQueryOptions(target), enabled })) })
  const answers = targets.map((target, index): Answer => {
    const read = reads[index]
    if (!read || read.isPending) return { state: 'pending' }
    if (read.data === undefined) return { state: 'failed' }
    const rows = read.data ? contendersOf(read.data, target.office) : []
    if (!read.data || rows.length === 0) return { state: 'none' }
    return { state: 'served', target, rows, caveats: caveatsOf(read.data), annulled: read.data.contest?.status === 'annulled', oldBoundaries: read.data.tallies.some((row) => row.issues.includes('HISTORICAL_UAT_BOUNDARIES')) }
  })
  return { answers, retry: () => reads.filter((read) => read.isError).forEach((read) => void read.refetch()) }
}

/** Some of a section's reads failed: said once for the section, beside what did arrive. */
function SomeFailed({ answers, onRetry }: { readonly answers: readonly Answer[]; readonly onRetry: () => void }) {
  if (!answers.some((answer) => answer.state === 'failed')) return null
  return (
    <ElectionsLoadError onRetry={onRetry}>
      <Trans>Unele rezultate nu s-au încărcat.</Trans>
    </ElectionsLoadError>
  )
}

function ContestLink({ contestKey, className, children }: { readonly contestKey: string; readonly className?: string; readonly children: ReactNode }) {
  return (
    <Link to="/alegeri/contest/$contestKey" params={{ contestKey }} search={{ loc: undefined }} className={cn('underline-offset-4', className)}>
      {children}
    </Link>
  )
}

const DAY_LINK = 'inline-flex min-h-11 items-center font-medium underline sm:min-h-0'

function Caveats({ caveats }: { readonly caveats: readonly string[] }) {
  return caveats.length > 0 ? <p className="mt-3 text-xs text-amber-800 dark:text-amber-300">{caveats.join(' · ')}</p> : null
}

/** The first round, the runoff or the repeat of the same race, and the contest that replaced it. */
export function OtherDays({ contest, event }: { readonly contest: ElectionContest; readonly event: ElectionEvent | null }) {
  const { i18n } = useLingui()
  const { office, occurrenceKey, jurisdiction, replacedBy } = contest
  const days = (event?.occurrences ?? []).filter((day) => day.occurrenceKey !== occurrenceKey && day.offices.some((item) => item.office === office && item.contests > 0))
  const targets = days.map((day) => targetOf(day.occurrenceKey, office, jurisdiction.placeKey))
  // The country votes every day of the election; a place is asked whether it did.
  const national = jurisdiction.placeType === 'national'
  const { answers, retry } = useAnswers(targets, !national)
  const found = days.flatMap((day, index) => {
    const answer = answers[index]
    if (!national && answer?.state !== 'served') return []
    const annulled = day.status === 'annulled' || (answer?.state === 'served' && answer.annulled)
    return [{ day, annulled, contestKey: targets[index]!.contestKey }]
  })
  const failed = !national && answers.some((answer) => answer.state === 'failed')
  if (found.length === 0 && replacedBy === null && !failed) return null
  return (
    <div className="mt-4 text-sm">
      <p className="flex flex-wrap gap-x-5">
        {found.map(({ day, annulled, contestKey }) => (
          <ContestLink key={contestKey} contestKey={contestKey} className={DAY_LINK}>
            {formatIsoDate(i18n.locale, day.ballotDate)}, {ballotDayKindLabel(i18n, day.kind)}
            {annulled ? <>, {t`anulat`}</> : null}
          </ContestLink>
        ))}
        {replacedBy !== null && !found.some((item) => item.contestKey === replacedBy) ? (
          <ContestLink contestKey={replacedBy} className={DAY_LINK}>
            <Trans>Scrutinul care l-a înlocuit</Trans>
          </ContestLink>
        ) : null}
      </p>
      {failed ? <SomeFailed answers={answers} onRetry={retry} /> : null}
    </div>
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
              <div className="space-y-4 text-sm lg:col-span-4">
                <ul className="space-y-2">
                  {leaders.legend.map((item) => (
                    <li key={item.label} className="flex items-center gap-2">
                      <span className={cn('size-3 shrink-0 rounded-[2px]', item.swatch)} aria-hidden="true" />
                      <span className="min-w-0 break-words">{item.label}</span>
                      <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">{placesText(item.places)}</span>
                    </li>
                  ))}
                  {leaders.without > 0 ? (
                    <li className="flex items-center gap-2">
                      <span className="size-3 shrink-0 rounded-[2px] border border-dashed border-muted-foreground" aria-hidden="true" />
                      <span>{t`egalitate, anulat sau fără date`}</span>
                      <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">{placesText(leaders.without)}</span>
                    </li>
                  ) : null}
                </ul>
                {leaders.notes.map((note) => (
                  <p key={note} className="text-muted-foreground">
                    {note}
                  </p>
                ))}
              </div>
            </div>
            <LocalityTable rows={leaders.rows} columns={columns} title={title} controls={controls} open={false} />
          </div>
        ) : (
          <ResultLoading className="h-80" />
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
  const { answers, retry } = useAnswers(targets, inView)
  const deciding = editions.map((days): Answer => decidingAnswer(answers.filter((_, index) => days.includes(targets[index]!.occurrenceKey))))
  const shown = deciding.filter((answer): answer is Served => answer.state === 'served')
  if (editions.length === 0 || deciding.every((answer) => answer.state === 'none')) return null
  return (
    <div ref={ref}>
      <ResultBand
        id="alte-alegeri"
        title={<Trans>Aici, la celelalte alegeri</Trans>}
        lede={shown.some((answer) => answer.oldBoundaries) ? <Trans>Rezultatele locale folosesc limitele administrative de la data votului. Numele și limitele actuale pot fi diferite.</Trans> : undefined}
      >
        {shown.length > 0 ? (
          <ol className={cn('grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2', shown.length > 3 ? 'lg:grid-cols-4' : shown.length === 3 && 'lg:grid-cols-3')}>
            {shown.map(({ target, rows, caveats }) => (
              <li key={target.contestKey} className="min-w-0 border-t-2 border-foreground pt-3">
                <ContestLink contestKey={target.contestKey} className="mb-4 flex min-h-11 flex-wrap items-baseline gap-x-2 hover:underline sm:min-h-0">
                  <span className="text-lg font-semibold tabular-nums">{yearOfDay(target.occurrenceKey)}</span>
                  <span className="text-xs text-muted-foreground">{formatIsoDate(i18n.locale, target.occurrenceKey.slice(-10))}</span>
                </ContestLink>
                <Ranking rows={rows.slice(0, 4)} top={4} compact />
                <Caveats caveats={caveats} />
              </li>
            ))}
          </ol>
        ) : null}
        {deciding.some((answer) => answer.state === 'pending') ? <ResultLoading className={shown.length > 0 ? 'mt-10 h-4' : 'h-40'} /> : null}
        <SomeFailed answers={deciding} onRetry={retry} />
      </ResultBand>
    </div>
  )
}

/** The place's and its county's other contests of the day. */
function sameDayTargets(contest: ElectionContest, event: ElectionEvent): readonly Target[] {
  const { jurisdiction, occurrenceKey } = contest
  const day = event.occurrences.find((item) => item.occurrenceKey === occurrenceKey)
  const capital = jurisdiction.countyCode === 'B'
  const county = jurisdiction.countyCode !== null && !capital ? `county:${jurisdiction.countyCode}` : null
  const at = (offices: readonly string[], placeKey: string) => offices.map((office) => targetOf(occurrenceKey, office, placeKey))
  const targets = [
    ...(jurisdiction.placeType === 'uat' && jurisdiction.placeKey !== CAPITAL_PLACE ? at(['mayor', 'local_council'], jurisdiction.placeKey) : []),
    ...(event.family === 'local' && capital ? at(['general_mayor', 'general_council'], CAPITAL_PLACE) : []),
    ...(event.family === 'local' && county ? at(['county_council', 'county_council_president'], county) : []),
    ...(event.family === 'parliamentary' && jurisdiction.placeType !== 'national' ? at(['chamber', 'senate'], jurisdiction.placeKey) : []),
  ]
  return targets.filter((target) => target.contestKey !== contest.contestKey && day?.offices.some((item) => item.office === target.office && item.contests > 0))
}

export function SameDay({ contest, event }: { readonly contest: ElectionContest; readonly event: ElectionEvent }) {
  const { i18n } = useLingui()
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const { answers, retry } = useAnswers(sameDayTargets(contest, event), inView)
  const cards = answers.filter((answer): answer is Served => answer.state === 'served')
  if (answers.every((answer) => answer.state === 'none')) return null
  const own = contest.jurisdiction.placeKey
  return (
    <div ref={ref}>
      <ResultBand id="aceeasi-zi" title={<Trans>În aceeași zi</Trans>}>
        {cards.length > 0 ? (
          <ul className="grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map(({ target, rows, caveats }) => (
              <li key={target.contestKey} className="min-w-0 border-t pt-3">
                <ContestLink contestKey={target.contestKey} className="inline-flex min-h-11 items-center font-semibold hover:underline sm:min-h-0">
                  {officeLabel(i18n, target.office)}
                </ContestLink>
                <p className="mb-4 text-xs text-muted-foreground">
                  {target.jurisdiction.placeKey === own ? t`în același loc` : target.jurisdiction.placeKey === CAPITAL_PLACE ? t`în tot Bucureștiul` : t`în tot județul`}
                </p>
                <Ranking rows={rows.slice(0, 3)} top={3} compact />
                <Caveats caveats={caveats} />
              </li>
            ))}
          </ul>
        ) : null}
        {answers.some((answer) => answer.state === 'pending') ? <ResultLoading className={cards.length > 0 ? 'mt-10 h-4' : 'h-40'} /> : null}
        <SomeFailed answers={answers} onRetry={retry} />
      </ResultBand>
    </div>
  )
}
