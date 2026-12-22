import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionContestPage, ElectionEvent, ElectionOccurrence } from '@/schemas/elections-catalog'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { BallotDates, ElectionsLoadError } from '../../catalog/catalog-parts'
import { ballotDayKindLabel, officeLabel } from '../../catalog/elections-catalog-text'
import { useElectionContests } from '../../hooks/use-elections-catalog'
import { contestDaysOf, CONTESTS_ID } from '../../lib/election-days'
import { lineFor, listName, paintOf } from '../lib/contenders'
import { placeTitle } from '../lib/contest-words'
import { listNotes, raceMarks } from '../lib/race-words'
import { ResultBand, ResultLoading } from './result-frame'

type Entry = NonNullable<ElectionContest['race']>['leader']

function Side({ entry, first }: { readonly entry: Entry; readonly first: boolean }) {
  const format = useAnalyticsFormat()
  return (
    <p className="mt-2 flex items-baseline justify-between gap-3 text-sm">
      <span className={cn('min-w-0 break-words', first ? 'font-medium text-foreground' : 'text-muted-foreground')}>
        {listName(entry.competitor)}
        {entry.competitor.kind === 'independent' ? <span className="font-normal text-muted-foreground"> · {t`independent`}</span> : null}
      </span>
      <span className="shrink-0 tabular-nums">{entry.share ? format.pct(Number(entry.share.percent) / 100) : '–'}</span>
    </p>
  )
}

function Card({ contest }: { readonly contest: ElectionContest }) {
  const { i18n } = useLingui()
  const { race } = contest
  const annulled = contest.status === 'annulled'
  const marks = race && !annulled ? raceMarks(race) : []
  return (
    <li className="-ml-px -mt-px border">
      <Link to="/alegeri/contest/$contestKey" params={{ contestKey: contest.contestKey }} search={{ loc: undefined }} className="block h-full p-5 transition-colors hover:bg-muted/40">
        <p className="text-xs text-muted-foreground">{officeLabel(i18n, contest.office)}</p>
        <p className="mt-0.5 break-words font-semibold text-foreground">{placeTitle(i18n, contest)}</p>
        {annulled || contest.replacedBy !== null ? <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{annulled ? t`anulat` : t`înlocuit`}</p> : null}
        {annulled ? null : race === null ? (
          <p className="mt-2 text-sm text-muted-foreground">
            <Trans>Primul la voturi: necalculat</Trans>
          </p>
        ) : race.tied ? (
          <p className="mt-2 text-sm text-muted-foreground">
            <Trans>Egalitate la voturi între primii doi</Trans>
          </p>
        ) : (
          <>
            <Side entry={race.leader} first />
            {race.leader.share ? (
              <span className="mt-1.5 flex h-2 bg-muted/60" aria-hidden="true">
                <span className={paintOf(lineFor(race.leader.competitor)).swatch} style={{ width: `${race.leader.share.percent}%` }} />
              </span>
            ) : null}
            {race.runnerUp ? <Side entry={race.runnerUp} first={false} /> : null}
          </>
        )}
        {marks.length > 0 ? <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">{marks.join(', ')}</p> : null}
      </Link>
    </li>
  )
}

function Day({ day, titled, initial }: { readonly day: ElectionOccurrence; readonly titled: boolean; readonly initial: ElectionContestPage | undefined }) {
  const { i18n } = useLingui()
  const contests = useElectionContests(day.occurrenceKey, {}, initial)
  return (
    <div>
      {titled ? (
        <h3 className="mb-4 text-sm font-semibold">
          <BallotDates day={day} /> · {ballotDayKindLabel(i18n, day.kind)}
          {day.status === 'annulled' ? <>, {t`anulat`}</> : null}
        </h3>
      ) : null}
      {contests.data ? (
        <>
          <div className="mb-4 empty:hidden">
            <CaveatsMarker notes={listNotes(contests.data.items)} />
          </div>
          <ul className="grid pl-px pt-px sm:grid-cols-2 lg:grid-cols-3">
            {contests.data.items.map((contest) => (
              <Card key={contest.contestKey} contest={contest} />
            ))}
          </ul>
          {contests.data.total > contests.data.items.length ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {t`Primele ${contests.data.items.length} din ${contests.data.total} de scrutine.`}{' '}
              <a href={`#${CONTESTS_ID}`} className="font-medium text-foreground underline underline-offset-4">
                <Trans>Toate scrutinele</Trans>
              </a>
            </p>
          ) : null}
        </>
      ) : contests.isError ? (
        <ElectionsLoadError onRetry={() => void contests.refetch()}>
          <Trans>Lista scrutinelor nu s-a încărcat.</Trans>
        </ElectionsLoadError>
      ) : (
        <ResultLoading className="h-64" />
      )}
    </div>
  )
}

/** An election with nothing for the whole country (by-elections, some of the oldest local ones): its contests as small results. */
export function ContestCards({ event, initialContests }: { readonly event: ElectionEvent; readonly initialContests?: { readonly occurrenceKey: string; readonly page: ElectionContestPage } }) {
  const days = contestDaysOf(event)
  return (
    <ResultBand id="rezultate" title={<Trans>Scrutinele</Trans>}>
      {days.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          <Trans>Rezultatele acestei alegeri nu sunt încă în date.</Trans>
        </p>
      ) : (
        <div className="space-y-12">
          {days.map((day) => (
            <Day key={day.occurrenceKey} day={day} titled={days.length > 1} initial={initialContests?.occurrenceKey === day.occurrenceKey ? initialContests.page : undefined} />
          ))}
        </div>
      )}
    </ResultBand>
  )
}
