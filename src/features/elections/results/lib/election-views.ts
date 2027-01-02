import { t } from '@lingui/core/macro'
import { ELECTIONS_MAP_BALLOTS } from '@/schemas/elections-search'
import type { ElectionContest, ElectionContestsSearch, ElectionEvent, ElectionOccurrence, ElectionPlace, ElectionResult, ElectionTally } from '@/schemas/elections-catalog'
import type { ElectionResultTarget } from '../../api/elections-catalog-api'
import { lineLabel, type Line } from '../../analytics/lib/lines'
import { ballotOccurrence, ballotOffice, type MapBallot } from '../../analytics/lib/map-ballots'
import { MAYORALTY_YEARS, type MayoraltyEdition, type MayoraltyYear } from '../../analytics/lib/mayoralties'
import { mayoraltyCounts } from '../../analytics/lib/mayoralty-ranking'
import { ballotDaysOf, nationalOffices } from '../../lib/election-days'
import { contendersOf, firstOf, isIncompleteRoster, listsEveryVote, paintOf, seatPhasesOf, type Contender, type First } from './contenders'

/**
 * Which results an election has for the whole country, and which one its page opens on (owner, 22 December 2026;
 * `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md`). Read from the election's own record: a day is
 * asked only for what it says it serves.
 */

interface Source {
  readonly key: string
  readonly office: string
  readonly day: ElectionOccurrence
}

/** One read of the API: a contest of the whole country (a presidential round, a question) or an office's total. */
export interface ResultSource extends Source {
  readonly kind: 'result'
  /** A presidential round, by the order it was held in. */
  readonly round: number | null
  readonly target: ElectionResultTarget
  readonly question: string | null
  /** The place that voted, where it is not the whole country. */
  readonly place: ElectionPlace | null
}

/** The mayoralties of an edition the site counts from the locality tables. */
export interface MayoraltySource extends Source {
  readonly kind: 'mayoralties'
  readonly year: MayoraltyYear
}

export type ViewSource = ResultSource | MayoraltySource

const NATIONAL = 'national'
/** The offices in the page's order: the mayors first, then who sits in the councils. */
const LOCAL_OFFICES = ['mayor', 'county_council', 'local_council', 'county_council_president']
/** Days whose „total" counts a few places only. */
const PARTIAL_KINDS: readonly ElectionOccurrence['kind'][] = ['partial', 'repeat']

const orderOf = (office: string) => {
  const index = LOCAL_OFFICES.indexOf(office)
  return index === -1 ? 0 : index
}

function resultSource(event: ElectionEvent, day: ElectionOccurrence, office: string, options: { readonly key: string; readonly isContest: boolean; readonly round?: number }): ResultSource {
  return {
    kind: 'result',
    key: options.key,
    office,
    day,
    round: options.round ?? null,
    question: null,
    place: null,
    target: {
      occurrenceKey: day.occurrenceKey,
      office,
      contestKey: options.isContest ? `${day.occurrenceKey}:${office}:${NATIONAL}` : null,
      jurisdiction: { placeKey: NATIONAL },
      activatedAt: event.publication.activatedAt,
    },
  }
}

/** The offices a day serves for the whole country; „first county" alone is not a country. */
const servesCountry = (day: ElectionOccurrence, office: string) => {
  const entry = day.offices.find((item) => item.office === office)
  return entry !== undefined && (entry.hasNationalTotals ?? day.kind === 'general')
}

/** By-elections: a vote in a few places. Their page says so, and no figure of theirs is the country's. */
export const isPartialElection = (event: Pick<ElectionEvent, 'occurrences'>): boolean =>
  [...event.occurrences].sort((a, b) => a.ballotDate.localeCompare(b.ballotDate))[0]?.kind === 'partial'

/** The days whose totals are the country's. By-elections alone (Parliament, 2014) keep what the API gives them; beside a general vote they say nothing. */
function countryDays(event: ElectionEvent): readonly ElectionOccurrence[] {
  const days = ballotDaysOf(event)
  const whole = days.filter((day) => !PARTIAL_KINDS.includes(day.kind))
  return whole.length > 0 ? whole : days
}

function officeTotals(event: ElectionEvent): readonly ResultSource[] {
  const seen = new Set<string>()
  return countryDays(event)
    .flatMap((day) => nationalOffices(event, day).filter((office) => servesCountry(day, office)).map((office) => ({ day, office })))
    .filter(({ office }) => !seen.has(office) && seen.add(office))
    .sort((a, b) => orderOf(a.office) - orderOf(b.office))
    .map(({ day, office }) => resultSource(event, day, office, { key: office, isContest: false }))
}

/** The edition whose mayoralties the site counts, as in Partide, „Clasament". */
export const mayorYearOf = (event: Pick<ElectionEvent, 'eventKey'>): MayoraltyYear | null => MAYORALTY_YEARS.find((year) => event.eventKey === `ro:local:${year}`) ?? null

