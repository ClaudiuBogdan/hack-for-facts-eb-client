import { isSingleSeatOffice, printedCandidate } from '../lib/ballot-candidate'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import type { I18n } from '@lingui/core'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionEvent, ElectionOccurrence, ElectionResult, ElectionTally } from '@/schemas/elections-catalog'
import { useElectionContest, useElectionEvent, useElectionResult } from '../hooks/use-elections-catalog'
import { ballotDaysOf } from '../lib/election-days'
import { BallotDates, ReferendumValidity,
  CompetitorName,
  ElectionsBackLink,
  ElectionsFactList,
  ElectionsLoadError,
  ElectionsPageHead,
  ElectionsRecordMissing,
  ElectionsRefreshError,
  type ElectionsFact,
} from './catalog-parts'
import { RegionResultsPicker } from './region-results-picker'
import { electionResultTarget } from '../lib/elections-catalog-keys'
import { useContestNotes, mandatesByPhase, turnoutOf, votesOf } from './contest-figures'
import {
  allocationPhaseLabel,
  ballotDayKindLabel,
  buildContestDocumentTitle,
  contestHeading,
  contestPlaceLabel,
  eventName,
  formatCount,
  formatPercent,
  formatPoints,
  isReferendumBallot,
  officeLabel,
  placeTypeLabel,
  roundLabel,
} from './elections-catalog-text'

/**
 * `/alegeri/contest/$contestKey` — one contest: an office in a place on one
 * ballot day, then its figures at that place (party-level votes, mandates per
 * phase, turnout), with what to know about them behind one marker. The
 * contest is one read; its figures and its event are read once it is known,
 * and a failure of either leaves the contest standing with its own retry.
 * The first by votes is never called a winner.
 */
export function ElectionContestPage({
  contestKey,
  initialContest,
  scopeKey,
  initialResult,
  initialEvent,
}: {
  readonly contestKey: string
  readonly scopeKey?:string
  readonly initialContest?: ElectionContest
  /** `null`: the server read found no figures for the contest's place. */
  readonly initialResult?: ElectionResult | null
  readonly initialEvent?: ElectionEvent
}) {
  const { i18n } = useLingui()
  const query = useElectionContest(contestKey, initialContest)
  const contest = query.data
  const eventQuery = useElectionEvent(contest?.eventKey ?? null, initialEvent)
  const event = eventQuery.data
  const day = event && contest ? (event.occurrences.find((entry) => entry.occurrenceKey === contest.occurrenceKey) ?? null) : null
  useClientDocumentTitle(
    contest ? buildContestDocumentTitle(i18n, { contestKey, place: contestPlaceLabel(i18n, contest), office: officeLabel(i18n, contest.office) }) : null,
  )

  const refreshError = query.isRefetchError ? <ElectionsRefreshError className="mt-6" onRetry={() => void query.refetch()} /> : null

  if (contest === null) {
    return (
      <ElectionsRecordMissing title={<Trans>Scrutinul nu a fost găsit</Trans>} notice={refreshError}>
        <Trans>Nu există un scrutin cu cheia {contestKey}.</Trans>
      </ElectionsRecordMissing>
    )
  }

  return (
    <div className="bg-background">
      <ElectionsPageHead
        back={
          contest ? (
            <ElectionsBackLink electionKey={contest.eventKey} ballotDate={event && day && day !== ballotDaysOf(event)[0] ? day.ballotDate : undefined}>
              {event ? eventName(i18n, event) : <Trans>Alegerea {contest.eventKey}</Trans>}
            </ElectionsBackLink>
          ) : (
            <ElectionsBackLink>
              <Trans>Toate alegerile</Trans>
            </ElectionsBackLink>
          )
        }
        caption={contest ? officeLabel(i18n, contest.office) : <Trans>Scrutin</Trans>}
        // The key names the page while its read is pending or has failed.
        // The place and the ballot day: two years of one office in one place are two headings (GSC-001 A6).
        title={contest ? contestHeading(i18n, contest) : contestKey}
      >
        {contest ? (
          <>
            {refreshError}
            <ElectionsFactList className="mt-8" facts={contestFacts(contest, day, eventQuery.isPending, i18n)} />
          </>
        ) : query.isError ? (
          <ElectionsLoadError onRetry={() => void query.refetch()}>
            <Trans>Datele scrutinului nu s-au încărcat.</Trans>
          </ElectionsLoadError>
        ) : (
          <HubPending rows={4} className="mt-8" />
        )}
      </ElectionsPageHead>

      {contest ? <ResultsBand contest={contest} scopeKey={scopeKey} initialResult={initialResult} /> : null}
    </div>
  )
}

