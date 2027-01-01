import { useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import type { I18n } from '@lingui/core'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useWarmRouteCode } from '@/hooks/use-warm-route-code'
import { cn } from '@/lib/utils'
import type { ElectionContestPage, ElectionContestsSearch, ElectionEvent } from '@/schemas/elections-catalog'
import { useAnalyticsFormat } from '../analytics/lib/analytics-format'
import { useElectionEvent } from '../hooks/use-elections-catalog'
import { ballotDaysOf, countyOnlyOffices, selectBallotDay } from '../lib/election-days'
import { BallotCounts } from '../results/components/ballot-counts'
import { ContestCards } from '../results/components/contest-cards'
import { ContestList } from '../results/components/contest-list'
import { CountyStory } from '../results/components/county-story'
import { CountyTotals } from '../results/components/county-totals'
import { EditionNeighbours, EditionStrip } from '../results/components/edition-strip'
import { ElectionPicture, ReferendumPicture } from '../results/components/election-picture'
import { ElectionResults, EntryState } from '../results/components/election-results'
import { PlaceSearchBand } from '../results/components/place-search-band'
import { ResultBand, ResultFigures, ResultLoading, ResultTrail } from '../results/components/result-frame'
import { TurnoutSection } from '../results/components/turnout-section'
import { ViewNotes } from '../results/components/view-notes'
import { useEditions } from '../results/hooks/use-editions'
import { useElectionViews } from '../results/hooks/use-election-views'
import { placeTitleOf } from '../results/lib/contest-words'
import { ballotOf, isPartialElection, type ElectionSeed, type View } from '../results/lib/election-views'
import { electionAnswer, electionFigures, electionTitle, sourceLabel } from '../results/lib/election-words'
import { hasCounties } from '../results/hooks/use-view-counties'
import { BallotDates, ElectionsFactList, ElectionsLoadError, ElectionsRecordMissing, ElectionsRefreshError, ReferendumValidity, type ElectionsFact } from './catalog-parts'
import { turnoutOf } from './contest-figures'
import { ballotDayKindLabel, buildEventDocumentTitle, familyLabel, formatIsoDate } from './elections-catalog-text'

type DayContests = { readonly occurrenceKey: string; readonly page: ElectionContestPage }

/**
 * `/alegeri/$electionKey` — one election from its result down (owner, 22 December 2026;
 * `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md`): who came first and a picture of it, the other
 * years, the full result, the counties, how many voted; then every contest, closed, and the record's keys. The result
 * the page opens on is the last round, the chamber or office the address names, or the mayoralties; one that failed says
 * so and is never replaced by an earlier round. An election with nothing for the whole country shows its contests.
 */
export function ElectionEditionPage({
  electionKey,
  search,
  onSearchChange,
  initialEvent,
  initialContests,
  openingContests,
  seed,
}: {
  readonly electionKey: string
  readonly search: ElectionContestsSearch
  readonly onSearchChange: (next: ElectionContestsSearch) => void
  readonly initialEvent?: ElectionEvent
  /** The server's first contests for the list, with the day they were read for. */
  readonly initialContests?: DayContests
  /** The contests the page opens on, read without filters: a referendum's questions, a by-election's races. */
  readonly openingContests?: DayContests
  /** The results the server read for this address. */
  readonly seed?: ElectionSeed
}) {
  const { i18n } = useLingui()
  const query = useElectionEvent(electionKey, initialEvent)
  const event = query.data
  useClientDocumentTitle(event ? buildEventDocumentTitle(i18n, { eventKey: electionKey, event }) : null)
  useWarmRouteCode('/alegeri/contest/$contestKey')

  const refreshError = query.isRefetchError ? <ElectionsRefreshError className="mt-6" onRetry={() => void query.refetch()} /> : null

  if (event === null) {
    return (
      <ElectionsRecordMissing title={<Trans>Alegerea nu a fost găsită</Trans>} notice={refreshError}>
        <Trans>Nu există o alegere cu rezultate publicate sub cheia {electionKey}.</Trans>
      </ElectionsRecordMissing>
    )
  }
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      {event ? (
        <Election event={event} search={search} onSearchChange={onSearchChange} initialContests={initialContests} openingContests={openingContests} seed={seed} notice={refreshError} />
      ) : (
        <RuledFrame className="py-10 sm:py-14">
          <ResultTrail />
          {/* The key names the page while its read is pending or has failed. */}
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-3xl">{electionKey}</h1>
          {query.isError ? (
            <ElectionsLoadError onRetry={() => void query.refetch()}>
              <Trans>Datele alegerii nu s-au încărcat.</Trans>
            </ElectionsLoadError>
          ) : (
            <HubPending rows={3} className="mt-8" />
          )}
        </RuledFrame>
      )}
    </div>
  )
}

