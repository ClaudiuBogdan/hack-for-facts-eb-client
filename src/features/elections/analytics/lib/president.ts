import type { ElectionResultTally, PresidentResponse } from '@/schemas/elections-results'
import { ballotName } from './display-name'
import { lineLabel, lineOfCompetitor, type Line } from './lines'

/**
 * The president's 2025 election for the front-door band and map. Each round's candidates by votes, their qualified shares (or their shares of the
 * reported vote rows), and the second round's leader in each county. Read in the browser only: the names never reach a
 * server seed or the page's HTML.
 */

export const PRESIDENT_2025 = 'ro:presidential:2025'
export const PRESIDENT_2025_ROUNDS = [`${PRESIDENT_2025}:2025-05-04`, `${PRESIDENT_2025}:2025-05-18`] as const

export type Candidate = {
  /** An independent's name as on the ballot; a party's candidate by the party's short name (the API serves the party). */
  readonly label: string
  /** The colour's line: the backing party, or the independents'. */
  readonly line: Line
  readonly votes: number
  /** Qualified share or share of reported votes (0–1), absent without a positive denominator. */
  readonly share: number | null
  readonly reportedBasis?: boolean
  /** One-based position in Hartă’s presidential roster for a county reading. */
  readonly mapPosition?: number
}

export type PresidentRound = {
  readonly candidates: readonly Candidate[]
  readonly whole: number
  /** Whether the platform has verified every vote row. */
  readonly verified: boolean
}

export type PresidentCounty = {
  readonly code: string
  readonly first: Candidate
  readonly second: Candidate | null
  /** The two first candidates have the same count: no leader. */
  readonly tied: boolean
}

export type President2025 = {
  /** The first and the second round; `null` where the API serves no figures, never read as zero. */
  readonly rounds: readonly [PresidentRound | null, PresidentRound | null]
  /** The second round's counties with a vote row; a county the API leaves out is absent. */
  readonly counties: readonly PresidentCounty[]
}

type Tally = Pick<ElectionResultTally, 'measure' | 'value' | 'status' | 'competitor' | 'share'>

/** A candidate's name on the page: an independent as on the ballot; a party's candidate (served as the party) by its short name, or the list's ballot name where it has no line. */
export function candidateLabel(competitor: ElectionResultTally['competitor']): string {
  const line = lineOfCompetitor(competitor)
  return competitor.kind === 'independent' || line === 'other' || line === 'ind' ? ballotName(competitor.label) : lineLabel(line)
}

/** A candidate's identity inside one round's read: never shown, never sent anywhere. */
export const presidentIdentity = (tally: Tally) => `${tally.competitor.kind}|${tally.competitor.actorKey ?? ''}|${tally.competitor.label}`
const voteRows = (tallies: readonly Tally[]) => tallies.filter((tally) => tally.measure === 'votes')

/**
 * A round's counties and national result, folded by candidate. The order is the national one (owner: the candidate's
 * national place; in 2025's first round the counties alone would swap the second and the third, decided abroad); a
 * candidate the national result leaves out, or a round without one, follows by the counties' sum.
 */
export function presidentRoster(nationalTallies: readonly Tally[], counties: PresidentResponse['counties']) {
  const national = new Map<string, number>()
  const counted = new Map<string, { readonly competitor: Tally['competitor']; sum: number }>()
  for (const tally of voteRows(nationalTallies)) {
    const key = presidentIdentity(tally)
    national.set(key, (national.get(key) ?? 0) + Number(tally.value))
    // A candidate the national result names stays on the roster although no county row names them: a shared place
    // (`candidat`) then still points at the same person.
    if (!counted.has(key)) counted.set(key, { competitor: tally.competitor, sum: 0 })
  }
  for (const item of counties.items) {
    for (const tally of voteRows(item.tallies)) {
      const key = presidentIdentity(tally)
      const seen = counted.get(key) ?? { competitor: tally.competitor, sum: 0 }
      seen.sum += Number(tally.value)
      counted.set(key, seen)
    }
  }
  const keys = [...counted.keys()].sort((a, b) => {
    const na = national.get(a)
    const nb = national.get(b)
    if (na !== undefined && nb !== undefined) return nb - na || a.localeCompare(b, 'ro')
    if ((na === undefined) !== (nb === undefined)) return na === undefined ? 1 : -1
    return (counted.get(b)?.sum ?? 0) - (counted.get(a)?.sum ?? 0) || a.localeCompare(b, 'ro')
  })
  const candidates = keys.map((key) => {
    const seen = counted.get(key)!
    return { competitor: seen.competitor, label: candidateLabel(seen.competitor), line: lineOfCompetitor(seen.competitor), votes: national.get(key) ?? seen.sum }
  })
  return { keys, candidates, countyOrderFallback: keys.some((key) => !national.has(key)) }
}

function candidatesOf(tallies: readonly Tally[], mapPositions?: ReadonlyMap<string, number>): { readonly candidates: readonly Candidate[]; readonly whole: number } | null {
  const rows = voteRows(tallies)
  if (rows.length === 0) return null
  const whole = rows.reduce((sum, tally) => sum + Number(tally.value), 0)
  const candidates = rows
    .map((tally) => {
      const line = lineOfCompetitor(tally.competitor)
      const votes = Number(tally.value)
      const share = tally.share ? Number(tally.share.percent) / 100 : whole > 0 ? votes / whole : null
      return { label: candidateLabel(tally.competitor), line, votes, share, reportedBasis: !tally.share, mapPosition: mapPositions?.get(presidentIdentity(tally)) }
    })
    .sort((a, b) => b.votes - a.votes || a.label.localeCompare(b.label, 'ro'))
  return { candidates, whole }
}

function roundOf(result: { readonly tallies: readonly Tally[] } | null): PresidentRound | null {
  if (!result) return null
  const read = candidatesOf(result.tallies)
  if (!read) return null
  return { ...read, verified: result.tallies.filter((tally) => tally.measure === 'votes').every((tally) => tally.status === 'VERIFIED') }
}

export function president2025Of(raw: PresidentResponse): President2025 {
  const { keys } = presidentRoster(raw.r2?.tallies ?? [], raw.counties)
  const positions = new Map(keys.map((key, index) => [key, index + 1]))
  const counties = raw.counties.items.flatMap((item): PresidentCounty[] => {
    const read = candidatesOf(item.tallies, positions)
    const [first, second] = read?.candidates ?? []
    if (!item.place.countyCode || !first) return []
    return [{ code: item.place.countyCode, first, second: second ?? null, tied: second !== undefined && second.votes === first.votes }]
  })
  return { rounds: [roundOf(raw.r1), roundOf(raw.r2)], counties }
}