function contestFacts(contest: ElectionContest, day: ElectionOccurrence | null, dayPending: boolean, i18n: I18n): readonly ElectionsFact[] {
  const place = contest.jurisdiction
  return [
    { label: <Trans>Funcție</Trans>, value: officeLabel(i18n, contest.office) },
    ...(contest.ballotKind ? [{ label: <Trans>Tipul votului</Trans>, value: ballotDayKindLabel(i18n, contest.ballotKind) }] : []),
    { label: <Trans>Tip de loc</Trans>, value: placeTypeLabel(i18n, place.placeType) },
    ...(place.placeType === 'uat'
      ? [
          // The territory reference may not hold a retired code: absent, never „not reported".
          { label: <Trans>Județ</Trans>, value: place.countyName, missing: <Trans>Nu e în date</Trans> },
          { label: <Trans>Cod SIRUTA</Trans>, value: place.sirutaCode, code: true, missing: <Trans>Nu e în date</Trans> },
        ]
      : []),
    {
      label: day?.ballotEndDate ? <Trans>Perioada de vot</Trans> : <Trans>Ziua de vot</Trans>,
      value: day ? (
        <>
          <BallotDates day={day} />, {ballotDayKindLabel(i18n, day.kind)}
        </>
      ) : dayPending ? (
        <span className="text-muted-foreground">{t`Se încarcă`}</span>
      ) : (
        <span className="break-all font-mono text-xs">{contest.occurrenceKey}</span>
      ),
    },
    ...(day ? [{ label: <Trans>Tur</Trans>, value: roundLabel(i18n, day.round) }] : []),
    ...(day?.referendumValidity ? [{ label: <Trans>Validitatea referendumului</Trans>, value: <ReferendumValidity validity={day.referendumValidity} /> }] : []),
    { label: <Trans>Stare</Trans>, value: contest.status === 'annulled' ? <Trans>Anulat</Trans> : <Trans>Ținut</Trans> },
    ...(contest.replacedBy !== null
      ? [
          {
            label: <Trans>Înlocuit de</Trans>,
            value: (
              <Link to="/alegeri/contest/$contestKey" params={{ contestKey: contest.replacedBy }} className="text-primary underline-offset-4 hover:underline">
                {contest.replacedBy}
              </Link>
            ),
            code: true,
          },
        ]
      : []),
    { label: <Trans>Cheia scrutinului</Trans>, value: contest.contestKey, code: true },
  ]
}

function ResultsBand({ contest, initialResult, scopeKey }: { readonly contest: ElectionContest; readonly scopeKey?:string; readonly initialResult?: ElectionResult | null }) {
  const { i18n } = useLingui()
  const query = useElectionResult(electionResultTarget(contest,scopeKey), initialResult)
  const result = query.data
  // Said only once the figures are read: a pending read has nothing to qualify yet.
  const notes = useContestNotes(i18n, contest, result)

  return (
    <HomeBand id="rezultate" labelledBy="elections-results-title">
      <HubSectionHead
        titleId="elections-results-title"
        index={t`Rezultate`}
        title={<Trans>Voturile și prezența</Trans>}
        lede={<Trans>Ponderea fiecărui competitor se calculează din voturile valabile. Prezența arată câți au votat din totalul înscrișilor, când cifrele sunt comparabile.</Trans>}
        aside={<CaveatsMarker notes={notes} />}
      />
      <RegionResultsPicker contest={contest} scopeKey={scopeKey} place={result?.place} />
      {result?.tallies.some(row => row.issues.includes('HISTORICAL_UAT_BOUNDARIES')) ? (
        <p className="mt-3 text-sm text-muted-foreground"><Trans>Rezultatele locale folosesc limitele administrative de la data votului. Numele și limitele actuale pot fi diferite.</Trans></p>
      ) : null}
      {/* A refresh that failed keeps the last answer, figures or none, under its notice. */}
      {result !== undefined && query.isRefetchError ? <ElectionsRefreshError className="mt-6" onRetry={() => void query.refetch()} /> : null}
      {result ? (
        <>
          {isReferendumBallot(contest.office) ? null : <RaceLine race={result.race} />}
          <ElectionResultFigures result={result} office={contest.office} />
        </>
      ) : result === null ? (
        <p role="status" className="mt-6 border-y border-border/70 py-6 text-sm text-muted-foreground">
          {scopeKey && scopeKey!==contest.jurisdiction.placeKey ? <Trans>Zona selectată nu are rezultate pentru acest scrutin.</Trans> : <Trans>Locul scrutinului nu are cifre în date.</Trans>}
        </p>
      ) : query.isError ? (
        <ElectionsLoadError onRetry={() => void query.refetch()}>
          <Trans>Cifrele scrutinului nu s-au încărcat.</Trans>
        </ElectionsLoadError>
      ) : (
        <HubPending rows={6} className="mt-6" />
      )}
    </HomeBand>
  )
}

