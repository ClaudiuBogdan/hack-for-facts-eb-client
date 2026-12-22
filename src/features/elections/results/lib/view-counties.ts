import { isKnownLeader, leaderOf, lineLabel, type Line, type LineCount, type ShareBasis } from '../../analytics/lib/lines'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import { placeVoteShare, presidentVoteShare, type MapCounties, type PresidentMap } from '../../analytics/lib/party-map'
import type { ReferendumCounty } from '../../analytics/lib/referendums'
import { paintOf, type Contender } from './contenders'
import { REST_KEY } from './election-views'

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

/** A share the API serves; one worked out from the reported votes is not said as if it were. */
const publishedOnly = (share: { readonly value: number; readonly basis: ShareBasis } | null): number | null => (share?.basis === 'published' ? share.value : null)

/** A first over a known defect among the first two is no first. */
const isSettled = (rows: readonly Contender[]) => !rows.filter((row) => !row.bucket).slice(0, 2).some((row) => row.suspect)

function leaderIn(rows: readonly Contender[], counts: readonly LineCount[]): CountyResult['leader'] {
  const leader = leaderOf(counts)
  if (leader === 'tie') return isSettled(rows) ? 'tie' : null
  return isKnownLeader(leader) && isSettled(rows) ? (rows.find((row) => row.line === leader.line) ?? null) : null
}

export function partyCounties(data: MapCounties, country: readonly Contender[]): CountyResults {
  return new Map(
    data.counties.map((county) => {
      const rows = county.votes
        .map((count) => contenderOfLine(count.line, country, { votes: count.value, share: publishedOnly(placeVoteShare(county, count.line)), seats: null, suspect: count.suspect }))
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
          return [{ ...base, key: people[index]?.key ?? `candidate-${index}`, votes, share: publishedOnly(presidentVoteShare(county, index)), seats: null, awarded: false, suspect: county.suspect[index] ?? false }]
        })
        .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
      const [first, second] = rows
      return [county.code, { rows, leader: !first?.votes || !isSettled(rows) ? null : second?.votes === first.votes ? 'tie' : first }] as const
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

/**
 * Each county's mayoralties by list, under the names of the country's count. A list the country counts among „Alte
 * liste" has its own name here: in a county it can be the largest (Maramureș, 2020).
 */
export function mayoraltyCounties(edition: MayoraltyEdition, country: readonly Contender[]): CountyResults {
  const named = new Map(country.filter((row) => row.key !== REST_KEY).map((row) => [row.key, row]))
  const counts = new Map<string, Map<string, Contender>>()
  for (const [siruta, { county, winner }] of edition.places) {
    if (!county || !winner || edition.unmatched.has(siruta)) continue
    const own = counts.get(county) ?? new Map<string, Contender>()
    const row = own.get(winner.key) ?? { ...(named.get(winner.key) ?? listOf(winner.key, winner.label)), seats: 0 }
    own.set(winner.key, { ...row, seats: (row.seats ?? 0) + 1 })
    counts.set(county, own)
  }
  return new Map(
    [...counts].map(([code, own]) => {
      const rows = [...own.values()].sort(largestFirst((row) => row.seats ?? 0))
      const [first, second] = rows.filter((row) => !row.bucket)
      const independents = Math.max(0, ...rows.filter((row) => row.bucket).map((row) => row.seats ?? 0))
      // The independents together hide a first they outnumber: no one of them is as large.
      const leader = !first?.seats || independents >= first.seats ? null : second?.seats === first.seats ? 'tie' : first
      return [code, { rows, leader }] as const
    }),
  )
}

const listOf = (key: string, name: string): Contender => ({ key, name, line: 'other', paint: paintOf('other'), votes: null, share: null, seats: 0, awarded: false, suspect: false, bucket: false, minority: false })

const sizeOf = (row: Contender) => row.share ?? row.seats ?? 0

/** Where a contender did best among the counties served: nowhere at a tie, or where its line is another list's too. */
export function bestCountyOf(results: CountyResults, contender: Contender, country: readonly Contender[]): { readonly code: string; readonly row: Contender } | null {
  if (contender.line !== 'other' && contender.line !== 'ind' && country.filter((row) => row.line === contender.line).length > 1) return null
  const own = [...results].flatMap(([code, { rows }]) => rows.filter((row) => row.name === contender.name && sizeOf(row) > 0).map((row) => ({ code, row })))
  const most = Math.max(0, ...own.map(({ row }) => sizeOf(row)))
  const best = own.filter(({ row }) => sizeOf(row) === most)
  return best.length === 1 ? (best[0] ?? null) : null
}
