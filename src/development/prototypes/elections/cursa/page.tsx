import { useMemo, useRef, type ReactNode } from 'react'
import { Link, useSearch } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import type { UatMapControls } from '@/components/maps/uat/uat-choropleth'
import { CountyPlacesShapes, type LocalityMapRow } from '@/features/elections/analytics/components/county-places-shapes'
import { useLocalityTable, useMapGeometry } from '@/features/elections/analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '@/features/elections/analytics/lib/analytics-format'
import { placeName } from '@/features/elections/analytics/lib/display-name'
import { lineLabel } from '@/features/elections/analytics/lib/lines'
import { useContestNotes } from '@/features/elections/catalog/contest-figures'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { ballotDayKindLabel, eventName, officeLabel } from '@/features/elections/catalog/elections-catalog-text'
import { electionResultQueryOptions, useElectionContest, useElectionEvent, useElectionResult } from '@/features/elections/hooks/use-elections-catalog'
import { isSingleSeatOffice } from '@/features/elections/lib/ballot-candidate'
import { mayorOccurrence } from '@/features/elections/lib/mayor-ballots'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionEvent, ElectionResult } from '@/schemas/elections-catalog'
import { Duel, HundredVotes, Ranking, SeatBar, Swatch } from '../alegere/charts'
import { contendersOf, lineFor, paintOf, seatPhasesOf, type Contender, type Paint } from '../alegere/data'
import { Band, ContestLink, ElectionLink, Failed, Figures, PAGE, Pending, useDate, type Figure } from '../alegere/parts'
import { PROTOTYPE_MARKER, WayHome } from '../pagini/parts'

/**
 * One contest, `/alegeri/contest/$contestKey` (22 December 2026): who ran, what they took, how the same office went
 * here before, and what else this place voted on that day. A county's contest also shows who came first in each
 * locality. The record's keys and codes close the page.
 */

const DEFAULT_CONTEST = 'ro:local:2024:2024-06-09:mayor:uat:54975'

const CASES: readonly (readonly [string, string])[] = [
  [DEFAULT_CONTEST, 'Primar, Cluj-Napoca 2024'],
  ['ro:parliamentary:2024:2024-12-01:chamber:county:CJ', 'Camera, Cluj 2024'],
  ['ro:local:2024:2024-06-09:county_council:county:CJ', 'Consiliul județean Cluj 2024'],
  ['ro:local:2004:2004-06-20:mayor:uat:54975', 'Primar, Cluj-Napoca 2004 (turul 2)'],
  ['ro:local:2024:2024-06-09:general_council:uat:179132', 'Consiliul General 2024'],
  ['ro:referendum:2019:2019-05-26:referendum:q1:national', 'Referendum 2019, întrebarea 1'],
]

