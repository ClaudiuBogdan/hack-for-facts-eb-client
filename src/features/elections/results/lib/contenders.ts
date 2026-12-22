import type { ElectionContest, ElectionResult, ElectionTally } from '@/schemas/elections-catalog'
import { ballotName } from '../../analytics/lib/display-name'
import { lineLabel, lineOfCompetitor, lineStyle, onSwatch, printedPartyLine, type Line } from '../../analytics/lib/lines'
import { isReferendumBallot } from '../../catalog/elections-catalog-text'
import { isSingleSeatOffice } from '../../lib/ballot-candidate'

/**
 * A result as the pages draw it (owner, 22 December 2026; `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md`):
 * who ran, in the order of the votes, each with a name, a colour and what the API serves for them. Nothing is computed
 * that the API leaves out: a missing share stays missing, a missing measure is never 0, allocations are never summed.
 */

export interface Paint {
  readonly fill: string
  readonly swatch: string
  /** A light colour: text on it is dark. */
  readonly light: boolean
}

export interface Contender {
  readonly key: string
  /** A party's short name, a candidate's ballot name, or an answer. */
  readonly name: string
  /** Who backs a candidate. An independent has none and says so where it is drawn (`line` is `ind`). */
  readonly party?: string
  /** The printed label, where the name shortens it. */
  readonly full?: string
  readonly line: Line
  readonly paint: Paint
  readonly votes: number | null
  /** Of the valid votes, as served (0–1). */
  readonly share: number | null
  /** A list's seats in the final allocation; `null` where none is served. */
  readonly seats: number | null
  /** The source names this candidate as the one who received the single seat. */
  readonly awarded: boolean
  readonly suspect: boolean
  /** A national minority's organisation. */
  readonly minority: boolean
}

const YES: Paint = { fill: 'fill-choropleth-5', swatch: 'bg-choropleth-5', light: false }
const NO: Paint = { fill: 'fill-amber-400', swatch: 'bg-amber-400', light: true }

export function paintOf(line: Line): Paint {
  const { fill, swatch } = lineStyle(line)
  return { fill, swatch, light: onSwatch(line) === 'text-foreground' }
}

type Competitor = ElectionTally['competitor']

/** The party line of a printed label: these reads carry no party key. */
export function lineFor(competitor: Competitor): Line {
  if (competitor.kind === 'independent' || competitor.kind === 'independents_bucket') return 'ind'
  const line = lineOfCompetitor({ kind: 'list', actorKey: null, label: competitor.label })
  return line !== 'other' ? line : printedPartyLine(competitor.label)
}

const isNamed = (line: Line) => line !== 'other' && line !== 'ind'
/** The same contender's rows, votes and seats, by what the ballot printed. */
const identityOf = ({ competitor, candidate }: ElectionTally) => JSON.stringify([competitor.kind, competitor.label, candidate?.label ?? null])

type Named = Pick<Contender, 'name' | 'party' | 'full' | 'line' | 'paint' | 'minority'>

function nameOf({ competitor, candidate }: ElectionTally, singleSeat: boolean): Named {
  const printed = ballotName(competitor.label)
  if (competitor.kind === 'ballot_option') return { name: printed, line: 'other', paint: competitor.label.trim().toUpperCase() === 'DA' ? YES : NO, minority: false }
  const line = lineFor(competitor)
  const base = { line, paint: paintOf(line), minority: competitor.kind === 'minority_org' }
  const person = singleSeat && candidate ? ballotName(candidate.label) : null
  if (line === 'ind') return { ...base, name: person ?? printed }
  const list = isNamed(line) ? lineLabel(line) : printed
  return person ? { ...base, name: person, party: list, full: printed } : { ...base, name: list, full: printed }
}

const countOf = (tally: ElectionTally) => Number(tally.value)

export function contendersOf(result: ElectionResult, office: string): readonly Contender[] {
  const singleSeat = isSingleSeatOffice(office)
  const awards = result.tallies.filter((row) => row.measure === 'mandates' && row.allocationPhase === 'final')
  const awardOf = new Map(awards.map((row) => [identityOf(row), row]))
  const votes = result.tallies.filter((row) => row.measure === 'votes')
  if (votes.length === 0) {
    return awards
      .map((row, index) => ({
        key: `seats-${index}`, ...nameOf(row, singleSeat), votes: null, share: null, seats: singleSeat ? null : countOf(row),
        awarded: singleSeat && countOf(row) > 0, suspect: row.status === 'SUSPECT',
      }))
      .sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
  }
  return votes
    .map((row, index) => {
      const award = awardOf.get(identityOf(row))
      return {
        key: `votes-${index}`,
        ...nameOf(row, singleSeat),
        votes: countOf(row),
        share: row.share ? Number(row.share.percent) / 100 : null,
        seats: !singleSeat && award ? countOf(award) : null,
        awarded: singleSeat && award !== undefined && countOf(award) > 0,
        suspect: row.status === 'SUSPECT' || award?.status === 'SUSPECT',
      }
    })
    .sort((a, b) => b.votes - a.votes)
}

