import type { ElectionResultTally, PartyHistoryKey, PartyHistoryResponse, PartyResultsResponse } from '@/schemas/elections-results'
import { comparisonBasis, foldLines, lineOfCompetitor, rowShare, total, type Line, type LineCount, type ShareBasis } from './lines'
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
  readonly issues?: readonly string[]
  /** Ordered vote rows and their reported sum, the fallback when the read lacks a comparable valid-vote denominator. */
  readonly votes: readonly LineCount[]
  readonly whole: number
  /** Every positive-vote competitor has a final seat row in this scope. */
  readonly allocationComplete?: boolean
  readonly incompleteSeatLines?: readonly Line[]
  /** Final mandates by line; `null` when the election serves none. */
  readonly seats: readonly LineCount[] | null
  /** Counties the national figures leave out (`MISSING_SCOPE:county:XX`). */
  readonly missingVotes: readonly string[]
  readonly missingSeats: readonly string[]
  /** Whether the platform has verified every row. */
  readonly verified: boolean
  readonly nationalCouncilReportOmission?: boolean
  /** Whether the source cannot establish the full list of contestants (`INCOMPLETE_BALLOT_ROSTER`): the votes are as reported. */
  readonly incompleteRoster: boolean
  /** Lines with a vote row the source marks as differing from the official total. */
  readonly differs: readonly Line[]
}

export type PartyResults = Readonly<Record<PartyBallot, Ballot | null>>

function ballotOf(tallies: readonly ElectionResultTally[] | undefined): Ballot | null {
  if (!tallies) return null
  const votes = foldLines(tallies, 'votes', 'none')
  if (!votes) return null
  // Compare competitors before grouping, since several lists can be drawn on the same line.
  const keyOf = ({ kind, actorKey, label }: ElectionResultTally['competitor']) => JSON.stringify([kind, actorKey ?? label])
  const finalRows = tallies.filter((row) => row.measure === 'mandates' && row.allocationPhase === 'final')
  const allocated = new Set(finalRows.map((row) => keyOf(row.competitor)))
  const incompleteSeatLines = new Set<Line>()
  for (const row of tallies) {
    if (row.measure === 'votes' && row.allocationPhase === 'none' && Number(row.value) > 0 && !allocated.has(keyOf(row.competitor))) {
      incompleteSeatLines.add(lineOfCompetitor(row.competitor))
    }
  }
  const differs = new Set<Line>()
  for (const tally of tallies) if (tally.measure === 'votes' && tally.issues.includes('OFFICIAL_TOTAL_DIFFERS')) differs.add(lineOfCompetitor(tally.competitor))
  return {
    issues: [...new Set(tallies.flatMap(row => row.issues))],
    votes,
    whole: total(votes),
    allocationComplete: finalRows.length > 0 && incompleteSeatLines.size === 0,
    incompleteSeatLines: [...incompleteSeatLines],
    seats: foldLines(tallies, 'mandates', 'final'),
    missingVotes: missingCounties([tallies.filter((tally) => tally.measure === 'votes')]),
    missingSeats: missingCounties([tallies.filter((tally) => tally.measure === 'mandates' && tally.allocationPhase === 'final')]),
    verified: tallies.every((tally) => tally.status === 'VERIFIED'),
    differs: [...differs],
    incompleteRoster: tallies.some((tally) => tally.measure === 'votes' && tally.issues.includes('INCOMPLETE_BALLOT_ROSTER')),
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

export function partyComparisonBasis(ballots: readonly (Ballot | null)[], lines?: readonly Line[]): ShareBasis {
  return comparisonBasis(ballots.map((ballot) => {
    const rows = ballot?.votes ?? []
    return lines ? rows.filter((row) => lines.includes(row.line)) : rows
  }))
}

/** A line's share of the votes; `null` when the election has no row for it. */
export function shareOf(ballot: Ballot | null, line: Line, basis?: ShareBasis) {
  return ballot ? rowShare(rowOf(ballot, line), ballot.whole, basis) : null
}

/** A folded total is known only when every positive-vote member has a final row. */
export function seatsOf(ballot: Ballot | null, line: Line): number | null {
  if (!ballot?.seats || ballot.incompleteSeatLines?.includes(line)) return null
  return ballot.seats.find((row) => row.line === line)?.value ?? (ballot.allocationComplete && rowOf(ballot, line) ? 0 : null)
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
  const rank = (line: Line) => [rowOf(results.c2024, line)?.value ?? -1, rowOf(results.c2020, line)?.value ?? -1] as const
  return [...lines].sort((a, b) => {
    const [a24, a20] = rank(a)
    const [b24, b20] = rank(b)
    return b24 - a24 || b20 - a20
  })
}

/** The named lines at the floor or above: the ones the charts and cards draw. */
export function partyLinesOf(results: PartyResults): readonly Line[] {
  const lines = namedLinesOf(results)
  const basis = partyComparisonBasis([results.c2020, results.c2024], lines)
  return lines.filter((line) => Math.max(shareOf(results.c2020, line, basis)?.value ?? 0, shareOf(results.c2024, line, basis)?.value ?? 0) >= PARTY_FLOOR)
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
  const basis = measure === 'share' ? partyComparisonBasis([from, to], lines) : undefined
  const value = (ballot: Ballot, line: Line) => measure === 'share' ? (shareOf(ballot, line, basis)?.value ?? null) : seatsOf(ballot, line)
  const rows: { line: Line; delta: number; suspect: boolean }[] = []
  const before: Line[] = []
  const after: Line[] = []
  for (const line of lines) {
    const a = value(from, line)
    const b = value(to, line)
    if (a !== null && b !== null) rows.push({ line, delta: b - a, suspect: suspectOf(from, line) || suspectOf(to, line) })
    else if (a !== null && !rowOf(to, line)) before.push(line)
    else if (b !== null && !rowOf(from, line)) after.push(line)
  }
  return { rows: rows.sort((x, y) => y.delta - x.delta), before, after }
}

/** The older elections the history reads, by office, each with its ballot day (owner, 29 November 2026: history). */
export const HISTORY_DAYS: Readonly<Record<'chamber' | 'senate' | 'european', readonly (readonly [string, string])[]>> = {
  chamber: [['1992', '1992-09-27'], ['1996', '1996-11-03'], ['2000', '2000-11-26'], ['2004', '2004-11-28'], ['2008', '2008-11-30'], ['2012', '2012-12-09'], ['2016', '2016-12-11']],
  senate: [['1992', '1992-09-27'], ['1996', '1996-11-03'], ['2000', '2000-11-26'], ['2004', '2004-11-28'], ['2008', '2008-11-30'], ['2012', '2012-12-09'], ['2016', '2016-12-11']],
  european: [['2007', '2007-11-25'], ['2009', '2009-06-07'], ['2014', '2014-05-25'], ['2019', '2019-05-26']],
}

/** An office's elections in order, each with its year and its ballot (`null`: not served). */
export type Series = readonly { readonly year: string; readonly ballot: Ballot | null }[]

export type PartyHistory = Readonly<Record<PartyHistoryKey, Ballot | null>>

export const partyHistoryOf = (raw: PartyHistoryResponse): PartyHistory =>
  Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, ballotOf(value?.tallies)])) as PartyHistory