const MAYORS_SEATS = 'mayors-seats'

/**
 * The mayoralties of an older edition, from the last day that has them: that day carries the whole edition's allocation
 * (`EDITION_FINAL_ALLOCATION`), while a first round's „final" stops at the places it settled (2000: 706 of 2,954).
 */
function mayorSeats(event: ElectionEvent): readonly ResultSource[] {
  const days = countryDays(event).filter((day) => servesCountry(day, 'mayor'))
  const last = days[days.length - 1]
  return last ? [resultSource(event, last, 'mayor', { key: MAYORS_SEATS, isContest: false })] : []
}

/** Every result for the whole country the election's record promises. A referendum's come from its contests (`questionSource`). */
export function sourcesOf(event: ElectionEvent): readonly ViewSource[] {
  const days = ballotDaysOf(event)
  const first = days[0]
  if (!first || event.family === 'referendum') return []
  if (event.family === 'presidential') {
    return days
      .filter((day) => day.offices.some((entry) => entry.office === 'president'))
      .map((day, index) => resultSource(event, day, 'president', { key: `round-${index + 1}`, isContest: true, round: index + 1 }))
  }
  if (event.family === 'european') return [resultSource(event, first, 'european_parliament', { key: 'european_parliament', isContest: true })]
  const totals = officeTotals(event)
  const year = mayorYearOf(event)
  if (event.family === 'local' && year === null) {
    const [seats] = mayorSeats(event)
    // One day alone has the mayors once; an earlier day keeps its votes.
    return seats ? [seats, ...totals.filter((source) => source.office !== 'mayor' || source.day !== seats.day)] : totals
  }
  if (year === null) return totals
  // The mayoralties lead; the votes for the mayors, by list, stand with the councils' votes.
  const mayors = totals.filter((source) => source.office === 'mayor')
  const councils = totals.filter((source) => source.office === 'county_council' || source.office === 'local_council')
  const others = totals.filter((source) => !mayors.includes(source) && !councils.includes(source))
  return [{ kind: 'mayoralties', key: 'mayoralties', office: 'mayor', day: first, year }, ...councils, ...mayors, ...others]
}

export function questionSource(day: ElectionOccurrence, contest: ElectionContest): ResultSource {
  return {
    kind: 'result',
    key: contest.office.split(':')[1] ?? contest.office,
    office: contest.office,
    day,
    round: null,
    question: contest.ballotQuestion ?? null,
    place: contest.jurisdiction.placeType === NATIONAL ? null : contest.jurisdiction,
    target: contest,
  }
}

/** The result a page opens on: the office the address names, a president's last round, else the election's first. */
export function leadingSource(event: Pick<ElectionEvent, 'family'>, sources: readonly ViewSource[], search: Pick<ElectionContestsSearch, 'total'>): ViewSource | null {
  if (event.family === 'presidential') return sources[sources.length - 1] ?? null
  const named = search.total ? sources.find((source) => source.office === search.total) : undefined
  return named ?? sources[0] ?? null
}

/** A result as the page draws it. */
export interface View {
  readonly source: ViewSource
  readonly rows: readonly Contender[]
  /** What the rows are ordered by: votes, or seats where no votes are served. */
  readonly measure: 'votes' | 'seats'
  /** The read behind it; `null` for the counted mayoralties. */
  readonly result: ElectionResult | null
  /** The same result by county, where the API serves one. */
  readonly ballot: MapBallot | null
  /** Places without a winner in the data, where the mayoralties are counted. */
  readonly missing: number
}

/** The same result by county, as the map knows it. */
export const ballotOf = ({ day, office }: ViewSource): MapBallot | null => ELECTIONS_MAP_BALLOTS.find((ballot) => ballotOccurrence(ballot) === day.occurrenceKey && ballotOffice(ballot) === office) ?? null

/**
 * The figures an office's total is shown with, for the country or a county. The page counts the mayoralties once, in its head: beside the votes for the mayors
 * a round's own count would contradict it, and what qualifies that count says nothing of the votes.
 */
export function officeFigures(office: string, result: ElectionResult): ElectionResult {
  const isVotesOnly = office === 'mayor' && result.tallies.some((row) => row.measure === 'votes')
  return isVotesOnly ? { ...result, tallies: result.tallies.filter((row) => row.measure === 'votes') } : result
}

function rowsOf(source: ResultSource, result: ElectionResult): readonly Contender[] {
  if (source.key === MAYORS_SEATS) return seatPhasesOf(result).find((phase) => phase.key === 'final')?.rows ?? []
  return contendersOf(result, source.office, source.target.contestKey === null)
}

/** The mayoralties, however they were counted: a list's seats there are town halls. */
export const isMayoralties = (source: ViewSource): boolean => source.kind === 'mayoralties' || source.key === MAYORS_SEATS