function Election({ event, search, onSearchChange, initialContests, openingContests, seed, notice }: {
  readonly event: ElectionEvent
  readonly search: ElectionContestsSearch
  readonly onSearchChange: (next: ElectionContestsSearch) => void
  readonly initialContests?: DayContests
  readonly openingContests?: DayContests
  readonly seed?: ElectionSeed
  readonly notice: ReactNode
}) {
  const { i18n } = useLingui()
  const format = useAnalyticsFormat()
  // The browser's next address brings no seed: what the server counted stays until the table arrives.
  const [kept] = useState(seed)
  const { entries, leading, listing, edition, editionFailed, stale, retry } = useElectionViews({ event, search, seed: seed ?? kept, contests: event.family === 'referendum' ? openingContests?.page : undefined })
  // The page's own result first, its own table included; the other years' tables follow it.
  const isCounting = entries.some((entry) => entry.source.kind === 'mayoralties') && !edition && !editionFailed
  const settled = !isCounting && (leading ? leading.state !== 'pending' : listing !== 'pending')
  const { editions, listing: years, retry: retryEditions } = useEditions(event, settled)

  const views = entries.flatMap((entry) => (entry.state === 'served' ? [entry.view] : []))
  const view = leading?.state === 'served' ? leading.view : null
  const place = leading?.source.kind === 'result' ? leading.source.place : null
  const partial = isPartialElection(event)
  const days = ballotDaysOf(event)
  const validity = days.find((day) => day.referendumValidity)?.referendumValidity
  const annulled = leading?.source.day.status === 'annulled'
  // The owner, 31 December 2026: these votes stay, and the page names their source. Official ones will not carry the code.
  const isCopied = event.eventKey === 'ro:parliamentary:2014' && views.some((item) => item.result?.tallies.some((row) => row.measure === 'votes' && row.issues.includes('REFERENCE_SECONDARY_SOURCE')))
  const several = event.family === 'referendum' && entries.length > 1
  const answer = several ? t`${entries.length} întrebări în aceeași zi.` : view ? electionAnswer({ event, view, views, format }) : annulled ? t`Alegerile au fost anulate.` : null
  const mapped = views.filter(hasCounties)
  const drawn = entries.filter((entry) => entry.source.kind === 'mayoralties' || ballotOf(entry.source) !== null).map((entry) => entry.source.office)
  const listDay = selectBallotDay(event, search.data) ?? selectBallotDay(event, undefined)
  const countyOffices = countyOnlyOffices(event, listDay, drawn, search)
  const counted = turnoutViewOf(view, views)
  const isLocal = event.family === 'local'
  const nothing = entries.length === 0 && listing === 'ready'

  const story = mapped.length > 0 ? (
    <CountyStory
      views={mapped}
      event={event}
      leading={leading?.source ?? null}
      countryOnly={leading?.source.kind === 'result' && ballotOf(leading.source) === null && !countyOffices.includes(leading.source.office)}
      edition={edition}
      onEditionRetry={editionFailed ? retry : null}
      county={search.zona}
      onCounty={(zona) => onSearchChange({ ...search, zona })}
    />
  ) : null

  return (
    <>
      <header className="border-b">
        <RuledFrame className="py-7 sm:py-10">
          <ResultTrail />
          <div className={cn('mt-5 grid grid-cols-1 items-start gap-x-12 gap-y-7', !nothing && 'lg:grid-cols-2 lg:grid-rows-[auto_1fr]')}>
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">{place ? placeTitleOf(place) : familyLabel(i18n, event.family)}</p>
              <h1 className="mt-1 max-w-[18ch] text-balance break-words text-3xl font-extrabold leading-[1.06] tracking-[-0.03em] text-foreground sm:text-5xl">{electionTitle(i18n, event, place !== null)}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
                <p>
                  {days.map((day, index) => (
                    <span key={day.occurrenceKey}>
                      {index > 0 ? ' · ' : null}
                      <BallotDates day={day} />
                      {day.kind === 'general' ? null : <>, {ballotDayKindLabel(i18n, day.kind)}</>}
                    </span>
                  ))}
                </p>
                {/* Several questions have each its own, beside it. */}
                {view && !several ? <ViewNotes view={view} /> : null}
              </div>
              {isCopied ? (
                <p className="mt-4 max-w-[60ch] text-sm text-muted-foreground">
                  <Trans>Voturile pe liste vin din copia păstrată de Rezultate Vot și nu sunt verificate cu un document oficial. Prezența și mandatele vin din documente oficiale.</Trans>
                </p>
              ) : null}
              {answer || validity ? (
                <p className="mt-5 max-w-[40ch] text-pretty text-lg leading-snug text-foreground sm:text-xl">
                  {answer} {validity ? <ReferendumValidity validity={validity} /> : null}
                </p>
              ) : leading?.state === 'pending' ? (
                <ResultLoading className="mt-5 h-14 max-w-md" />
              ) : null}
              {stale ? <ElectionsRefreshError className="mt-6" onRetry={retry} /> : null}
              {notice}
            </div>
            {/* On a phone the picture comes before the figures. */}
            {nothing ? null : (
              <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
                {event.family === 'referendum' && leading ? (
                  <ReferendumPicture entries={entries} onRetry={retry} />
                ) : view ? (
                  <ElectionPicture event={event} view={view} views={views} onOffice={(total) => onSearchChange({ ...search, total })} />
                ) : leading ? (
                  <EntryState entry={leading} onRetry={retry} />
                ) : listing === 'error' ? (
                  <ElectionsLoadError onRetry={retry}>
                    <Trans>Rezultatele nu s-au încărcat.</Trans>
                  </ElectionsLoadError>
                ) : (
                  <ResultLoading className="h-72" />
                )}
              </div>
            )}
            {view && !several ? <ResultFigures figures={electionFigures({ event, view, views, format })} /> : null}
          </div>
        </RuledFrame>
      </header>

      <EditionStrip family={event.family} editions={editions} listing={years} current={event.eventKey} onRetry={retryEditions} />
      {isLocal ? <PlaceSearchBand withSeats={!partial} /> : null}
      {nothing ? <ContestCards event={event} initialContests={openingContests} /> : null}
      {isLocal ? story : null}
      <ElectionResults event={event} entries={entries} leading={leading?.source.key ?? null} onRetry={retry} />
      {isLocal ? null : story}
      {countyOffices.length > 0 && listDay ? <CountyTotals event={event} day={listDay} offices={countyOffices} search={search} onSearchChange={onSearchChange} /> : null}
      {several && views.length > 0 ? (
        <ResultBand id="prezenta" title={<Trans>Prezența</Trans>}>
          <div className="grid gap-10 lg:grid-cols-2">
            {views.map(({ source, result }) => result ? (
              <BallotCounts key={source.key} result={result} referendum title={sourceLabel(i18n, source)} />
            ) : null)}
          </div>
        </ResultBand>
      ) : counted ? <TurnoutSection event={event} view={counted} label={counted === view && views.length < 2 ? null : sourceLabel(i18n, counted.source)} onlyCountry={!isLocal && !partial && place === null && drawn.length === 0} /> : null}
      <ContestList event={event} search={search} onSearchChange={onSearchChange} initialContests={initialContests} />
      <Record event={event} isCopied={isCopied} />
      <EditionNeighbours editions={editions} current={event.eventKey} />
    </>
  )
}

