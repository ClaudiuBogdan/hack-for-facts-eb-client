import type { ElectionResultTally, PartyResultsResponse } from '@/schemas/elections-results'
import { foldLines, lineOfCompetitor, total, type Line, type LineCount } from './lines'
import { hasFinalMandateIssue, missingCounties } from './mandates'

/**
 * The Partide view's figures: six national results folded into party lines,
 * the only shape cached or sent to the page (the raw rows, an independent's
 * name among them, stay inside the read). A line with no row in an election
 * is missing there, never zero: it gets no share, no seats and no change.
 */

export const PARLIAMENT_2020 = 'ro:parliamentary:2020:2020-12-06'
export const PARLIAMENT_2024 = 'ro:parliamentary:2024:2024-12-01'
export const EUROPEAN_2024 = 'ro:european:2024:2024-06-09'

export const PARTY_BALLOTS = ['c2020', 's2020', 'c2024', 's2024', 'eu2024', 'lc2024'] as const
export type PartyBallot = (typeof PARTY_BALLOTS)[number]

export type Ballot = {
  /** Votes by line, ordered; their sum is the election's vote rows, which add up to its valid votes. */
  readonly votes: readonly LineCount[]
  readonly whole: number
  /** Final mandates by line; `null` when the election serves none: absent, never zero. */
  readonly seats: readonly LineCount[] | null
  /** Counties the national figures leave out (`MISSING_SCOPE:county:XX`). */
  readonly missingVotes: readonly string[]
  readonly missingSeats: readonly string[]
  /** Whether the platform has verified every row. */
  readonly verified: boolean
  readonly nationalCouncilReportOmission?: boolean
  /** Lines with a vote row the source marks as differing from the official total. */
  readonly differs: readonly Line[]
}

export type PartyResults = Readonly<Record<PartyBallot, Ballot | null>>

function ballotOf(tallies: readonly ElectionResultTally[] | undefined): Ballot | null {
  if (!tallies) return null
  const votes = foldLines(tallies, 'votes', 'none')
  if (!votes) return null
  const differs = new Set<Line>()
  for (const tally of tallies) if (tally.measure === 'votes' && tally.issues.includes('OFFICIAL_TOTAL_DIFFERS')) differs.add(lineOfCompetitor(tally.competitor))
  return {
    votes,
    whole: total(votes),
    seats: foldLines(tallies, 'mandates', 'final'),
    missingVotes: missingCounties([tallies.filter((tally) => tally.measure === 'votes')]),
    missingSeats: missingCounties([tallies.filter((tally) => tally.measure === 'mandates' && tally.allocationPhase === 'final')]),
    verified: tallies.every((tally) => tally.status === 'VERIFIED'),
    differs: [...differs],
    ...(hasFinalMandateIssue(tallies, 'NATIONAL_REPORT_OMITS_COMPETITOR') ? { nationalCouncilReportOmission: true } : {}),
  }
}

export function partyResultsOf(raw: PartyResultsResponse): PartyResults {
  return {
    c2020: ballotOf(raw.c2020?.tallies),
    s2020: ballotOf(raw.s2020?.tallies),
    c2024: ballotOf(raw.c2024?.tallies),
    s2024: ballotOf(raw.s2024?.tallies),
    eu2024: ballotOf(raw.eu2024?.tallies),
    lc2024: ballotOf(raw.lc2024?.tallies),
  }
}

const rowOf = (ballot: Ballot | null, line: Line) => ballot?.votes.find((row) => row.line === line)

/** A line's share of the votes; `null` when the election has no row for it. */
export function shareOf(ballot: Ballot | null, line: Line): number | null {
  const row = rowOf(ballot, line)
  return row && ballot && ballot.whole > 0 ? row.value / ballot.whole : null
}

/** A line's final mandates: 0 when it ran without winning one; `null` when it did not run or no seats are served. */
export function seatsOf(ballot: Ballot | null, line: Line): number | null {
  if (!ballot?.seats || !rowOf(ballot, line)) return null
  return ballot.seats.find((row) => row.line === line)?.value ?? 0
}

/** Whether a line has a SUSPECT member among an election's votes or seats. */
export const suspectOf = (ballot: Ballot | null, line: Line): boolean =>
  Boolean(rowOf(ballot, line)?.suspect || ballot?.seats?.find((row) => row.line === line)?.suspect)

/** The Partide view's floor: a line with this share at the Chamber in either year gets its own card and series. */
export const PARTY_FLOOR = 0.03

const isNamed = (line: Line) => line !== 'ind' && line !== 'other'

/** Every named line (not the independents, not „Alte partide") the Chamber names in 2020 or 2024, the largest in 2024 first. */
export function namedLinesOf(results: PartyResults): readonly Line[] {
  const lines = new Set<Line>()
  for (const ballot of [results.c2024, results.c2020]) for (const row of ballot?.votes ?? []) if (isNamed(row.line)) lines.add(row.line)
  const rank = (line: Line) => [shareOf(results.c2024, line) ?? -1, shareOf(results.c2020, line) ?? -1] as const
  return [...lines].sort((a, b) => {
    const [a24, a20] = rank(a)
    const [b24, b20] = rank(b)
    return b24 - a24 || b20 - a20
  })
}

/** The named lines at the floor or above: the ones the charts and cards draw. */
export function partyLinesOf(results: PartyResults): readonly Line[] {
  return namedLinesOf(results).filter((line) => Math.max(shareOf(results.c2020, line) ?? 0, shareOf(results.c2024, line) ?? 0) >= PARTY_FLOOR)
}

/** How many named lines won seats in an election; `null` when it serves no seats. The national minorities are not counted. */
export function seatedLinesOf(ballot: Ballot | null): number | null {
  return ballot?.seats ? ballot.seats.filter((row) => isNamed(row.line) && row.value > 0).length : null
}

export type Changes = {
  /** The lines both elections name, the largest gain first; `suspect` when a row behind either figure is SUSPECT. */
  readonly rows: readonly { readonly line: Line; readonly delta: number; readonly suspect: boolean }[]
  /** Lines only the earlier election names; and only the later one: no change to draw. */
  readonly before: readonly Line[]
  readonly after: readonly Line[]
}

/**
 * The change from one election to the next, in share or in seats, for the given lines. `null` when either
 * election lacks the measure (not served, or no seats): a missing year is not a change in who ran.
 */
export function changesOf(from: Ballot | null, to: Ballot | null, lines: readonly Line[], measure: 'share' | 'seats'): Changes | null {
  if (!from || !to || (measure === 'seats' && (!from.seats || !to.seats))) return null
  const value = measure === 'share' ? shareOf : seatsOf
  const rows: { line: Line; delta: number; suspect: boolean }[] = []
  const before: Line[] = []
  const after: Line[] = []
  for (const line of lines) {
    const a = value(from, line)
    const b = value(to, line)
    if (a !== null && b !== null) rows.push({ line, delta: b - a, suspect: suspectOf(from, line) || suspectOf(to, line) })
    else if (a !== null) before.push(line)
    else if (b !== null) after.push(line)
  }
  return { rows: rows.sort((x, y) => y.delta - x.delta), before, after }
}
