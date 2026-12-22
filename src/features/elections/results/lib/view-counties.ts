import { isKnownLeader, leaderOf, lineLabel, type Line, type LineCount } from '../../analytics/lib/lines'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import { placeVoteShare, presidentShare, type MapCounties, type PresidentMap } from '../../analytics/lib/party-map'
import type { ReferendumCounty } from '../../analytics/lib/referendums'
import { paintOf, type Contender } from './contenders'

/**
 * A country's result, county by county, from the reads Hartă makes. The county rows carry a party's line and no printed
 * list, so each takes the name its line has in the country's own result: „Alianța USR PLUS" stays itself in every county.
 */

export interface CountyResult {
  readonly rows: readonly Contender[]
  /** Who had the most there; a tie; or `null` where the small lists counted together could hide a larger one. */
  readonly leader: Contender | 'tie' | null
}

export type CountyResults = ReadonlyMap<string, CountyResult>

type Figures = Pick<Contender, 'votes' | 'share' | 'seats' | 'suspect'>

/** The country's row for a line, where one list alone holds it; else the line under the party's name. */
function contenderOfLine(line: Line, country: readonly Contender[], figures: Figures): Contender {
  const own = country.filter((row) => row.line === line && line !== 'other')
  const [row] = own
  const base = own.length === 1 && row ? row : { name: lineLabel(line), line, paint: paintOf(line), bucket: line === 'ind' || line === 'other', minority: false }
  return { ...base, ...figures, key: line, awarded: false }
}

const largestFirst = (sizeOf: (row: Contender) => number) => (a: Contender, b: Contender) => Number(a.bucket) - Number(b.bucket) || sizeOf(b) - sizeOf(a)

function leaderIn(rows: readonly Contender[], counts: readonly LineCount[]): CountyResult['leader'] {
  const leader = leaderOf(counts)
  if (leader === 'tie') return 'tie'
  return isKnownLeader(leader) ? (rows.find((row) => row.line === leader.line) ?? null) : null
}

export function partyCounties(data: MapCounties, country: readonly Contender[]): CountyResults {
  return new Map(
    data.counties.map((county) => {
      const rows = county.votes
        .map((count) => contenderOfLine(count.line, country, { votes: count.value, share: placeVoteShare(county, count.line)?.value ?? null, seats: null, suspect: count.suspect }))
        .sort(largestFirst((row) => row.votes ?? 0))
      return [county.code, { rows, leader: leaderIn(rows, county.votes) }] as const
    }),
  )
}

export function presidentCounties(data: PresidentMap, country: readonly Contender[]): CountyResults {
  // The map's read names a party's candidate by the party; the country's result has the person, met by their national votes.
  const people = data.candidates.map((candidate) => {
    const same = country.filter((row) => row.votes === candidate.votes)
    return same.length === 1 ? same[0] : undefined
  })
  return new Map(
    data.counties.map((county) => {
      const rows = data.candidates
        .flatMap((candidate, index): Contender[] => {
          const votes = county.votes[index]
          if (votes == null) return []
          const base = people[index] ?? { name: candidate.label, line: candidate.line, paint: paintOf(candidate.line), bucket: false, minority: false }
          return [{ ...base, key: people[index]?.key ?? `candidate-${index}`, votes, share: presidentShare(county, index), seats: null, awarded: false, suspect: false }]
        })
        .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
      const [first, second] = rows
      return [county.code, { rows, leader: !first?.votes ? null : second?.votes === first.votes ? 'tie' : first }] as const
    }),
  )
}

export function referendumCounties(counties: readonly ReferendumCounty[], country: readonly Contender[]): CountyResults {
  const answer = (name: string, share: number | null): Contender[] => {
    const row = country.find((item) => item.name.toLowerCase() === name)
    return row && share !== null ? [{ ...row, votes: null, share, seats: null, suspect: false }] : []
  }
  return new Map(
    counties.map((county) => {
      const rows = [...answer('da', county.yes), ...answer('nu', county.no)].sort((a, b) => (b.share ?? 0) - (a.share ?? 0))
      const [first, second] = rows
      return [county.code, { rows, leader: !first ? null : second && second.share === first.share ? 'tie' : first }] as const
    }),
  )
}

/** Each county's mayoralties, under the names of the country's count; a list it does not name joins the rest. */
export function mayoraltyCounties(edition: MayoraltyEdition, country: readonly Contender[]): CountyResults {
  const counts = new Map<string, Map<string, number>>()
  for (const [siruta, { county, winner }] of edition.places) {
    if (!county || !winner || edition.unmatched.has(siruta)) continue
    const key = country.some((row) => row.key === winner.key) ? winner.key : 'rest'
    const own = counts.get(county) ?? new Map<string, number>()
    own.set(key, (own.get(key) ?? 0) + 1)
    counts.set(county, own)
  }
  return new Map(
    [...counts].map(([code, own]) => {
      const rows = country.flatMap((row): Contender[] => (own.has(row.key) ? [{ ...row, seats: own.get(row.key) ?? null }] : [])).sort(largestFirst((row) => row.seats ?? 0))
      return [code, { rows, leader: leaderIn(rows, rows.map((row): LineCount => ({ line: row.line, value: row.seats ?? 0, suspect: false }))) }] as const
    }),
  )
}

const sizeOf = (row: Contender) => row.share ?? row.seats ?? 0

/** Where a contender did best among the counties served: the highest share, or the most mayoralties. */
export function bestCountyOf(results: CountyResults, name: string): { readonly code: string; readonly row: Contender } | null {
  let best: { code: string; row: Contender } | null = null
  for (const [code, { rows }] of results) {
    const row = rows.find((item) => item.name === name)
    if (row && sizeOf(row) > (best ? sizeOf(best.row) : 0)) best = { code, row }
  }
  return best
}