export function ElectionResultFigures({result, office}: {readonly result: ElectionResult; readonly office: string}) {
  const referendum = isReferendumBallot(office)
  return <>
    <VotesTable tallies={votesOf(result)} office={office} />
    {referendum ? null : <Mandates result={result} office={office} />}
    <TurnoutFacts result={result} referendum={referendum} />
  </>
}

/**
 * The gap between the first two by votes, or their tie, from the same read as
 * the votes below it; the API computes it only where the votes are
 * comparable, and gives no gap without a runner-up.
 */
function RaceLine({ race }: { readonly race: ElectionResult['race'] }) {
  const { i18n } = useLingui()
  if (!race) return null
  if (race.tied) {
    return (
      <p className="mt-6 text-sm text-foreground">
        <Trans>Egalitate la voturi între primii doi.</Trans>
      </p>
    )
  }
  if (race.marginVotes === null) return null
  const votes = formatCount(i18n.locale, race.marginVotes)
  const points = race.marginPoints === null ? null : formatPoints(i18n.locale, race.marginPoints)
  return (
    <p className="mt-6 text-sm text-foreground">
      {points === null ? (
        <Trans>Diferența dintre primii doi: {votes} voturi.</Trans>
      ) : (
        <Trans>
          Diferența dintre primii doi: {votes} voturi, {points} puncte procentuale.
        </Trans>
      )}
    </p>
  )
}

function SuspectMark({ tally }: { readonly tally: Pick<ElectionTally, 'status'> }) {
  if (tally.status !== 'SUSPECT') return null
  return (
    <span className="ml-2 text-xs text-amber-800 dark:text-amber-300">
      <Trans>defect cunoscut</Trans>
    </span>
  )
}

function TallyName({ tally, office }: { readonly tally: ElectionTally; readonly office: string }) {
  const candidate = isSingleSeatOffice(office) ? tally.candidate : null
  if (candidate && tally.competitor.kind === 'independent') return <CompetitorName competitor={{ ...tally.competitor, label: candidate.label }} />
  return printedCandidate(candidate, tally.competitor) ?? <CompetitorName competitor={tally.competitor} />
}

const CELL = 'px-1 py-2.5 align-baseline'