/** The Chamber, the Senate and the European Parliament from their first election in the data to 2024. */
export function seriesOf(history: PartyHistory, current: PartyResults): { readonly chamber: Series; readonly senate: Series; readonly european: Series } {
  const older = (prefix: 'c' | 's' | 'eu', office: keyof typeof HISTORY_DAYS) => HISTORY_DAYS[office].map(([year]) => ({ year, ballot: history[`${prefix}${year}` as PartyHistoryKey] }))
  return {
    chamber: [...older('c', 'chamber'), { year: '2020', ballot: current.c2020 }, { year: '2024', ballot: current.c2024 }],
    senate: [...older('s', 'senate'), { year: '2020', ballot: current.s2020 }, { year: '2024', ballot: current.s2024 }],
    european: [...older('eu', 'european'), { year: '2024', ballot: current.eu2024 }],
  }
}

/** The named lines a series draws: at the floor or above in at least one of its elections, the most voted first. */
export function seriesLinesOf(series: Series): readonly Line[] {
  const best = new Map<Line, number>()
  const basis = partyComparisonBasis(series.map(({ ballot }) => ballot))
  for (const { ballot } of series) {
    for (const row of ballot?.votes ?? []) {
      if (isNamed(row.line) && (shareOf(ballot, row.line, basis)?.value ?? 0) >= PARTY_FLOOR) best.set(row.line, Math.max(best.get(row.line) ?? 0, row.value))
    }
  }
  return [...best].sort((a, b) => b[1] - a[1]).map(([line]) => line)
}