export function viewOf(source: ResultSource, served: ElectionResult): View {
  const result = source.key === MAYORS_SEATS || source.target.contestKey !== null ? served : officeFigures(source.office, served)
  const rows = rowsOf(source, result)
  return { source, rows, measure: rows.some((row) => row.votes !== null) ? 'votes' : 'seats', result, ballot: ballotOf(source), missing: 0 }
}

/** Counts that can be put in one order: whole, of the same voters, none a known defect. The server asks the same of a contest's race. */
function isComparable(tallies: readonly ElectionTally[]): boolean {
  const [first] = tallies
  return first !== undefined && tallies.every((row) => row.status !== 'SUSPECT' && row.geographicCompleteness === 'complete' && row.countedPopulation === 'all' && row.includesDiaspora === first.includesDiaspora)
}

/** The order of an office's total, which the server gives no race for: every condition of a contest's race, on the rows. */
function firstOfTotal({ rows, measure, result }: View): First | null {
  const [first, second] = rows
  if (!result || !first || !second || first.bucket) return null
  if (isIncompleteRoster(result) && (measure === 'seats' || !listsEveryVote(result))) return null
  if (!isComparable(result.tallies.filter((row) => (measure === 'votes' ? row.measure === 'votes' : row.measure === 'mandates' && row.allocationPhase === 'final')))) return null
  const [most, next] = measure === 'votes' ? [first.votes, second.votes] : [first.seats, second.seats]
  if (!most || next === null) return null
  if (most === next) return { kind: 'tie' }
  const hasShares = measure === 'votes' && first.share !== null && second.share !== null
  return { kind: 'first', first, second, gapVotes: measure === 'votes' ? most - next : null, gapPoints: hasShares ? (first.share ?? 0) - (second.share ?? 0) : null }
}

/** Who came first in a view, only where that is established: never a winner, and nobody in an annulled round. */
export function leaderOf(view: View): First | null {
  const { source } = view
  if (source.kind === 'mayoralties') return mostMayoralties(view.rows)
  if (source.day.status === 'annulled') return null
  return source.target.contestKey === null ? firstOfTotal(view) : firstOf({ status: source.day.status, office: source.office }, view.result)
}

/** A list, not the independents or the small lists counted together. */
function mostMayoralties(rows: readonly Contender[]): First | null {
  const [first, second] = [...rows].sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
  if (!first?.seats || first.bucket) return null
  if (second?.seats === first.seats) return { kind: 'tie' }
  return { kind: 'first', first, second: second ?? null, gapVotes: null, gapPoints: null }
}

/** The mayoralties by list, as plain data: the server counts them and sends these few lines, never the locality tables. */
export interface MayorCounts {
  /** A list by its name; the independents have none, for the counts serve pages in both languages. */
  readonly lines: readonly { readonly key: string; readonly line: Line; readonly name?: string; readonly value: number }[]
  /** Everyone past the lines named, together. */
  readonly rest: number
  readonly counted: number
  readonly missing: number
}

const NAMED_LISTS = 9
/** The row of the lists past the ones named. */
export const REST_KEY = 'rest'

export function mayorCountsOf(edition: MayoraltyEdition): MayorCounts {
  const { wins, missing, resolved } = mayoraltyCounts({ edition })
  const lines = [...wins.values()]
    .filter((row) => row.line !== 'other')
    .sort((a, b) => b.value - a.value)
    .slice(0, NAMED_LISTS)
    .map(({ key, line, label, value }) => ({ key, line, ...(line === 'ind' ? {} : { name: label }), value }))
  return { lines, rest: resolved - lines.reduce((sum, row) => sum + row.value, 0), counted: resolved, missing }
}

export function mayorRowsOf({ lines, rest }: MayorCounts): readonly Contender[] {
  const row = (key: string, line: Line, name: string, seats: number, bucket: boolean): Contender => ({ key, name, line, paint: paintOf(line), votes: null, share: null, seats, awarded: false, suspect: false, bucket, minority: false })
  const named = lines.map(({ key, line, name, value }) => row(key, line, name ?? lineLabel(line), value, line === 'ind'))
  return rest > 0 ? [...named, row(REST_KEY, 'other', t`Alte liste`, rest, true)] : named
}

export const mayoraltyView = (source: MayoraltySource, counts: MayorCounts): View => ({ source, rows: mayorRowsOf(counts), measure: 'seats', result: null, ballot: null, missing: counts.missing })

/** What the server read for an address: the results of the first screen, and the mayoralties as their few counted lines. */
export interface ElectionSeed {
  readonly results: readonly { readonly key: string; readonly result: ElectionResult | null }[]
  readonly mayors?: MayorCounts
}

/** The seed of a result, under the publication it was read for. */
export const seedKeyOfSource = ({ target }: ResultSource): string => JSON.stringify([target.occurrenceKey, target.office, target.contestKey, target.jurisdiction.placeKey, target.activatedAt ?? null])
