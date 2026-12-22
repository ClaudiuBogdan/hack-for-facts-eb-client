import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import type { I18n } from '@lingui/core'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionEvent, ElectionOccurrence, ElectionResult } from '@/schemas/elections-catalog'
import { useAnalyticsFormat } from '../analytics/lib/analytics-format'
import { useElectionContest, useElectionEvent, useElectionResult } from '../hooks/use-elections-catalog'
import { isSingleSeatOffice } from '../lib/ballot-candidate'
import { ballotDaysOf } from '../lib/election-days'
import { electionResultTarget } from '../lib/elections-catalog-keys'
import { BallotCounts } from '../results/components/ballot-counts'
import { LocalityLeaders, OtherDays, OtherEditions, SameDay } from '../results/components/contest-sections'
import { PlaceResultSearch } from '../results/components/place-result-search'
import { ResultBand, ResultFigures, ResultLoading, ResultTrail, type ResultFigure } from '../results/components/result-frame'
import { Duel, HundredVotes, Ranking, SeatPhases } from '../results/components/result-marks'
import { contendersOf, firstOf, isDuel, isIncompleteRoster, loneAwardsOf, seatPhasesOf, type Contender } from '../results/lib/contenders'
import { countyOf, dayTitle, placeTitle, placeTitleOfKey } from '../results/lib/contest-words'
import { hasLocalityLeaders } from '../results/lib/locality-leaders'
import { BallotDates, ReferendumValidity, ElectionsFactList, ElectionsLoadError, ElectionsRecordMissing, ElectionsRefreshError, type ElectionsFact } from './catalog-parts'
import { turnoutOf, useContestNotes } from './contest-figures'
import {
  ballotDayKindLabel,
  buildContestDocumentTitle,
  contestBallotDate,
  contestPlaceLabel,
  eventName,
  isReferendumBallot,
  officeLabel,
  placeTypeLabel,
  roundLabel,
} from './elections-catalog-text'

/**
 * `/alegeri/contest/$contestKey` — one contest as its result (owner, 22 December 2026;
 * `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md`): the sentence and the picture first, then every
 * contender, the localities, the same office here in other years and what else was voted that day. The record's keys
 * close the page. `?loc=` is the same contest somewhere else. The contest is one read; its figures and its event are
 * read once it is known, and a failure of either leaves the contest standing with its own retry. Whoever has the most
 * votes is named only where the server computed the race, and is never called a winner.
 */
export function ElectionContestPage({
  contestKey,
  initialContest,
  scopeKey,
  initialResult,
  initialEvent,
}: {
  readonly contestKey: string
  readonly scopeKey?: string
  readonly initialContest?: ElectionContest
  /** `null`: the server read found no figures for the contest's place. */
  readonly initialResult?: ElectionResult | null
  readonly initialEvent?: ElectionEvent
}) {
  const { i18n } = useLingui()
  const query = useElectionContest(contestKey, initialContest)
  const contest = query.data
  const eventQuery = useElectionEvent(contest?.eventKey ?? null, initialEvent)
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
    <div className="relative w-full overflow-x-clip bg-background">
      {contest ? (
        <Contest contest={contest} scopeKey={scopeKey} event={eventQuery.data ?? null} eventPending={eventQuery.isPending} onEventRetry={eventQuery.isError && !eventQuery.data ? () => void eventQuery.refetch() : undefined} initialResult={initialResult} notice={refreshError} />
      ) : (
        <RuledFrame className="py-10 sm:py-14">
          <ResultTrail />
          {/* The key names the page while its read is pending or has failed; it breaks anywhere rather than run off a phone. */}
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-3xl">{contestKey}</h1>
          {query.isError ? (
            <ElectionsLoadError onRetry={() => void query.refetch()}>
              <Trans>Datele scrutinului nu s-au încărcat.</Trans>
            </ElectionsLoadError>
          ) : (
            <HubPending rows={4} className="mt-8" />
          )}
        </RuledFrame>
      )}
    </div>
  )
}