function VotesTable({ tallies, office }: { readonly tallies: readonly ElectionTally[]; readonly office: string }) {
  const { i18n } = useLingui()
  if (tallies.length === 0) {
    return (
      <p className="mt-6 border-y border-border/70 py-6 text-sm text-muted-foreground">
        <Trans>Voturile nu sunt în date.</Trans>
      </p>
    )
  }
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full min-w-[20rem] border-y border-border/70 text-sm">
        <caption className="sr-only">{t`Voturile, în ordinea din date`}</caption>
        <thead>
          <tr className="border-b border-border/70 text-left text-xs text-muted-foreground">
            <th scope="col" className={cn(CELL, 'font-medium')}>
              {tallies.some(tally => tally.competitor.kind === 'ballot_option') ? <Trans>Opțiune</Trans> : <Trans>Competitor</Trans>}
            </th>
            <th scope="col" className={cn(CELL, 'text-right font-medium')}>
              <Trans>Voturi</Trans>
            </th>
            <th scope="col" className={cn(CELL, 'text-right font-medium')}>
              <Trans>Procent</Trans>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {tallies.map((tally, index) => (
            <tr key={index}>
              <th scope="row" className={cn(CELL, 'text-left font-normal')}>
                <TallyName tally={tally} office={office} />
                <SuspectMark tally={tally} />
              </th>
              <td className={cn(CELL, 'text-right tabular-nums')}>{formatCount(i18n.locale, tally.value)}</td>
              <td className={cn(CELL, 'text-right tabular-nums text-muted-foreground')}>
                {tally.share ? formatPercent(i18n.locale, tally.share.percent) : <span aria-label={t`Fără procent`}>–</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Mandates per phase, each phase on its own: phases are never summed. Nothing when the data holds none (the notes say so). */
function Mandates({ result, office }: { readonly result: ElectionResult; readonly office: string }) {
  const { i18n } = useLingui()
  const phases = mandatesByPhase(result)
  if (phases.length === 0) return null
  return (
    <div className="mt-6 space-y-3">
      {result.tallies.some((row) => row.measure === 'mandates' && row.issues.includes('EUROPEAN_SEAT_EFFECTIVE_2020')) ? (
        <p className="text-sm text-muted-foreground"><Trans>BEC a repartizat 33 de mandate. La ședința constitutivă, România avea 32 de eurodeputați, dintre care opt ai PSD. Victor Negrescu a preluat al nouălea mandat al PSD la 1 februarie 2020, după retragerea Regatului Unit din Uniunea Europeană.</Trans></p>
      ) : null}
      {phases.some(group => group.tallies.some(row => row.issues.includes('EDITION_FINAL_ALLOCATION'))) ? (
        <p className="text-sm text-muted-foreground"><Trans>Mandatele reprezintă alocarea finală pentru întreaga ediție, cu toate zilele de vot.</Trans></p>
      ) : null}
      {phases.map((group) => {
        const phase = allocationPhaseLabel(i18n, group.phase)
        return (
          <div key={group.phase} className="text-sm">
            <h3 className="text-xs font-semibold text-muted-foreground">
              <Trans>Mandate, {phase}</Trans>
            </h3>
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
              {group.tallies.map((tally, index) => (
                <li key={index}>
                  <TallyName tally={tally} office={office} />{' '}
                  <span className="font-medium tabular-nums">{formatCount(i18n.locale, tally.value)}</span>
                  <SuspectMark tally={tally} />
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

function TurnoutFacts({ result, referendum }: { readonly result: ElectionResult; readonly referendum: boolean }) {
  const { i18n } = useLingui()
  const figure = (measure: Parameters<typeof turnoutOf>[1]): ReactNode => {
    const found = turnoutOf(result, measure)
    if (!found) return null
    return (
      <>
        <span className="tabular-nums">{formatCount(i18n.locale, found.value)}</span>
        <SuspectMark tally={found} />
      </>
    )
  }
  const missing = <Trans>Nu e în date</Trans>
  const voted = turnoutOf(result, 'voted')
  const valid = turnoutOf(result, 'valid')
  const invalid = turnoutOf(result, 'invalid')
  const difference = referendum && voted && valid && invalid &&
    [voted, valid, invalid].every(row => row.finality === 'final' && row.geographicCompleteness === 'complete' && row.status !== 'SUSPECT' && row.includesDiaspora === voted.includesDiaspora)
    ? BigInt(voted.value) - BigInt(valid.value) - BigInt(invalid.value)
    : 0n
  const registered = turnoutOf(result, 'registered')
  let missingParticipation = <Trans>Nu se calculează din aceste cifre</Trans>
  if (registered?.issues.includes('PROTOCOL_LIST_TOTAL')) {
    missingParticipation = <Trans>Formularul însumează mai multe liste, inclusiv rubrica pentru listele suplimentare. Totalul nu stabilește singur electoratul dinaintea votării.</Trans>
  } else if (registered?.includesDiaspora === false && voted?.includesDiaspora === true) {
    missingParticipation = <Trans>Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.</Trans>
  } else if (voted?.issues.includes('TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS')) {
    missingParticipation = <Trans>Participanții includ și alegători care au votat pe alte liste decât lista permanentă a zonei.</Trans>
  }
  const facts: readonly ElectionsFact[] = [
    { label: <Trans>Înscriși pe liste</Trans>, value: figure('registered'), missing },
    { label: <Trans>Au votat</Trans>, value: figure('voted'), missing },
    {
      label: <Trans>Prezență</Trans>,
      value: result.participation ? <span className="tabular-nums">{formatPercent(i18n.locale, result.participation.percent)} ({formatCount(i18n.locale, result.participation.numerator)} / {formatCount(i18n.locale, result.participation.denominator)})</span> : null,
      missing: missingParticipation,
    },
    { label: <Trans>Voturi valabile</Trans>, value: figure('valid'), missing },
    { label: <Trans>Voturi nule</Trans>, value: figure('invalid'), missing },
    { label: <Trans>Voturi albe</Trans>, value: figure('blank'), missing },
    ...(difference > 0n ? [{ label: <Trans>Participanți peste totalul voturilor valabile și nule</Trans>, value: formatCount(i18n.locale, difference.toString()) }] : []),
  ]
  return (
    <div className="mt-10">
      <h3 className="text-sm font-semibold text-foreground">
        <Trans>Prezența la vot</Trans>
      </h3>
      {registered?.issues.includes('ZERO_ORDINARY_STATION_RETURN') ? (
        <p className="mt-2 text-sm text-muted-foreground"><Trans>În această zonă, o secție obișnuită figurează în arhivă cu zero alegători înscriși, zero voturi și zero buletine primite.</Trans></p>
      ) : null}
      <ElectionsFactList className="mt-4" facts={facts} />
    </div>
  )
}