export interface SeatPhase {
  readonly key: 'final' | 'man_1' | 'man_2'
  readonly rows: readonly Contender[]
}

/** The final allocation where one is served, else a county council's two, each on its own. */
export function seatPhasesOf(result: ElectionResult): readonly SeatPhase[] {
  const phase = (key: SeatPhase['key']): readonly SeatPhase[] => {
    const rows = result.tallies
      .filter((row) => row.measure === 'mandates' && row.allocationPhase === key && countOf(row) > 0)
      .map((row, index): Contender => ({ key: `${key}-${index}`, ...nameOf(row, false), votes: null, share: null, seats: countOf(row), awarded: false, suspect: row.status === 'SUSPECT' }))
      .sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
    return rows.length > 0 ? [{ key, rows }] : []
  }
  const final = phase('final')
  return final.length > 0 ? final : [...phase('man_1'), ...phase('man_2')]
}

const STRENGTHS = ['', 'opacity-60', 'opacity-35', 'opacity-80', 'opacity-50'] as const

/** Contenders of one colour (two independents, two lists without one) differ in strength, in the order of the votes. */
export function strengths(rows: readonly Contender[]): ReadonlyMap<string, string> {
  const seen = new Map<string, number>()
  return new Map(
    rows.map((row) => {
      const times = seen.get(row.paint.swatch) ?? 0
      seen.set(row.paint.swatch, times + 1)
      return [row.key, STRENGTHS[times % STRENGTHS.length] ?? ''] as const
    }),
  )
}

export interface HundredPart {
  /** `null`: everyone after the ones named. */
  readonly row: Contender | null
  readonly squares: number
}

/** The shares as a hundred squares, by largest remainder; empty where a share is missing. */
export function hundredOf(rows: readonly Contender[], named: number): readonly HundredPart[] {
  if (rows.length === 0 || rows.some((row) => row.share === null)) return []
  const parts: { row: Contender | null; exact: number }[] = rows.slice(0, named).map((row) => ({ row, exact: 100 * (row.share ?? 0) }))
  const rest = 100 - parts.reduce((sum, part) => sum + part.exact, 0)
  // Rounded shares can leave a sliver nobody holds: it goes to the ones named, not to „others".
  if (rows.length > named && rest > 0) parts.push({ row: null, exact: rest })
  const whole = parts.reduce((sum, part) => sum + part.exact, 0)
  const exact = parts.map((part) => (100 * part.exact) / whole)
  const squares = exact.map(Math.floor)
  let left = 100 - squares.reduce((sum, value) => sum + value, 0)
  const byRemainder = exact.map((value, index) => [value - Math.floor(value), index] as const).sort((a, b) => b[0] - a[0])
  for (const [, index] of byRemainder) {
    if (left <= 0) break
    squares[index] = (squares[index] ?? 0) + 1
    left -= 1
  }
  return parts.map((part, index) => ({ row: part.row, squares: squares[index] ?? 0 }))
}

export type First =
  | { readonly kind: 'tie' }
  | { readonly kind: 'first'; readonly first: Contender; readonly second: Contender | null; readonly gapVotes: number | null; readonly gapPoints: number | null }

/**
 * Who had the most votes, only where that is established: the server computed the race over comparable votes, the
 * list of candidates is complete and the contest stands. Never a winner: the votes say no more than their order.
 */
export function firstOf(contest: Pick<ElectionContest, 'status' | 'office'>, result: ElectionResult | null): First | null {
  if (!result?.race || contest.status === 'annulled' || isReferendumBallot(contest.office)) return null
  if ([...result.tallies, ...result.turnout].some((row) => row.issues.includes('INCOMPLETE_BALLOT_ROSTER'))) return null
  if (result.race.tied) return { kind: 'tie' }
  const [first, second] = contendersOf(result, contest.office)
  if (!first?.votes) return null
  const { marginVotes, marginPoints } = result.race
  return { kind: 'first', first, second: second ?? null, gapVotes: marginVotes === null ? null : Number(marginVotes), gapPoints: marginPoints === null ? null : Number(marginPoints) / 100 }
}