const nameWithParty = (row: Contender) => (row.line === 'ind' && !row.bucket ? t`${row.name} (independent)` : row.party ? `${row.name} (${row.party})` : row.name)

/** What the votes say, in one or two sentences: never more than the server established. */
function useAnswer(contest: ElectionContest, result: ElectionResult | null | undefined, day: ElectionOccurrence | null, rows: readonly Contender[], elsewhere: boolean): ReactNode {
  const format = useAnalyticsFormat()
  if (contest.status === 'annulled') return rows.length > 0 ? t`Scrutinul a fost anulat. Cifrele sunt cele numărate înainte de anulare.` : t`Scrutinul a fost anulat.`
  if (day?.referendumValidity) {
    const validity = <ReferendumValidity validity={day.referendumValidity} />
    // The country's participation decides it, never one place's.
    return elsewhere ? <Trans>În toată țara: {validity}</Trans> : validity
  }
  if (!result) return null
  const first = firstOf(contest, result)
  if (first === null) return isIncompleteRoster(result) ? t`Sursa nu stabilește lista completă a concurenților. Afișăm voturile raportate, fără clasament.` : null
  if (first.kind === 'tie') return t`Egalitate la voturi între primii doi.`
  const who = nameWithParty(first.first)
  // Two sides are drawn with their shares: the sentence says the gap alone.
  if (isDuel(rows) && first.second !== null && first.gapVotes !== null) return t`${who} a primit cele mai multe voturi, cu ${format.n(first.gapVotes)} peste ${first.second.name}.`
  const much = first.first.share === null ? format.n(first.first.votes ?? 0) : format.pct(first.first.share, 2)
  if (first.second === null || first.gapVotes === null) return t`${who} a primit cele mai multe voturi: ${much}.`
  const gap = format.n(first.gapVotes)
  // The gap in points has its own figure, unless the seats take its place.
  if (first.gapPoints !== null && rows.some((row) => row.seats !== null)) return t`${who} a primit cele mai multe voturi: ${much}, cu ${gap} (${format.points(first.gapPoints).replace('+', '')}) peste ${first.second.name}.`
  return t`${who} a primit cele mai multe voturi: ${much}, cu ${gap} peste ${first.second.name}.`
}

function figuresOf(contest: ElectionContest, result: ElectionResult, rows: readonly Contender[], format: ReturnType<typeof useAnalyticsFormat>): readonly ResultFigure[] {
  const voted = turnoutOf(result, 'voted')
  const first = firstOf(contest, result)
  const twoDecimals = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // Seven digits do not fit a phone's third; the whole number stands in the ballots' counts.
  const short = (value: number) => (value >= 1_000_000 ? t`${twoDecimals.format(value / 1_000_000)} mil.` : format.n(value))
  const single = isSingleSeatOffice(contest.office)
  const phases = single ? [] : seatPhasesOf(result)
  const final = phases[0]?.key === 'final' ? phases[0].rows.reduce((sum, row) => sum + (row.seats ?? 0), 0) : null
  return [
    ...(voted ? [{ key: 'voted', value: short(Number(voted.value)), label: t`au votat`, suspect: voted.status === 'SUSPECT' }] : []),
    // How many ran is known only from a whole list of votes.
    ...(rows.some((row) => row.votes !== null) && !isIncompleteRoster(result) && !isReferendumBallot(contest.office) ? [{ key: 'contenders', value: format.n(rows.length), label: single ? t`candidați` : t`liste și candidați` }] : []),
    ...(final !== null
      ? [{ key: 'seats', value: format.n(final), label: t({ message: 'mandate', context: 'seats won in an election' }) }]
      : first?.kind === 'first' && first.gapPoints !== null
        ? [{ key: 'gap', value: twoDecimals.format(100 * first.gapPoints), label: t`puncte între primii doi` }]
        : []),
  ]
}

