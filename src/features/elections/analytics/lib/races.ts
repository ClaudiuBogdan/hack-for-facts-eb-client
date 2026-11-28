import type { CountyMayorRacesResponse } from '@/schemas/elections-results'
import { lineOfCompetitor, ordered, type Line, type LineCount } from './lines'

/**
 * A county's mayor races, local elections 2024 (the general ballot day): the
 * Curse view's figures. Each race keeps its place, the lines of its two most
 * voted competitors, how many ran and the gap between the first two, as the
 * API computes them from the counted votes. The most voted is never called
 * the winner: a race is the count, not the validated result.
 *
 * A competitor is named by its party line; one outside the named lines keeps
 * its ballot label (a party or a local alliance), and an independent is
 * „independent", its name dropped here.
 */

export type RaceSide = { readonly line: Line; readonly label: string | null; readonly votes: number }

export type Race = {
  readonly siruta: string
  /** The place's name as the API spells it. */
  readonly place: string
  readonly leader: RaceSide
  /** `null`: a single candidate. */
  readonly runnerUp: RaceSide | null
  readonly candidates: number
  /** Percentage points of the same valid votes; `null` without a runner-up. */
  readonly marginPoints: number | null
  readonly marginVotes: number | null
  readonly tied: boolean
}

export type CountyRaces = {
  readonly races: readonly Race[]
  /** Contests the API lists without a race (no votes at the place, or annulled without figures). */
  readonly withoutRace: number
}

type RawSide = NonNullable<CountyMayorRacesResponse['electionContests']['items'][number]['race']>['leader']

function sideOf(side: RawSide): RaceSide {
  const line = lineOfCompetitor(side.competitor)
  // A named line speaks for itself; an independent's label is a person's name and is never kept.
  const label = line === 'other' && side.competitor.kind !== 'independent' && side.competitor.kind !== 'independents_bucket' ? side.competitor.label : null
  return { line, label, votes: Number(side.votes) }
}

/** The pages of one county's races, folded. Pages are read in order; their items are concatenated. */
export function countyRacesOf(pages: readonly CountyMayorRacesResponse[]): CountyRaces {
  const items = pages.flatMap((page) => page.electionContests.items)
  const races: Race[] = []
  let withoutRace = 0
  for (const item of items) {
    const race = item.race
    if (!race || !item.jurisdiction.sirutaCode) {
      withoutRace += 1
      continue
    }
    races.push({
      siruta: item.jurisdiction.sirutaCode,
      place: item.jurisdiction.name,
      leader: sideOf(race.leader),
      runnerUp: race.runnerUp ? sideOf(race.runnerUp) : null,
      candidates: race.competitorCount,
      marginPoints: race.marginPoints === null ? null : Number(race.marginPoints),
      marginVotes: race.marginVotes === null ? null : Number(race.marginVotes),
      tied: race.tied,
    })
  }
  return { races, withoutRace }
}

/** Races with a runner-up and no tie: the ones a gap can be read for. */
const contested = (races: readonly Race[]) => races.filter((race) => race.runnerUp !== null && !race.tied && race.marginPoints !== null)

export const BIN_POINTS = 5

/** Twenty 5-point steps of the gap, 0–100, each split by the most voted's line; single candidates and ties are counted apart. */
export function marginBins(races: readonly Race[]): { readonly bins: readonly (readonly LineCount[])[]; readonly solo: number; readonly ties: number } {
  const bins = Array.from({ length: 100 / BIN_POINTS }, () => new Map<Line, number>())
  for (const race of contested(races)) {
    const index = Math.min(bins.length - 1, Math.floor((race.marginPoints ?? 0) / BIN_POINTS))
    const bin = bins[index] as Map<Line, number>
    bin.set(race.leader.line, (bin.get(race.leader.line) ?? 0) + 1)
  }
  return {
    bins: bins.map((bin) => ordered([...bin].map(([line, value]) => ({ line, value, suspect: false })))),
    solo: races.filter((race) => race.runnerUp === null).length,
    ties: races.filter((race) => race.tied).length,
  }
}

/** The closest races first: ties, then the smallest gap. */
export function closestRaces(races: readonly Race[], count: number): readonly Race[] {
  return races
    .filter((race) => race.runnerUp !== null && (race.tied || race.marginPoints !== null))
    .sort((a, b) => Number(b.tied) - Number(a.tied) || (a.marginPoints ?? 0) - (b.marginPoints ?? 0) || a.place.localeCompare(b.place, 'ro'))
    .slice(0, count)
}

/** Races by how many ran: 1 to 9, and „10+". */
export function candidateBins(races: readonly Race[]): readonly { readonly label: string; readonly count: number }[] {
  const counts = Array.from({ length: 10 }, () => 0)
  for (const race of races) {
    const index = Math.min(10, Math.max(1, race.candidates)) - 1
    counts[index] = (counts[index] ?? 0) + 1
  }
  return counts.map((count, index) => ({ label: index === 9 ? '10+' : String(index + 1), count }))
}

/** The types of place, in the INS nomenclature's order (today's, not the electoral source's). */
export const PLACE_KINDS = ['resedinta', 'municipiu', 'oras', 'comuna'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

/** The most voted's line by type of place. A place whose type is not known (or București's sectors) is counted apart. */
export function leadersByKind(races: readonly Race[], kindOf: ReadonlyMap<string, string>): { readonly kinds: readonly { readonly kind: PlaceKind; readonly rows: readonly LineCount[] }[]; readonly unknown: number } {
  const byKind = new Map<PlaceKind, Map<Line, number>>(PLACE_KINDS.map((kind) => [kind, new Map()]))
  let unknown = 0
  for (const race of races) {
    if (race.tied) continue
    const kind = byKind.get(kindOf.get(race.siruta) as PlaceKind)
    if (!kind) {
      unknown += 1
      continue
    }
    kind.set(race.leader.line, (kind.get(race.leader.line) ?? 0) + 1)
  }
  return {
    kinds: PLACE_KINDS.flatMap((kind) => {
      const rows = ordered([...(byKind.get(kind) ?? [])].map(([line, value]) => ({ line, value, suspect: false })))
      return rows.length ? [{ kind, rows }] : []
    }),
    unknown,
  }
}

/** The view's four figures. */
export function raceSummary(races: readonly Race[]): { readonly races: number; readonly close: number; readonly solo: number; readonly meanCandidates: number | null } {
  return {
    races: races.length,
    close: contested(races).filter((race) => (race.marginPoints ?? 100) < BIN_POINTS).length,
    solo: races.filter((race) => race.runnerUp === null).length,
    meanCandidates: races.length ? races.reduce((sum, race) => sum + race.candidates, 0) / races.length : null,
  }
}