export function ContestPage() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const contestKey = typeof search.cursa === 'string' && search.cursa !== '' ? search.cursa : DEFAULT_CONTEST
  const contest = useElectionContest(contestKey)
  const event = useElectionEvent(contest.data?.eventKey ?? null)
  const result = useElectionResult(contest.data)
  return (
    <div className={PAGE} data-dev-marker={PROTOTYPE_MARKER}>
      <nav aria-label="Cazuri de probă" className="border-b bg-muted/40 text-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2 sm:px-8">
          <span className="text-muted-foreground">Prototip, date reale. Cazuri:</span>
          {CASES.map(([key, name]) => (
            <ContestLink key={key} contestKey={key} className={cn('py-1 underline-offset-4 hover:underline', key === contestKey ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
              {name}
            </ContestLink>
          ))}
        </div>
      </nav>
      {contest.isError || result.isError ? (
        <RuledFrame className="py-10">
          <Failed onRetry={() => void (contest.isError ? contest.refetch() : result.refetch())} />
        </RuledFrame>
      ) : contest.data && result.data !== undefined && event.data ? (
        <Contest key={contestKey} contest={contest.data} event={event.data} result={result.data} />
      ) : contest.data === null ? (
        <RuledFrame className="py-10 text-sm text-muted-foreground">{t`Scrutinul nu a fost găsit.`}</RuledFrame>
      ) : (
        <RuledFrame className="py-10">
          <Pending />
        </RuledFrame>
      )}
    </div>
  )
}

const measure = (result: ElectionResult, name: string) => {
  const row = result.turnout.find((item) => item.measure === name)
  return row ? Number(row.value) : null
}

/** The place as a reader writes it: „Municipiul Cluj-Napoca", „Județul Cluj", „România". */
function usePlace(contest: ElectionContest): { readonly name: string; readonly county: string | null } {
  const place = contest.jurisdiction
  const county = place.countyName ? placeName(place.countyName) : null
  if (place.placeType === 'county') return { name: place.countyCode === 'B' ? t`Municipiul București` : t`Județul ${county ?? placeName(place.name ?? '')}`, county: null }
  if (place.placeType === 'uat') return { name: placeName(place.name ?? place.placeKey), county }
  return { name: place.placeType === 'diaspora' ? t`Străinătate` : t`România`, county: null }
}

function Contest({ contest, event, result }: { readonly contest: ElectionContest; readonly event: ElectionEvent; readonly result: ElectionResult | null }) {
  const { i18n } = useLingui()
  const format = useAnalyticsFormat()
  const date = useDate()
  const place = usePlace(contest)
  const notes = useContestNotes(i18n, contest, result)
  const day = event.occurrences.find((item) => item.occurrenceKey === contest.occurrenceKey)
  const rows = useMemo(() => (result ? contendersOf(result, contest.office) : []), [result, contest.office])
  const [first, second] = rows
  const single = isSingleSeatOffice(contest.office)
  const seats = rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)
  const voted = result ? measure(result, 'voted') : null
  const gap = result?.race?.marginVotes ? Number(result.race.marginVotes) : null
  const points = result?.race?.marginPoints ? Number(result.race.marginPoints) / 100 : null
  const when = day ? `${date(day.ballotDate)} · ${ballotDayKindLabel(i18n, day.kind)}` : ''
  const figures: readonly Figure[] = [
    ...(voted !== null ? [{ key: 'voted', value: format.n(voted), label: t`au votat` }] : []),
    { key: 'n', value: String(rows.length), label: contest.ballotQuestion ? t`răspunsuri` : single ? t`candidați` : t`liste și candidați` },
    ...(seats > 0 && !single ? [{ key: 'seats', value: String(seats), label: t`mandate` }] : points !== null ? [{ key: 'gap', value: format.points(points).replace('+', '').replace(' pp', ''), label: t`puncte între primii doi` }] : []),
  ]
  const answer =
    first && first.share !== null && !contest.ballotQuestion
      ? gap !== null && second
        ? t`${first.name}${first.party ? ` (${first.party})` : ''} a primit cele mai multe voturi: ${format.pct(first.share, 2)}, cu ${format.n(gap)} peste ${second.name}.`
        : t`${first.name} a primit cele mai multe voturi: ${format.pct(first.share, 2)}.`
      : null
  return (
    <>
      <header className="border-b">
        <RuledFrame className="py-7 sm:py-10">
          <WayHome trail={[{ label: t`Alegeri`, href: '/alegeri' }, { label: eventName(i18n, event), href: `/development/elections/alegere?v=rezultat&alegere=${encodeURIComponent(event.eventKey)}` }, { label: officeLabel(i18n, contest.office) }]} />
          <div className="mt-5 grid grid-cols-1 items-start gap-x-12 gap-y-7 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted-foreground">{officeLabel(i18n, contest.office)}</p>
              <h1 className={cn('mt-1 text-balance font-extrabold leading-[1.04] tracking-[-0.035em] text-foreground', contest.ballotQuestion ? 'text-2xl sm:text-3xl' : 'text-[clamp(1.85rem,5.5vw+0.5rem,2.4rem)] sm:text-5xl')}>{contest.ballotQuestion ?? `${place.name}, ${event.year}`}</h1>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
                <span>{[place.county && place.county !== place.name ? t`județul ${place.county}` : null, when, contest.status === 'annulled' ? t`anulat` : null].filter(Boolean).join(' · ')}</span>
                <CaveatsMarker notes={notes} />
              </p>
              <OtherDays contest={contest} event={event} />
              {answer ? <p className="mt-5 max-w-[38ch] text-pretty text-lg leading-snug text-foreground sm:text-xl">{answer}</p> : null}
            </div>
            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {rows.length === 0 ? (
                <p className="border-y py-6 text-sm text-muted-foreground">{t`Voturile acestui scrutin nu sunt în date.`}</p>
              ) : (
                <div className="border bg-background p-5 shadow-sm sm:p-6">
                  <h2 className="mb-5 text-sm font-semibold tracking-tight">{rows.length === 2 ? t`Rezultatul` : t`Din 100 de voturi`}</h2>
                  {rows.length === 2 ? <Duel rows={rows} large /> : <HundredVotes rows={rows} named={6} />}
                  {seats > 0 && !single ? <Seats rows={rows} total={seats} /> : null}
                  {result && seatPhasesOf(result).length ? (
                    <div className="mt-6 space-y-5 border-t pt-5">
                      {seatPhasesOf(result).map((phase) => (
                        <SeatBar key={phase.key} title={phase.title} rows={phase.rows} />
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
            <Figures figures={figures} />
          </div>
        </RuledFrame>
      </header>
      {rows.length > 2 ? (
        <Band id="toti" title={single ? t`Toți candidații` : t`Toate listele`}>
          <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Ranking rows={rows} top={single ? 12 : 8} />
            </div>
            {result ? <Ballots result={result} className="lg:col-span-5" /> : null}
          </div>
        </Band>
      ) : null}
      {contest.jurisdiction.placeType === 'county' && contest.jurisdiction.countyCode && contest.jurisdiction.countyCode !== 'B' ? <Localities contest={contest} county={contest.jurisdiction.countyCode} name={place.name} /> : null}
      <Before contest={contest} />
      <SameDay contest={contest} event={event} />
      <section className="border-b">
        <RuledFrame className="flex flex-wrap items-center gap-x-8 gap-y-2 py-6 text-sm">
          {contest.jurisdiction.sirutaCode ? (
            <Link to="/alegeri/loc/$siruta" params={{ siruta: contest.jurisdiction.sirutaCode }} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
              {t`Toate alegerile din ${place.name}`}
            </Link>
          ) : null}
          <ElectionLink eventKey={event.eventKey} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
            {t`Rezultatul din toată țara`}
          </ElectionLink>
          <details className="basis-full">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline-offset-4 hover:underline">{t`Despre aceste date`}</summary>
            <dl className="mt-3 space-y-2 text-muted-foreground">
              <div>
                <dt className="inline">{t`Surse:`}</dt> <dd className="inline text-foreground">{t`Autoritatea Electorală Permanentă, Biroul Electoral Central`}</dd>
              </div>
              {contest.jurisdiction.sirutaCode ? (
                <div>
                  <dt className="inline">{t`Cod SIRUTA:`}</dt> <dd className="inline tabular-nums text-foreground">{contest.jurisdiction.sirutaCode}</dd>
                </div>
              ) : null}
              <div>
                <dt className="inline">{t`Cheia pentru API:`}</dt> <dd className="inline break-all font-mono text-xs text-foreground">{contest.contestKey}</dd>
              </div>
            </dl>
          </details>
        </RuledFrame>
      </section>
    </>
  )
}

/** The seats a county gives, one square each. */
function Seats({ rows, total }: { readonly rows: readonly Contender[]; readonly total: number }) {
  const seated = rows.filter((row) => (row.seats ?? 0) > 0).sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
  return (
    <div className="mt-6 border-t pt-5">
      <h3 className="mb-3 text-sm font-semibold">{t`Cele ${total} mandate`}</h3>
      <div className="flex flex-wrap gap-1.5" role="img" aria-label={seated.map((row) => `${row.name}: ${row.seats}`).join(', ')}>
        {seated.flatMap((row) => Array.from({ length: row.seats ?? 0 }, (_, at) => <span key={`${row.key}-${at}`} className={cn('size-5 rounded-full', row.paint.swatch)} />))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {seated.map((row) => (
          <li key={row.key} className="inline-flex items-center gap-1.5">
            <Swatch row={row} />
            <span>{row.name}</span>
            <span className="tabular-nums text-muted-foreground">{row.seats}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Ballots({ result, className }: { readonly result: ElectionResult; readonly className?: string }) {
  const format = useAnalyticsFormat()
  const rows = (
    [
      ['registered', t`Înscriși pe liste`],
      ['voted', t`Au votat`],
      ['valid', t`Voturi valabile`],
      ['invalid', t`Voturi nule`],
      ['blank', t`Voturi albe`],
    ] as const
  ).flatMap(([key, label]) => {
    const value = measure(result, key)
    return value === null ? [] : [{ key, label, value }]
  })
  const max = Math.max(...rows.map((row) => row.value), 1)
  return (
    <div className={className}>
      <h3 className="mb-4 text-sm font-semibold">{t`De la liste la voturi`}</h3>
      <ol className="space-y-4">
        {rows.map((row) => (
          <li key={row.key} className="text-sm">
            <div className="flex justify-between gap-4">
              <span>{row.label}</span>
              <span className="tabular-nums text-muted-foreground">{format.n(row.value)}</span>
            </div>
            <div className="mt-1.5 h-2 bg-muted/60" aria-hidden="true">
              <div className="h-full rounded-r-[3px] bg-primary/80" style={{ width: `${Math.max(0.4, (100 * row.value) / max)}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {result.participation ? <p className="mt-4 text-sm text-muted-foreground">{t`Prezența publicată: ${format.pct(Number(result.participation.percent) / 100, 2)}`}</p> : null}
    </div>
  )
}

/** Who came first in each locality of the county, from one read. */
function Localities({ contest, county, name }: { readonly contest: ElectionContest; readonly county: string; readonly name: string }) {
  const format = useAnalyticsFormat()
  const controls = useRef<UatMapControls>(null)
  const table = useLocalityTable({ occurrence: contest.occurrenceKey, office: contest.office, county, actorKeys: [] })
  const geometry = useMapGeometry()
  const data = table.data
  const { rows, legend } = useMemo(() => {
    const led = new Map<string, { paint: Paint; label: string; places: number }>()
    const rows = (data?.siruta ?? []).map((siruta, index): LocalityMapRow => {
      const at = data?.leader[index]
      const competitor = at == null || data?.tied[index] ? undefined : data?.competitors[at]
      const base = { siruta, name: placeName(data?.name[index] ?? siruta), county, mapped: true }
      if (!competitor) return { ...base, cells: ['—'] }
      const line = lineFor(competitor)
      const paint = paintOf(line)
      const label = line === 'other' || line === 'ind' ? placeName(competitor.label) : lineLabel(line)
      const votes = Number(data?.leaderVotes[index] ?? 0)
      const valid = Number(data?.valid[index] ?? 0)
      const text = valid > 0 ? `${label}, ${format.pct(votes / valid)}` : label
      const seen = led.get(label)
      led.set(label, { paint, label, places: (seen?.places ?? 0) + 1 })
      return { ...base, shade: paint.fill, valueText: text, cells: [text] }
    })
    return { rows, legend: [...led.values()].sort((a, b) => b.places - a.places) }
  }, [data, county, format])
  if (table.isError) return null
  return (
    <Band id="localitati" title={t`Pe localități`} lede={t`Culoarea arată cine a avut cele mai multe voturi în fiecare localitate.`}>
      {data && geometry.data ? (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <CountyPlacesShapes geometry={geometry.data} county={county} rows={rows} columns={[t`Localitate`, t`Cele mai multe voturi`]} label={t`Primul la voturi în localitățile din ${name}`} controls={controls} />
          </div>
          <ul className="space-y-2 text-sm lg:col-span-4">
            {legend.map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                <span className={cn('size-3 rounded-[2px]', item.paint.swatch)} aria-hidden="true" />
                <span>{item.label}</span>
                <span className="ml-auto tabular-nums text-muted-foreground">{t`${item.places} localități`}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Pending />
      )}
    </Band>
  )
}

/** The days each office was last on the ballot here; an edition the API does not hold is left out. */
const PAST_DAYS: Readonly<Record<string, readonly string[]>> = {
  county_council: ['ro:local:2024:2024-06-09', 'ro:local:2020:2020-09-27', 'ro:local:2016:2016-06-05', 'ro:local:2012:2012-06-10', 'ro:local:2004:2004-06-06'],
  local_council: ['ro:local:2024:2024-06-09', 'ro:local:2020:2020-09-27', 'ro:local:2016:2016-06-05', 'ro:local:2012:2012-06-10', 'ro:local:2004:2004-06-06'],
  county_council_president: ['ro:local:2024:2024-06-09', 'ro:local:2020:2020-09-27', 'ro:local:2012:2012-06-10'],
  chamber: ['ro:parliamentary:2024:2024-12-01', 'ro:parliamentary:2020:2020-12-06', 'ro:parliamentary:2012:2012-12-09'],
  senate: ['ro:parliamentary:2024:2024-12-01', 'ro:parliamentary:2020:2020-12-06', 'ro:parliamentary:2012:2012-12-09'],
}

/**
 * A mayor's race is shown on its deciding day: the runoff or the repeat where the place had one. The four days of 2004
 * are asked latest first, since 1,842 places went to a second round and no list of them exists here.
 */
const mayorDays = (siruta: string): readonly string[] => [
  ...(['2024', '2020', '2016', '2012'] as const).map((year) => mayorOccurrence(year, siruta)),
  ...['2004-06-27', '2004-06-20', '2004-06-13', '2004-06-06'].map((date) => `ro:local:2004:${date}`),
]

const yearOf = (occurrence: string) => occurrence.split(':')[2] ?? ''

/** The same race on another day of the same election: the first round, the runoff, the repeat. */
function OtherDays({ contest, event }: { readonly contest: ElectionContest; readonly event: ElectionEvent }) {
  const date = useDate()
  const { i18n } = useLingui()
  const days = contest.jurisdiction.placeType === 'national' ? [] : event.occurrences.filter((day) => day.occurrenceKey !== contest.occurrenceKey && day.offices.some((item) => item.office === contest.office && item.contests > 0))
  const targets = days.map((day) => ({ day, occurrenceKey: day.occurrenceKey, office: contest.office, contestKey: `${day.occurrenceKey}:${contest.office}:${contest.jurisdiction.placeKey}`, jurisdiction: { placeKey: contest.jurisdiction.placeKey } }))
  const reads = useQueries({ queries: targets.map(({ day: _day, ...target }) => ({ ...electionResultQueryOptions(target), retry: false })) })
  const found = targets.filter((_, index) => (reads[index]?.data?.tallies.length ?? 0) > 0)
  if (found.length === 0 && !contest.replacedBy) return null
  return (
    <p className="mt-2 flex flex-wrap gap-x-5 text-sm">
      {found.map((item) => (
        <ContestLink key={item.contestKey} contestKey={item.contestKey} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 sm:min-h-0">
          {t`Vezi și ${date(item.day.ballotDate)}, ${ballotDayKindLabel(i18n, item.day.kind)}`}
        </ContestLink>
      ))}
      {contest.replacedBy && !found.some((item) => item.contestKey === contest.replacedBy) ? (
        <ContestLink contestKey={contest.replacedBy} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 sm:min-h-0">
          {t`Scrutinul care l-a înlocuit`}
        </ContestLink>
      ) : null}
    </p>
  )
}

function Before({ contest }: { readonly contest: ElectionContest }) {
  const date = useDate()
  const place = contest.jurisdiction.placeKey
  const past = contest.office === 'mayor' && contest.jurisdiction.sirutaCode ? mayorDays(contest.jurisdiction.sirutaCode) : (PAST_DAYS[contest.office] ?? [])
  const days = contest.jurisdiction.placeType === 'national' ? [] : past.filter((day) => yearOf(day) !== yearOf(contest.occurrenceKey))
  const targets = days.map((occurrenceKey) => ({ occurrenceKey, office: contest.office, contestKey: `${occurrenceKey}:${contest.office}:${place}`, jurisdiction: { placeKey: place } }))
  const reads = useQueries({ queries: targets.map((target) => ({ ...electionResultQueryOptions(target), retry: false })) })
  const shown = targets.flatMap((target, index) => {
    const data = reads[index]?.data
    const rows = data ? contendersOf(data, contest.office) : []
    return rows.length ? [{ key: target.contestKey, year: yearOf(target.occurrenceKey), day: date(target.occurrenceKey.slice(-10)), rows }] : []
  }).filter((edition, index, all) => all.findIndex((other) => other.year === edition.year) === index)
  if (targets.length === 0) return null
  if (shown.length === 0) return reads.some((read) => read.isPending) ? <RuledFrame className="py-12"><Pending /></RuledFrame> : null
  return (
    <Band id="inainte" title={t`Aici, la alegerile trecute`}>
      <ol className={cn('grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2', shown.length > 3 ? 'lg:grid-cols-4' : shown.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2')}>
        {shown.map((edition) => (
          <li key={edition.key} className="border-t-2 border-foreground pt-3">
            <ContestLink contestKey={edition.key} className="mb-4 inline-flex items-baseline gap-2 text-lg font-semibold tabular-nums underline-offset-4 hover:underline">
              {edition.year}
              <span className="text-xs font-normal text-muted-foreground">{edition.day.replace(` ${edition.year}`, '')}</span>
            </ContestLink>
            <Ranking rows={edition.rows.slice(0, 4)} top={4} size="compact" />
          </li>
        ))}
      </ol>
    </Band>
  )
}

/** What else this place voted on the same day, each with its first two. */
function SameDay({ contest, event }: { readonly contest: ElectionContest; readonly event: ElectionEvent }) {
  const { i18n } = useLingui()
  const place = contest.jurisdiction
  const day = event.occurrences.find((item) => item.occurrenceKey === contest.occurrenceKey)
  const has = (office: string) => day?.offices.some((item) => item.office === office && item.contests > 0)
  const county = place.countyCode && place.countyCode !== 'B' ? `county:${place.countyCode}` : null
  const others = [
    ...(place.placeType === 'uat' ? ['mayor', 'local_council'].map((office) => ({ office, placeKey: place.placeKey })) : []),
    ...(county && event.family === 'local' ? ['county_council', 'county_council_president'].map((office) => ({ office, placeKey: county })) : []),
    ...(county && event.family === 'parliamentary' ? ['chamber', 'senate'].map((office) => ({ office, placeKey: county })) : []),
  ].filter((item) => item.office !== contest.office && has(item.office))
  const targets = others.map((item) => ({ occurrenceKey: contest.occurrenceKey, office: item.office, contestKey: `${contest.occurrenceKey}:${item.office}:${item.placeKey}`, jurisdiction: { placeKey: item.placeKey } }))
  const reads = useQueries({ queries: targets.map((target) => ({ ...electionResultQueryOptions(target), retry: false })) })
  const cards = targets.flatMap((target, index): { key: string; office: string; rows: readonly Contender[]; where: ReactNode }[] => {
    const data = reads[index]?.data
    const rows = data ? contendersOf(data, target.office) : []
    return rows.length ? [{ key: target.contestKey, office: target.office, rows, where: target.jurisdiction.placeKey.startsWith('county:') ? t`în tot județul` : t`în localitate` }] : []
  })
  if (cards.length === 0) return null
  return (
    <Band id="aceeasi-zi" title={t`În aceeași zi`}>
      <ul className={cn('grid grid-cols-1 gap-px border bg-border', cards.length > 1 && 'sm:grid-cols-2', cards.length > 2 && 'lg:grid-cols-3')}>
        {cards.map((card) => (
          <li key={card.key} className="bg-background p-5">
            <ContestLink contestKey={card.key} className="font-semibold text-foreground underline-offset-4 hover:underline">
              {officeLabel(i18n, card.office)}
            </ContestLink>
            <p className="mb-4 text-xs text-muted-foreground">{card.where}</p>
            <Ranking rows={card.rows.slice(0, 3)} top={3} size="compact" />
          </li>
        ))}
      </ul>
    </Band>
  )
}
