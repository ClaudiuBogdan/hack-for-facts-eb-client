import { useQueries, useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { z } from 'zod'
import { ballotName, placeName } from '@/features/elections/analytics/lib/display-name'
import {
  isKnownLeader,
  leaderOf,
  lineLabel,
  lineOfCompetitor,
  lineStyle,
  onSwatch,
  printedPartyLine,
  type Line,
  type LineCount,
} from '@/features/elections/analytics/lib/lines'
import { ballotOccurrence, ballotOffice, isPresidentBallot, isReferendumBallot, type MapBallot, type PartyBallot } from '@/features/elections/analytics/lib/map-ballots'
import { MAYORALTY_YEARS, type MayoraltyEdition, type MayoraltyYear } from '@/features/elections/analytics/lib/mayoralties'
import { mayoraltyCounts } from '@/features/elections/analytics/lib/mayoralty-ranking'
import { seriesOf, type Series } from '@/features/elections/analytics/lib/parties'
import { referendumDaysOf } from '@/features/elections/analytics/lib/referendums'
import { placeVoteShare, presidentShare } from '@/features/elections/analytics/lib/party-map'
import {
  useAllElectionEvents,
  useMapCounties,
  useMayoraltyEditions,
  usePartyHistory,
  usePartyResults,
  usePresidentMap,
  useReferendumCounties,
  useReferendums,
} from '@/features/elections/analytics/hooks/use-elections-analytics'
import { electionResultQueryOptions, useElectionContests } from '@/features/elections/hooks/use-elections-catalog'
import type { ElectionResultTarget } from '@/features/elections/api/elections-catalog-api'
import { isSingleSeatOffice } from '@/features/elections/lib/ballot-candidate'
import { ballotDaysOf } from '@/features/elections/lib/election-days'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { ELECTIONS_MAP_BALLOTS } from '@/schemas/elections-search'
import type { ElectionContest, ElectionEvent, ElectionOccurrence, ElectionResult, ElectionTally } from '@/schemas/elections-catalog'

/**
 * One shape for every kind of election (22 December 2026), read live. A `View` is one question the page can answer:
 * a presidential round, a chamber, the mayoralties, a referendum's question. Nothing is computed that the API does not
 * serve: no turnout rate, no winner, no zero for a missing figure.
 */

export type Paint = { readonly fill: string; readonly swatch: string; readonly light: boolean }

export type Contender = {
  readonly key: string
  readonly name: string
  /** The backing party of a candidate, or „independent". */
  readonly party?: string
  /** The label as printed, where the name shortens it. */
  readonly full?: string
  readonly line: Line
  readonly paint: Paint
  readonly votes: number | null
  /** Of the valid votes, as served (0–1). */
  readonly share: number | null
  readonly seats: number | null
  readonly minority?: boolean
}

export const lastOf = <T,>(list: readonly T[]): T | undefined => list[list.length - 1]

export const paintOf = (line: Line): Paint => {
  const style = lineStyle(line)
  return { fill: style.fill, swatch: style.swatch, light: onSwatch(line) === 'text-foreground' }
}
const YES: Paint = { fill: 'fill-choropleth-5', swatch: 'bg-choropleth-5', light: false }
const NO: Paint = { fill: 'fill-amber-400', swatch: 'bg-amber-400', light: true }

type Competitor = ElectionTally['competitor']

export function lineFor(competitor: Competitor): Line {
  const line = lineOfCompetitor({ kind: competitor.kind === 'independent' || competitor.kind === 'independents_bucket' ? competitor.kind : 'list', actorKey: null, label: competitor.label })
  return line !== 'other' ? line : printedPartyLine(competitor.label)
}

function named(tally: Pick<ElectionTally, 'candidate' | 'competitor'>, singleSeat: boolean): Pick<Contender, 'name' | 'party' | 'full' | 'line' | 'paint' | 'minority'> {
  const { competitor } = tally
  if (competitor.kind === 'ballot_option') {
    const yes = competitor.label.trim().toUpperCase() === 'DA'
    return { name: ballotName(competitor.label), line: 'other', paint: yes ? YES : NO }
  }
  const line = lineFor(competitor)
  const list = line !== 'other' && line !== 'ind' ? lineLabel(line) : ballotName(competitor.label)
  const candidate = singleSeat ? tally.candidate : null
  if (line === 'ind') return { name: ballotName(candidate?.label ?? competitor.label), party: t`independent`, line, paint: paintOf(line) }
  if (candidate) return { name: ballotName(candidate.label), party: list, full: ballotName(competitor.label), line, paint: paintOf(line) }
  return { name: list, full: ballotName(competitor.label), line, paint: paintOf(line), minority: competitor.kind === 'minority_org' }
}

/** The votes in order, each with its final mandates where served; a result with mandates alone is ordered by them. */
export function contendersOf(result: ElectionResult, office: string): readonly Contender[] {
  const single = isSingleSeatOffice(office)
  const seats = new Map(result.tallies.filter((row) => row.measure === 'mandates' && row.allocationPhase === 'final').map((row) => [`${row.competitor.kind}|${row.competitor.label}`, row] as const))
  const votes = result.tallies.filter((row) => row.measure === 'votes')
  if (votes.length === 0) {
    return [...seats.values()]
      .map((row, index) => ({ key: `s${index}`, ...named(row, single), votes: null, share: null, seats: Number(row.value) }))
      .sort((a, b) => b.seats - a.seats)
  }
  return votes
    .map((row, index) => {
      const mandate = single ? undefined : seats.get(`${row.competitor.kind}|${row.competitor.label}`)
      return { key: `v${index}`, ...named(row, single), votes: Number(row.value), share: row.share ? Number(row.share.percent) / 100 : null, seats: mandate ? Number(mandate.value) : null }
    })
    .sort((a, b) => b.votes - a.votes)
}

export type SeatPhase = { readonly key: string; readonly title: string; readonly rows: readonly Contender[] }

/** A county council's two allocations where no final one is served: side by side, never summed. */
export function seatPhasesOf(result: ElectionResult): readonly SeatPhase[] {
  const mandates = result.tallies.filter((row) => row.measure === 'mandates')
  if (mandates.some((row) => row.allocationPhase === 'final')) return []
  return (['man_1', 'man_2'] as const).flatMap((phase) => {
    const rows = mandates
      .filter((row) => row.allocationPhase === phase && Number(row.value) > 0)
      .map((row, index): Contender => ({ key: `${phase}${index}`, ...named(row, false), votes: null, share: null, seats: Number(row.value) }))
      .sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
    return rows.length ? [{ key: phase, title: phase === 'man_1' ? t`Mandate, prima repartizare` : t`Mandate, a doua repartizare`, rows }] : []
  })
}

const fromLine = (row: LineCount, measure: 'votes' | 'seats', share: number | null = null): Contender => ({
  key: row.line,
  name: lineLabel(row.line),
  line: row.line,
  paint: paintOf(row.line),
  votes: measure === 'votes' ? row.value : null,
  share,
  seats: measure === 'seats' ? row.value : null,
})

// ───────────────────────────────────────────────────────────── the views ──

export type View = {
  readonly key: string
  readonly label: string
  readonly day: ElectionOccurrence
  readonly office: string
  /** What the bars measure: votes, or offices won where no national vote is served. */
  readonly measure: 'votes' | 'seats'
  readonly rows: readonly Contender[]
  readonly voted: number | null
  readonly registered: number | null
  readonly valid: number | null
  readonly invalid: number | null
  readonly question?: string
  readonly contestKey?: string
  /** The place of a contest that is not national: a commune's or the Capital's own referendum. */
  readonly place?: string
  /** Its counties, where the API serves them. */
  readonly ballot?: MapBallot
  readonly edition?: MayoraltyEdition
  /** The read behind the figures, for the notes a reader needs before trusting them. */
  readonly result?: ElectionResult
}

export type Views = { readonly pending: boolean; readonly failed: boolean; readonly retry: () => void; readonly views: readonly View[] }

const mapBallotFor = (occurrence: string, office: string): MapBallot | undefined => ELECTIONS_MAP_BALLOTS.find((ballot) => ballotOccurrence(ballot) === occurrence && ballotOffice(ballot) === office)

type Target = { readonly key: string; readonly label: string; readonly day: ElectionOccurrence; readonly office: string; readonly target: ElectionResultTarget }

function targetsOf(event: ElectionEvent): readonly Target[] {
  const days = ballotDaysOf(event)
  const at = (day: ElectionOccurrence, office: string, contest: boolean, key: string, label: string): Target => ({
    key,
    label,
    day,
    office,
    target: { occurrenceKey: day.occurrenceKey, office, contestKey: contest ? `${day.occurrenceKey}:${office}:national` : null, jurisdiction: { placeKey: 'national' }, activatedAt: event.publication.activatedAt },
  })
  if (event.family === 'presidential') return days.map((day, index) => at(day, 'president', true, `tur${index + 1}`, days.length > 1 || day.round !== 'unknown' ? t`Turul ${index + 1}` : t`Rezultatul`))
  const first = days[0]
  if (!first) return []
  if (event.family === 'parliamentary') return first.kind === 'general' ? [at(first, 'chamber', false, 'camera', t`Camera Deputaților`), at(first, 'senate', false, 'senat', t`Senatul`)] : []
  if (event.family === 'european') return [at(first, 'european_parliament', true, 'europa', t`Parlamentul European`)]
  if (event.eventKey === 'ro:local:2024') return [at(first, 'county_council', false, 'judetene', t`Consiliile județene`), at(first, 'local_council', false, 'locale', t`Consiliile locale`)]
  return []
}

const count = (result: ElectionResult, measure: string) => {
  const row = result.turnout.find((item) => item.measure === measure)
  return row ? Number(row.value) : null
}

function viewOf(source: Omit<Target, 'target'> & { readonly question?: string; readonly contestKey?: string; readonly place?: string }, result: ElectionResult): View {
  const rows = contendersOf(result, source.office)
  const ballot = mapBallotFor(source.day.occurrenceKey, source.office)
  return {
    key: source.key,
    label: source.label,
    day: source.day,
    office: source.office,
    measure: rows.some((row) => row.votes !== null) ? 'votes' : 'seats',
    rows,
    voted: count(result, 'voted'),
    registered: count(result, 'registered'),
    valid: count(result, 'valid'),
    invalid: count(result, 'invalid'),
    result,
    ...(source.question ? { question: source.question } : {}),
    ...(source.contestKey ? { contestKey: source.contestKey } : {}),
    ...(source.place ? { place: source.place } : {}),
    ...(ballot ? { ballot } : {}),
  }
}

const editionYearOf = (event: ElectionEvent): MayoraltyYear | undefined =>
  event.family === 'local' && ballotDaysOf(event)[0]?.kind === 'general' ? MAYORALTY_YEARS.find((year) => year === String(event.year)) : undefined

/** Mayoralties by ballot line: the largest eight, then the rest together. */
function mayorRows(edition: MayoraltyEdition): readonly Contender[] {
  const wins = [...mayoraltyCounts({ edition }).wins.values()].sort((a, b) => b.value - a.value)
  const shown = wins.filter((row) => row.line !== 'other').slice(0, 9)
  const rest = wins.filter((row) => !shown.includes(row)).reduce((sum, row) => sum + row.value, 0)
  const rows = shown.map((row): Contender => ({ key: row.key, name: row.label, line: row.line, paint: paintOf(row.line), votes: null, share: null, seats: row.value }))
  return rest > 0 ? [...rows, { key: 'rest', name: t`Alte liste`, line: 'other', paint: paintOf('other'), votes: null, share: null, seats: rest }] : rows
}

const localPlace = (contest: ElectionContest) => {
  const name = placeName(contest.jurisdiction.name ?? contest.jurisdiction.placeKey)
  const county = contest.jurisdiction.countyName ? placeName(contest.jurisdiction.countyName) : null
  return county && county !== name ? t`${name}, județul ${county}` : name
}

/** Every answer one election's page can give, from the reads the site already makes. */
export function useViews(event: ElectionEvent): Views {
  const targets = targetsOf(event)
  const results = useQueries({ queries: targets.map((item) => electionResultQueryOptions(item.target)) })
  const day = ballotDaysOf(event)[0]
  const referendum = event.family === 'referendum'
  const contests = useElectionContests(referendum && day ? day.occurrenceKey : null, {})
  const questions = referendum ? (contests.data?.items ?? []) : []
  const answers = useQueries({ queries: questions.map((contest) => electionResultQueryOptions(contest)) })
  const year = editionYearOf(event)
  const editions = useMayoraltyEditions(year ? [year] : [])

  const views: View[] = []
  if (year && day && editions[0]?.data) {
    const edition = editions[0].data
    views.push({ key: 'primari', label: t`Primăriile`, day, office: 'mayor', measure: 'seats', rows: mayorRows(edition), voted: null, registered: null, valid: null, invalid: null, edition })
  }
  targets.forEach((item, index) => {
    const result = results[index]?.data
    if (result) views.push(viewOf(item, result))
  })
  questions.forEach((contest, index) => {
    const result = answers[index]?.data
    if (result && day) {
      const number = contest.office.replace(/\D/gu, '')
      views.push(viewOf({ key: `q${number}`, label: t`Întrebarea ${number}`, day, office: contest.office, contestKey: contest.contestKey, ...(contest.jurisdiction.placeType !== 'national' ? { place: localPlace(contest) } : {}), ...(contest.ballotQuestion ? { question: contest.ballotQuestion } : {}) }, result))
    }
  })
  const reads = [...results, ...answers, ...editions, ...(referendum ? [contests] : [])]
  return { views, pending: reads.some((read) => read.isPending), failed: reads.some((read) => read.isError), retry: () => reads.filter((read) => read.isError).forEach((read) => void read.refetch()) }
}

/** The view a page opens on: the last presidential round, else the first answer. */
export const decisiveView = (event: ElectionEvent, views: readonly View[]): View | undefined => (event.family === 'presidential' ? lastOf(views) : views[0])

// ───────────────────────────────────────────────────────────── the counties ──

export type CountyResult = { readonly rows: readonly Contender[]; readonly leader: Contender | 'tie' | null }
export type Counties = { readonly pending: boolean; readonly failed: boolean; readonly retry: () => void; readonly byCode: ReadonlyMap<string, CountyResult> }

/** A view's counties: who led each and the ranking inside it. Idle where the API serves none. */
export function useCounties(view: View | undefined): Counties {
  const ballot = view?.ballot
  const president = usePresidentMap(ballot && isPresidentBallot(ballot) ? ballot : undefined)
  const party = useMapCounties(ballot && !isPresidentBallot(ballot) && !isReferendumBallot(ballot) ? (ballot as PartyBallot) : undefined)
  const referendum = useReferendumCounties(ballot && isReferendumBallot(ballot) ? ballot : undefined)
  const byCode = new Map<string, CountyResult>()
  const settle = (code: string, rows: Contender[], value: (row: Contender) => number) => {
    rows.sort((a, b) => value(b) - value(a))
    const [first, second] = rows
    byCode.set(code, { rows, leader: !first ? null : second && value(second) === value(first) ? 'tie' : first })
  }
  if (view?.edition) {
    const counts = new Map<string, Map<Line, number>>()
    for (const place of view.edition.places.values()) {
      if (!place.county || !place.winner) continue
      const key = place.winner.key
      const line: Line = view.rows.find((row) => row.key === key)?.line ?? 'other'
      const county = counts.get(place.county) ?? new Map<Line, number>()
      county.set(line, (county.get(line) ?? 0) + 1)
      counts.set(place.county, county)
    }
    for (const [code, lines] of counts) {
      const all = [...lines].map(([line, value]): LineCount => ({ line, value, suspect: false }))
      const leader = leaderOf(all)
      const rows = all.map((row) => fromLine(row, 'seats')).sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
      byCode.set(code, { rows, leader: leader === 'tie' ? 'tie' : isKnownLeader(leader) ? fromLine(leader, 'seats') : null })
    }
  } else if (view && president.data) {
    // The map read names a party's candidate by the party; the national read has the person: matched by national votes.
    const people = president.data.candidates.map((candidate) => view.rows.find((row) => row.votes === candidate.votes))
    for (const county of president.data.counties) {
      const rows = president.data.candidates.flatMap((candidate, index): Contender[] => {
        const votes = county.votes[index]
        if (votes == null) return []
        const person = people[index]
        const own = { key: person?.key ?? String(index), name: person?.name ?? candidate.label, line: candidate.line, paint: person?.paint ?? paintOf(candidate.line), votes, share: presidentShare(county, index), seats: null }
        return [person?.party ? { ...own, party: person.party } : own]
      })
      settle(county.code, rows, (row) => row.votes ?? 0)
    }
  } else if (party.data) {
    for (const county of party.data.counties) {
      const leader = leaderOf(county.votes)
      const rows = county.votes.map((row) => fromLine(row, 'votes', placeVoteShare(county, row.line)?.value ?? null))
      const first = isKnownLeader(leader) ? (rows.find((row) => row.line === leader.line) ?? null) : null
      byCode.set(county.code, { rows, leader: leader === 'tie' ? 'tie' : first })
    }
  } else if (view && referendum.data) {
    for (const county of referendum.data.counties) {
      const rows = [
        { key: 'da', name: 'Da', line: 'other' as const, paint: YES, votes: null, share: county.yes, seats: null },
        { key: 'nu', name: 'Nu', line: 'other' as const, paint: NO, votes: null, share: county.no, seats: null },
      ].filter((row) => row.share !== null)
      settle(county.code, rows, (row) => row.share ?? 0)
    }
  }
  const read = ballot === undefined || view?.edition ? null : isPresidentBallot(ballot) ? president : isReferendumBallot(ballot) ? referendum : party
  return { byCode, pending: read?.isPending ?? false, failed: read?.isError ?? false, retry: () => void read?.refetch() }
}

/** A contender's best county among those served: the highest share, or the most offices. */
export function bestCounty(counties: Counties, row: Contender): { readonly code: string; readonly row: Contender } | null {
  const size = (item: Contender) => item.share ?? item.seats ?? 0
  let best: { code: string; row: Contender } | null = null
  for (const [code, county] of counties.byCode) {
    const own = county.rows.find((item) => item.name === row.name)
    if (own && size(own) > 0 && (!best || size(own) > size(best.row))) best = { code, row: own }
  }
  return best
}

/** A row's part of its election: its share of the votes, or of the offices counted. */
export function partOf(rows: readonly Contender[], row: Contender): number {
  if (row.share !== null) return row.share
  const whole = rows.reduce((sum, item) => sum + (item.seats ?? 0), 0)
  return row.seats !== null && whole > 0 ? row.seats / whole : 0
}

/** Whether a view has counties to draw at all: said once, never as an empty map. */
export const hasCounties = (view: View | undefined): boolean => Boolean(view?.ballot ?? view?.edition)

// ───────────────────────────────────────────────────────────── the editions ──

export type Edition = {
  readonly eventKey: string
  readonly year: string
  readonly annulled: boolean
  /** The decisive result's rows, the most voted first; empty where the row says only that the election was held. */
  readonly rows: readonly Contender[]
  /** The rows are still being read: not „no result". */
  readonly pending: boolean
}

const presidentsSchema = z.record(
  z.string(),
  z.object({ tallies: z.array(z.object({ candidate: z.object({ label: z.string() }).nullable(), value: z.string(), share: z.object({ percent: z.string() }).nullable(), competitor: z.object({ kind: z.string(), label: z.string() }) })) }).nullable(),
)

/** The presidents' decisive rounds in one request: one alias an election, at most eleven. */
function usePresidents(events: readonly ElectionEvent[], enabled: boolean) {
  const days = events.map((event) => ({ key: event.eventKey, occurrence: lastOf(ballotDaysOf(event))?.occurrenceKey ?? '' })).filter((day) => day.occurrence !== '')
  return useQuery({
    queryKey: ['elections-prototype', 'presidents', days.map((day) => day.occurrence)],
    queryFn: async ({ signal }) => {
      const query = `query ElectionsPrototypePresidents { ${days
        .map((day, index) => `e${index}: electionResult(occurrenceKey: "${day.occurrence}", office: "president", scopeKey: "national", contestKey: "${day.occurrence}:president:national") { tallies(measures: ["votes"]) { candidate { label } value share { percent } competitor { kind label } } }`)
        .join(' ')} }`
      const data = presidentsSchema.parse(await graphqlQuery<unknown>(query, {}, { operationName: 'ElectionsPrototypePresidents', signal, auth: 'none' }))
      return new Map(
        days.map((day, index) => [
          day.key,
          (data[`e${index}`]?.tallies ?? [])
            .map((row, place): Contender => ({ key: `${place}`, ...named(row as Pick<ElectionTally, 'candidate' | 'competitor'>, true), votes: Number(row.value), share: row.share ? Number(row.share.percent) / 100 : null, seats: null }))
            .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0)),
        ]),
      )
    },
    enabled: enabled && days.length > 0,
    staleTime: 10 * 60_000,
  })
}

