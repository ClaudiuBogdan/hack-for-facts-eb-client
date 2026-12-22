import { useEffect, useState, type SyntheticEvent } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { selectTriggerClassName } from '@/components/ui/select'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { ROMANIA_COUNTIES } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import {
  ELECTION_PLACE_TYPES,
  ELECTIONS_PAGE_SIZE,
  parseElectionContestsSearch,
  type ElectionContest,
  type ElectionContestPage,
  type ElectionContestsSearch,
  type ElectionEvent,
  type ElectionOccurrence,
  type ElectionRace,
} from '@/schemas/elections-catalog'
import {
  BallotDates,
  CompetitorName,
  ElectionsCount,
  ElectionsFilterForm,
  ElectionsListBody,
  FILTER_FIELD_CLASS,
  FILTER_LABEL_CLASS,
  ReferendumValidity,
  ROW_CLASS,
  ROW_LINK_CLASS,
} from '../../catalog/catalog-parts'
import { ballotDayKindLabel, contestPlaceName, formatCount, formatIsoDate, formatPercent, isReferendumBallot, officeLabel, placeTypeLabel } from '../../catalog/elections-catalog-text'
import { useElectionContests } from '../../hooks/use-elections-catalog'
import { asksForContests, ballotDaysOf, CONTESTS_ID, selectBallotDay } from '../../lib/election-days'

/**
 * Every contest of one ballot day, a page at a time in the API's order, filtered by office, place type and county: the
 * complete list, at the end of the page and closed until opened (owner, 22 December 2026). An address that asks for the
 * list (a filter, a later page, a day the election has not, `#scrutine`) opens it; `?data=` alone only sets its day.
 * Nothing is read while it is closed.
 */