function Contest({
  contest,
  scopeKey,
  event,
  eventPending,
  onEventRetry,
  initialResult,
  notice,
}: {
  readonly contest: ElectionContest
  readonly scopeKey?: string
  /** `null`: not read yet, or not readable. */
  readonly event: ElectionEvent | null
  readonly eventPending: boolean
  /** Given only where the event's read failed: its days and the day's other contests are then unknown, not absent. */
  readonly onEventRetry?: () => void
  readonly initialResult?: ElectionResult | null
  readonly notice: ReactNode
}) {
  const { i18n } = useLingui()
  const format = useAnalyticsFormat()
  const query = useElectionResult(electionResultTarget(contest, scopeKey), initialResult)
  const result = query.data
  const day = event?.occurrences.find((entry) => entry.occurrenceKey === contest.occurrenceKey) ?? null
  const rows = result ? contendersOf(result, contest.office) : []
  // Said only once the figures are read: a pending read has nothing to qualify yet.
  const notes = useContestNotes(i18n, contest, result)
  const elsewhere = scopeKey !== undefined && scopeKey !== contest.jurisdiction.placeKey
  const answer = useAnswer(contest, result, day, rows, elsewhere)
  const referendum = isReferendumBallot(contest.office)
  const kind = contest.ballotKind ?? day?.kind
  const own = placeTitle(i18n, contest)
  const chosen = elsewhere ? (result?.place ?? null) : null
  // A place whose result failed or does not exist leaves the contest's own heading; one still read is named if its key can.
  const chosenTitle = chosen ? placeTitle(i18n, contest, chosen) : elsewhere && result === undefined && !query.isError ? placeTitleOfKey(i18n, scopeKey) : own
  const place = chosenTitle ?? <span className="inline-block h-[0.8em] w-[8ch] animate-pulse bg-muted align-baseline"><span className="sr-only">{t`Se încarcă`}</span></span>
  const when = dayTitle(i18n, contest.contestKey, kind, eventPending)
  const county = countyOf(chosen ?? contest.jurisdiction)
  const duel = isDuel(rows)
  const incomplete = result ? isIncompleteRoster(result) : false
  const withVotes = rows.some((row) => row.votes !== null)
  const loneAwards = result ? loneAwardsOf(result, contest.office) : []
  const phases = result && !isSingleSeatOffice(contest.office) ? seatPhasesOf(result) : []

  return (
    <>
      <header className="border-b">
        <RuledFrame className="py-7 sm:py-10">
          <ResultTrail
            event={{ electionKey: contest.eventKey, name: event ? eventName(i18n, event) : <Trans>Alegerea {contest.eventKey}</Trans>, ballotDate: event && day && day !== ballotDaysOf(event)[0] ? day.ballotDate : undefined }}
          />
          <div className="mt-5 grid grid-cols-1 items-start gap-x-12 gap-y-7 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">{officeLabel(i18n, contest.office)}</p>
              <h1 className={cn('mt-1 text-balance break-words font-extrabold leading-[1.06] tracking-[-0.03em] text-foreground', contest.ballotQuestion ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-5xl')}>{contest.ballotQuestion ?? (chosenTitle !== null ? `${chosenTitle}, ${when.text}` : <>{place}, {when.text}</>)}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
                <p>
                  {contest.ballotQuestion ? <>{place} · </> : null}
                  {county && !contest.ballotQuestion ? <>{county} · </> : null}
                  {day ? (
                    <>
                      {when.isDate && !contest.ballotQuestion ? null : <BallotDates day={day} />}
                      {kind ? <>{when.isDate && !contest.ballotQuestion ? null : ' · '}{ballotDayKindLabel(i18n, kind)}</> : null}
                    </>
                  ) : eventPending ? (
                    (contestBallotDate(i18n, contest.contestKey) ?? t`Se încarcă`)
                  ) : (
                    <span className="break-all font-mono text-xs">{contest.occurrenceKey}</span>
                  )}
                </p>
                <CaveatsMarker notes={notes} />
              </div>
              {answer ? <p className="mt-5 max-w-[40ch] text-pretty text-lg leading-snug text-foreground sm:text-xl">{answer}</p> : null}
              {!elsewhere ? <OtherDays contest={contest} event={event} /> : null}
              {notice}
            </div>
            {/* On a phone the picture comes before the figures. */}
            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {result !== undefined && query.isRefetchError ? <ElectionsRefreshError className="mb-6" onRetry={() => void query.refetch()} /> : null}
              {result ? (
                <Picture rows={rows} referendum={referendum}>
                  {phases.length > 0 ? <SeatPhases phases={phases} /> : null}
                </Picture>
              ) : result === null ? (
                <p role="status" className="border-y border-border/70 py-6 text-sm text-muted-foreground">
                  {elsewhere ? <Trans>Zona selectată nu are rezultate pentru acest scrutin.</Trans> : <Trans>Locul scrutinului nu are cifre în date.</Trans>}
                </p>
              ) : query.isError ? (
                <ElectionsLoadError onRetry={() => void query.refetch()}>
                  <Trans>Cifrele scrutinului nu s-au încărcat.</Trans>
                </ElectionsLoadError>
              ) : (
                // About the height of what was here, so the page keeps its place under a reader's hand.
                <HubPending rows={6} className="min-h-72" />
              )}
            </div>
            {result ? <ResultFigures figures={figuresOf(contest, result, rows, format)} /> : result === undefined && !query.isError ? <ResultLoading className="h-20" /> : null}
          </div>
        </RuledFrame>
      </header>

      <PlaceResultSearch contest={contest} scopeKey={scopeKey} />

      {result ? (
        <ResultBand id="rezultate" title={duel ? <Trans>Prezența la vot</Trans> : incomplete || !withVotes ? <Trans>Cifrele raportate</Trans> : referendum ? <Trans>Voturile și prezența</Trans> : isSingleSeatOffice(contest.office) ? <Trans>Toți candidații</Trans> : <Trans>Toate listele</Trans>}>
          <ResultNotes result={result} />
          {loneAwards.length > 0 ? <p className="mb-8 text-sm">{t`A primit mandatul, după sursă: ${loneAwards.join(', ')}.`}</p> : null}
          <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
            {duel ? null : <div className="min-w-0 lg:col-span-7">
              {withVotes ? null : (
                <p className="mb-6 border-y border-border/70 py-6 text-sm text-muted-foreground">
                  <Trans>Voturile nu sunt în date.</Trans>
                </p>
              )}
              {rows.length > 0 ? <Ranking key={scopeKey ?? ''} rows={rows} top={isSingleSeatOffice(contest.office) ? 12 : 8} /> : null}
            </div>}
            <div className={cn('min-w-0', duel ? 'lg:col-span-8' : 'lg:col-span-5')}>
              <BallotCounts result={result} referendum={referendum} />
            </div>
          </div>
        </ResultBand>
      ) : null}

      {!elsewhere && hasLocalityLeaders(contest) && contest.jurisdiction.countyCode ? <LocalityLeaders contest={contest} county={contest.jurisdiction.countyCode} name={own} /> : null}
      {!elsewhere ? <OtherEditions contest={contest} /> : null}
      {!elsewhere && event ? <SameDay contest={contest} event={event} /> : null}
      {!elsewhere && onEventRetry ? (
        <section className="border-b">
          <RuledFrame className="py-6">
            <ElectionsLoadError onRetry={onEventRetry}>
              <Trans>Datele alegerii nu s-au încărcat.</Trans>
            </ElectionsLoadError>
          </RuledFrame>
        </section>
      ) : null}
      <Record contest={contest} day={day} eventPending={eventPending} place={chosen?.sirutaCode ? placeTitle(i18n, contest, chosen) : own} siruta={chosen?.sirutaCode ?? contest.jurisdiction.sirutaCode} />
    </>
  )
}

/** The result's picture: two sides for two contenders, a hundred votes for more, the seats under either. */
function Picture({ rows, referendum, children }: { readonly rows: readonly Contender[]; readonly referendum: boolean; readonly children: ReactNode }) {
  const shares = rows.length > 0 && rows.every((row) => row.share !== null)
  const duel = isDuel(rows)
  if (!shares && !children) return null
  return (
    <div className="space-y-7 border bg-background p-5 shadow-sm sm:p-6">
      {shares ? (
        <div>
          <h2 className="mb-5 text-sm font-semibold">{duel ? referendum ? <Trans>Răspunsul</Trans> : <Trans>Rezultatul</Trans> : <Trans>Din 100 de voturi valabile</Trans>}</h2>
          {duel ? <Duel rows={rows} large /> : <HundredVotes rows={rows} />}
        </div>
      ) : (
        <h2 className="sr-only">
          <Trans>Mandatele</Trans>
        </h2>
      )}
      {children}
    </div>
  )
}

/** What a reader must know of these figures before the marker: how the seats were given, and which limits the votes use. */
function ResultNotes({ result }: { readonly result: ElectionResult }) {
  const has = (code: string) => result.tallies.some((row) => row.issues.includes(code))
  const seats = (code: string) => result.tallies.some((row) => row.measure === 'mandates' && row.issues.includes(code))
  if (!seats('EUROPEAN_SEAT_EFFECTIVE_2020') && !seats('EDITION_FINAL_ALLOCATION') && !has('HISTORICAL_UAT_BOUNDARIES')) return null
  return (
    <div className="mb-8 max-w-[75ch] space-y-2 text-sm text-muted-foreground">
      {seats('EUROPEAN_SEAT_EFFECTIVE_2020') ? (
        <p>
          <Trans>BEC a repartizat 33 de mandate. La ședința constitutivă, România avea 32 de eurodeputați, dintre care opt ai PSD. Victor Negrescu a preluat al nouălea mandat al PSD la 1 februarie 2020, după retragerea Regatului Unit din Uniunea Europeană.</Trans>
        </p>
      ) : null}
      {seats('EDITION_FINAL_ALLOCATION') ? (
        <p>
          <Trans>Mandatele reprezintă alocarea finală pentru întreaga ediție, cu toate zilele de vot.</Trans>
        </p>
      ) : null}
      {has('HISTORICAL_UAT_BOUNDARIES') ? (
        <p>
          <Trans>Rezultatele locale folosesc limitele administrative de la data votului. Numele și limitele actuale pot fi diferite.</Trans>
        </p>
      ) : null}
    </div>
  )
}

/** The ways on, and the record for whoever cites it: closed until asked for. */
function Record({ contest, day, eventPending, place, siruta }: { readonly contest: ElectionContest; readonly day: ElectionOccurrence | null; readonly eventPending: boolean; readonly place: string; readonly siruta: string | null }) {
  const { i18n } = useLingui()
  const link = 'inline-flex min-h-11 items-center font-medium underline underline-offset-4'
  return (
    <section className="border-b">
      <RuledFrame className="py-6 text-sm">
        <p className="flex flex-wrap gap-x-8">
          {siruta ? (
            <Link to="/alegeri/loc/$siruta" params={{ siruta }} className={link}>
              <Trans>Toate alegerile din {place}</Trans>
            </Link>
          ) : null}
          <Link to="/alegeri/$electionKey" params={{ electionKey: contest.eventKey }} search={{ data: undefined, functie: undefined, total: undefined, zona: undefined, arie: undefined, judet: undefined, pagina: undefined }} className={link}>
            <Trans>Rezultatul din toată țara</Trans>
          </Link>
        </p>
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline-offset-4 hover:underline">
            <Trans>Despre aceste date</Trans>
          </summary>
          <ElectionsFactList className="mt-4 pb-4" facts={contestFacts(contest, day, eventPending, i18n)} />
        </details>
      </RuledFrame>
    </section>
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
              <Link to="/alegeri/contest/$contestKey" params={{ contestKey: contest.replacedBy }} search={{ loc: undefined }} className="text-primary underline-offset-4 hover:underline">
                {contest.replacedBy}
              </Link>
            ),
            code: true,
          },
        ]
      : []),
    { label: <Trans>Surse</Trans>, value: <Trans>Autoritatea Electorală Permanentă, Biroul Electoral Central</Trans> },
    { label: <Trans>Cheia scrutinului</Trans>, value: contest.contestKey, code: true },
  ]
}