const hasTurnout = (view: View) => view.result !== null && turnoutOf(view.result, 'voted') !== null

/** The result whose ballots are counted: the page's own, else the mayors' votes, else the first that has them. */
function turnoutViewOf(view: View | null, views: readonly View[]): View | null {
  if (view && hasTurnout(view)) return view
  const counted = views.filter(hasTurnout)
  return counted.find((item) => item.source.office === 'mayor') ?? counted[0] ?? null
}

/** The record for whoever cites it: closed until asked for. */
function Record({ event, isCopied }: { readonly event: ElectionEvent; readonly isCopied: boolean }) {
  const { i18n } = useLingui()
  return (
    <section className="border-b">
      <RuledFrame className="py-6 text-sm">
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline-offset-4 hover:underline">
            <Trans>Despre aceste date</Trans>
          </summary>
          <ElectionsFactList className="mt-4 pb-4" facts={eventFacts(event, i18n, isCopied)} />
        </details>
      </RuledFrame>
    </section>
  )
}

function eventFacts(event: ElectionEvent, i18n: I18n, isCopied: boolean): readonly ElectionsFact[] {
  return [
    { label: <Trans>Tip</Trans>, value: familyLabel(i18n, event.family) },
    { label: <Trans>An</Trans>, value: String(event.year) },
    { label: <Trans>Surse</Trans>, value: isCopied ? <Trans>Autoritatea Electorală Permanentă, Biroul Electoral Central; voturile pe liste: Rezultate Vot</Trans> : <Trans>Autoritatea Electorală Permanentă, Biroul Electoral Central</Trans> },
    {
      label: <Trans>Cifre publicate pe platformă</Trans>,
      value: <time dateTime={event.publication.activatedAt}>{formatIsoDate(i18n.locale, event.publication.activatedAt)}</time>,
    },
    { label: <Trans>Cheia alegerii</Trans>, value: event.eventKey, code: true },
  ]
}