/** Every edition of the same kind of election, oldest first, with its result where one read serves it. */
export function useEditions(event: ElectionEvent): readonly Edition[] {
  const events = useAllElectionEvents()
  const same = (events.data?.items ?? []).filter((item) => item.family === event.family).sort((a, b) => (a.occurrences[0]?.ballotDate ?? '').localeCompare(b.occurrences[0]?.ballotDate ?? ''))
  // By-elections are not editions of the general one.
  const general = same.filter((item) => item.eventKey === event.eventKey || event.family === 'referendum' || ballotDaysOf(item)[0]?.kind === 'general')
  const presidents = usePresidents(general, event.family === 'presidential')
  const parties = event.family === 'parliamentary' || event.family === 'european'
  const history = usePartyHistory(parties)
  const current = usePartyResults(parties)
  // The mayoralties of the five editions the site counts: the same reads as Partide, „Clasament".
  const mayors = useMayoraltyEditions(event.family === 'local' ? MAYORALTY_YEARS : [])
  const mayorsOf = (item: ElectionEvent) => {
    const year = editionYearOf(item)
    const edition = year ? mayors[MAYORALTY_YEARS.indexOf(year)] : undefined
    return { rows: edition?.data ? mayorRows(edition.data) : [], pending: edition?.isPending ?? false }
  }
  const referendums = useReferendums(event.family === 'referendum')
  const referendumDays = referendums.data ? referendumDaysOf(referendums.data, () => null) : []
  const answersOf = (item: ElectionEvent): readonly Contender[] => {
    const day = referendumDays.find((entry) => item.occurrences.some((occurrence) => occurrence.occurrenceKey === entry.occurrence))
    const first = day?.questions[0]
    if (!first || first.yes === null || first.no === null) return []
    const answer = (name: string, paint: Paint, share: number): Contender => ({ key: name, name, line: 'other', paint, votes: null, share, seats: null })
    return [answer('Da', YES, first.yes), answer('Nu', NO, first.no)].sort((a, b) => (b.share ?? 0) - (a.share ?? 0))
  }
  const series: Series = history.data && current.data ? seriesOf(history.data, current.data)[event.family === 'european' ? 'european' : 'chamber'] : []
  const reading = (event.family === 'presidential' && presidents.isPending) || (parties && (history.isPending || current.isPending)) || (event.family === 'referendum' && referendums.isPending)
  return general.map((item): Edition => {
    const ballot = series.find((entry) => entry.year === String(item.year))?.ballot
    const whole = ballot?.whole ?? 0
    const rows =
      presidents.data?.get(item.eventKey) ??
      (ballot ? ballot.votes.map((row) => fromLine(row, 'votes', row.share ?? (whole > 0 ? row.value / whole : null))) : event.family === 'referendum' ? answersOf(item) : mayorsOf(item).rows)
    const annulled = item.occurrences.every((day) => day.status === 'annulled')
    const last = lastOf(ballotDaysOf(item))?.ballotDate ?? ''
    // Two referendums of one year are told apart by their month.
    const twin = general.filter((other) => other.year === item.year).length > 1
    return { eventKey: item.eventKey, year: twin ? `${last.slice(5, 7)}.${item.year}` : String(item.year), annulled, rows, pending: (reading || mayorsOf(item).pending) && rows.length === 0 }
  })
}