export function ContestList({ event, search, onSearchChange, initialContests }: {
  readonly event: ElectionEvent
  readonly search: ElectionContestsSearch
  readonly onSearchChange: (next: ElectionContestsSearch) => void
  /** The server's first contests, with the day they were read for. */
  readonly initialContests?: { readonly occurrenceKey: string; readonly page: ElectionContestPage }
}) {
  const { i18n } = useLingui()
  const { hash } = useLocation()
  const asked = asksForContests(event, search)
  const [open, setOpen] = useState(asked)
  // The hash is the browser's alone: the server's list is closed, and opens once the page is live.
  const linked = hash === CONTESTS_ID
  useEffect(() => {
    if (linked || asked) setOpen(true)
  }, [linked, asked])

  const day = selectBallotDay(event, search.data)
  const occurrenceKey = day?.occurrenceKey ?? null
  // An anonymous visitor reads the first page only (owner, 1 December 2026):
  // `?pagina=N` stays in the address and is read once the visitor is known to
  // be signed in. Until then the list, its count and its pager are page 1's,
  // as the server rendered them.
  const holdPage = useHoldLaterPage((search.pagina ?? 1) > 1)
  const listSearch = holdPage ? { ...search, pagina: undefined } : search
  // The server's list seeds this day's query only.
  const seed = initialContests && initialContests.occurrenceKey === occurrenceKey ? initialContests.page : undefined
  const query = useElectionContests(open ? occurrenceKey : null, listSearch, seed)
  const data = query.data
  const page = listSearch.pagina ?? 1
  const gate = usePagingGate({ hasMore: data !== undefined && page * ELECTIONS_PAGE_SIZE < data.total, error: query.error })
  const filtered = search.functie !== undefined || search.arie !== undefined || search.judet !== undefined
  const goToPage = (next: number) => {
    onSearchChange({ ...search, pagina: next > 1 ? next : undefined })
    document.getElementById(CONTESTS_ID)?.scrollIntoView({ block: 'start' })
  }
  const total = ballotDaysOf(event).flatMap((item) => item.offices).reduce((sum, office) => sum + office.contests, 0)

  return (
    <section id={CONTESTS_ID} aria-labelledby="elections-contests-title" className="scroll-mt-16 border-b">
      <RuledFrame className="py-6">
        <details open={open} onToggle={(toggled: SyntheticEvent<HTMLDetailsElement>) => setOpen(toggled.currentTarget.open)}>
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 underline-offset-4 hover:underline">
            <h2 id="elections-contests-title" className="text-lg font-semibold tracking-tight text-foreground">
              <Trans>Toate scrutinele</Trans>
            </h2>
            <span className="text-sm text-muted-foreground">
              {contestCount(total)}
              {search.data !== undefined && day ? <> · {formatIsoDate(i18n.locale, day.ballotDate)}</> : null}
            </span>
          </summary>
          {open ? (
            <div className="pb-6 pt-4">
              <p className="max-w-[70ch] text-sm text-muted-foreground">
                {event.family === 'referendum' ? <Trans>Alege o întrebare pentru a vedea voturile și prezența.</Trans> : <Trans>Fiecare scrutin al zilei de vot alese: o funcție într-un loc, cu primul la voturi. Primul la voturi nu este un mandat.</Trans>}
              </p>

              <BallotDays event={event} selected={day} />

              {day ? (
                <>
                  <ContestFilters
                    key={JSON.stringify([day.occurrenceKey, search.functie ?? null, search.arie ?? null, search.judet ?? null])}
                    day={day}
                    search={search}
                    onApply={(next) => onSearchChange(next)}
                  />
                  {/* A failed read has no count to hold a place for. */}
                  {!data && query.isError ? null : (
                    <div className="mt-6 flex items-center gap-3">
                      <ElectionsCount pending={!data || query.isPlaceholderData}>{data ? contestCount(data.total) : null}</ElectionsCount>
                      {data && !query.isPlaceholderData ? <CaveatsMarker notes={listNotes(data.items)} /> : null}
                    </div>
                  )}
                  <ElectionsListBody
                    query={query}
                    page={page}
                    label={t`Scrutinele zilei de vot`}
                    loadingLabel={t`Se încarcă scrutinele`}
                    loadError={<Trans>Lista scrutinelor nu s-a încărcat.</Trans>}
                    emptyTitle={filtered ? t`Niciun scrutin al zilei nu corespunde filtrelor.` : t`Ziua de vot nu are scrutine în date.`}
                    onPageChange={goToPage}
                    renderItem={(contest) => <ContestRow key={contest.contestKey} contest={contest} />}
                    gate={gate}
                  />
                </>
              ) : (
                <p role="status" className="mt-6 border-y border-border/70 py-6 text-sm text-muted-foreground">
                  {search.data !== undefined ? <Trans>Alegerea nu are o zi de vot la data {search.data}.</Trans> : <Trans>Alegerea nu are zile de vot în date.</Trans>}
                </p>
              )}
            </div>
          ) : null}
        </details>
      </RuledFrame>
    </section>
  )
}

/** The API's exact total of the day's contests for the filters, never a sum of pages. */
function contestCount(total: number): string {
  return plural(total, { one: '# scrutin publicat', few: '# scrutine publicate', other: '# de scrutine publicate' })
}

/** The event's ballot days as links: choosing one starts its list from the first page, without filters. */
function BallotDays({ event, selected }: { readonly event: ElectionEvent; readonly selected: ElectionOccurrence | null }) {
  const { i18n } = useLingui()
  const days = ballotDaysOf(event)
  const first = days[0]
  return (
    <nav aria-label={t`Zilele de vot`} className="mt-8">
      <ul className="flex flex-wrap gap-2">
        {days.map((day) => {
          const current = day.occurrenceKey === selected?.occurrenceKey
          return (
            <li key={day.occurrenceKey}>
              <Link
                to="/alegeri/$electionKey"
                params={{ electionKey: event.eventKey }}
                hash={CONTESTS_ID}
                // The first day is the address without a date.
                search={{ data: day === first ? undefined : day.ballotDate, functie: undefined, total: undefined, zona: undefined, arie: undefined, judet: undefined, pagina: undefined }}
                resetScroll={false}
                // Active only on an exact address: the first day's date-free link must not match a later day's.
                activeOptions={{ exact: true, includeSearch: true, explicitUndefined: true }}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 flex-col justify-center rounded-md border px-3 py-1.5 text-left text-sm transition-colors sm:min-h-0',
                  current ? 'border-foreground bg-foreground text-background' : 'border-border text-foreground hover:bg-muted/60',
                )}
              >
                <span className="font-medium"><BallotDates day={day} /></span>
                <span className={cn('text-xs', current ? 'text-background/80' : 'text-muted-foreground')}>
                  {ballotDayKindLabel(i18n, day.kind)}
                  {day.referendumValidity ? <> · <ReferendumValidity validity={day.referendumValidity} /></> : null}
                  {day.status === 'annulled' ? (
                    <>
                      , <Trans>anulat</Trans>
                    </>
                  ) : null}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The office, place type and county as one form; applying starts the list again from its first page. */
function ContestFilters({
  day,
  search,
  onApply,
}: {
  readonly day: ElectionOccurrence
  readonly search: ElectionContestsSearch
  readonly onApply: (next: ElectionContestsSearch) => void
}) {
  const { i18n } = useLingui()
  const [office, setOffice] = useState(search.functie ?? '')
  const [placeType, setPlaceType] = useState<string>(search.arie ?? '')
  const [county, setCounty] = useState(search.judet ?? '')
  // The day's own offices, with their counts; an office in the address the day does not list is offered too, and sent as it is.
  const offices: readonly { readonly office: string; readonly contests: number | null }[] =
    search.functie === undefined || day.offices.some((entry) => entry.office === search.functie)
      ? day.offices
      : [...day.offices, { office: search.functie, contests: null }]

  return (
    <ElectionsFilterForm
      label={t`Filtrează scrutinele`}
      active={search.functie !== undefined || search.arie !== undefined || search.judet !== undefined}
      onApply={() =>
        onApply(
          // Through the address's own parser; the day stays the one chosen.
          parseElectionContestsSearch({
            data: search.data, total: search.total, zona: search.zona,
            functie: office === '' ? undefined : office,
            arie: placeType === '' ? undefined : placeType,
            judet: county === '' ? undefined : county,
          }),
        )
      }
      onClear={() => onApply(parseElectionContestsSearch({ data: search.data, total: search.total, zona: search.zona }))}
    >
      <div className={FILTER_FIELD_CLASS}>
        <label htmlFor="elections-filter-office" className={FILTER_LABEL_CLASS}>
          <Trans>Funcție</Trans>
        </label>
        <select
          id="elections-filter-office"
          value={office}
          onChange={(event) => setOffice(event.target.value)}
          className={cn(selectTriggerClassName, 'text-base md:text-sm')}
        >
          <option value="">{t`Oricare`}</option>
          {offices.map((entry) => (
            <option key={entry.office} value={entry.office}>
              {entry.contests === null ? officeLabel(i18n, entry.office) : `${officeLabel(i18n, entry.office)} (${formatCount(i18n.locale, String(entry.contests))})`}
            </option>
          ))}
        </select>
      </div>
      <div className={FILTER_FIELD_CLASS}>
        <label htmlFor="elections-filter-place-type" className={FILTER_LABEL_CLASS}>
          <Trans>Tip de loc</Trans>
        </label>
        <select
          id="elections-filter-place-type"
          value={placeType}
          onChange={(event) => setPlaceType(event.target.value)}
          className={cn(selectTriggerClassName, 'text-base md:text-sm')}
        >
          <option value="">{t`Oricare`}</option>
          {ELECTION_PLACE_TYPES.map((value) => (
            <option key={value} value={value}>
              {placeTypeLabel(i18n, value)}
            </option>
          ))}
        </select>
      </div>
      <div className={FILTER_FIELD_CLASS}>
        <label htmlFor="elections-filter-county" className={FILTER_LABEL_CLASS}>
          <Trans>Județ</Trans>
        </label>
        <select
          id="elections-filter-county"
          value={county}
          onChange={(event) => setCounty(event.target.value)}
          className={cn(selectTriggerClassName, 'text-base md:text-sm')}
        >
          <option value="">{t`Oricare`}</option>
          {ROMANIA_COUNTIES.map((entry) => (
            <option key={entry.code} value={entry.code}>
              {entry.nameRo}
            </option>
          ))}
        </select>
      </div>
    </ElectionsFilterForm>
  )
}

/** One contest: its place is the link; the office, the county and an annulment under it; the first by votes at the right. */
function ContestRow({ contest }: { readonly contest: ElectionContest }) {
  const { i18n } = useLingui()
  const place = contest.jurisdiction
  const details = [
    ...(contest.ballotKind ? [ballotDayKindLabel(i18n, contest.ballotKind)] : []),
    officeLabel(i18n, contest.office),
    // A county's own name is the link already.
    place.placeType === 'county' ? null : place.countyName,
    contest.status === 'annulled' ? t`anulat` : null,
    contest.replacedBy !== null ? t`înlocuit` : null,
  ].filter((value): value is string => value !== null)
  return (
    <li className={ROW_CLASS}>
      <div className="min-w-0">
        <Link to="/alegeri/contest/$contestKey" params={{ contestKey: contest.contestKey }} className={cn(ROW_LINK_CLASS, 'break-words')}>
          {contest.ballotQuestion ?? contestPlaceName(i18n, contest)}
        </Link>
        <p className="mt-1 text-xs text-muted-foreground">{details.join(' · ')}</p>
      </div>
      {isReferendumBallot(contest.office) ? null : <RaceSummary contest={contest} />}
    </li>
  )
}

/**
 * The leader by votes and their share, or the tie; never a winner. The API
 * computes a race only where the place's vote tallies count the same voters
 * and none is suspect, so a contest without one may still have votes: it is
 * said as not computed, never as no votes. A race's own qualifications
 * (partial, not final, flagged) are marked on its row.
 */
function RaceSummary({ contest }: { readonly contest: ElectionContest }) {
  const { i18n } = useLingui()
  const race = contest.race
  const className = 'shrink-0 text-xs text-muted-foreground sm:max-w-[45%] sm:text-right'
  if (race === null) {
    return (
      <span className={className}>
        <Trans>Primul la voturi: necalculat</Trans>
      </span>
    )
  }
  const marks = raceMarks(race)
  const mark = marks.length > 0 ? <span className="text-amber-800 dark:text-amber-300"> · {marks.join(', ')}</span> : null
  if (race.tied) {
    return (
      <span className={className}>
        <Trans>Egalitate la voturi între primii doi</Trans>
        {mark}
      </span>
    )
  }
  const share = race.leader.share ? formatPercent(i18n.locale, race.leader.share.percent) : null
  return (
    <span className={className}>
      <Trans>Primul la voturi:</Trans>{' '}
      <span className="text-foreground">
        <CompetitorName competitor={race.leader.competitor} />
      </span>
      {share ? <span className="tabular-nums">, {share}</span> : null}
      {mark}
    </span>
  )
}

/** What qualifies one race, in a word each; an unchecked race is said once for the list, behind its marker. */
function raceMarks(race: ElectionRace): readonly string[] {
  return [
    race.geographicCompleteness === 'partial' ? t`incomplet` : null,
    race.finality === 'provisional' ? t`provizoriu` : null,
    race.finality === 'unknown' ? t`finalitate necunoscută` : null,
    race.issues.length > 0 ? t`cu semnalări` : null,
  ].filter((value): value is string => value !== null)
}

/** The notes behind the list's one marker, said of the rows on screen. */
function listNotes(contests: readonly ElectionContest[]): readonly string[] {
  return [
    contests.some((contest) => contest.race?.status === 'UNCHECKED')
      ? t`Unele clasamente nu au un total publicat separat cu care să fie comparate.`
      : null,
    contests.some((contest) => contest.race === null)
      ? t`„Necalculat": lipsesc voturi sau lista completă a concurenților, ori cifrele nu sunt comparabile.`
      : null,
    contests.some((contest) => contest.race !== null && raceMarks(contest.race).length > 0)
      ? t`Un clasament incomplet, provizoriu sau cu semnalări e marcat pe rândul lui; detaliile sunt pe pagina scrutinului.`
      : null,
  ].filter((value): value is string => value !== null)
}
