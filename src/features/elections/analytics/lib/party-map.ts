import { t } from '@lingui/core/macro'
import type { UatMapGeometry } from '@/features/statistics/lib/uat-map-snapshot'
import { ELECTIONS_MAP_BALLOTS, type ElectionsMapBallotKey } from '@/schemas/elections-search'
import type { ChamberCountiesResponse, ChamberPlacesResponse, ElectionResultTally, PresidentCountiesResponse, ScopeCountiesResponse } from '@/schemas/elections-results'
import { placeName } from './display-name'
import { foldLines, lineOfCompetitor, total, type Line, type LineCount } from './lines'
import { candidateLabel } from './president'

/**
 * The Hartă view's figures (owner, 29 November 2026; `docs/design/elections/pages.md`, Hartă): each county's votes
 * by party line, for the Chamber 2020 and 2024, the European election 2024 and the local councils 2024, and one
 * county's localities at the Chamber 2024. A line's share is its votes over the place's vote rows, which add up to
 * its valid votes, as on the Partide view. Only the folded lines are kept: an independent's name stays in the read.
 *
 * Missing is never zero: a county the read does not serve is missing (dashed); a county that is served but has no
 * row for a line is a county where the line did not run there („fără listă").
 */

/**
 * The elections the Putere map switches between (`ELECTIONS_MAP_BALLOTS`, the one list): every election the API
 * serves by county (owner, 29 and 30 November 2026). The Chamber 2012, 2020 and 2024 are the only Chambers with county
 * contests; the European elections serve county scopes from 2007; the county councils are a contest per county
 * (2004–2024); the presidential rounds serve county scopes only in 2000 (second round) and from 2014.
 */
export type MapBallot = ElectionsMapBallotKey
/** The Chamber's elections: read from the 42 county contests. */
export type ChamberBallot = 'c2012' | 'c2020' | 'c2024'
/** The county councils' elections: read from the 41 county contests and București's General Council. */
export type CountyCouncilBallot = Extract<MapBallot, `cj${string}`>
/** The presidential rounds: a read of their own (`PresidentMap`), by candidate rather than by party line. */
export type PresidentBallot = Extract<MapBallot, `p${string}`>
/** The elections drawn by party line. */
export type PartyBallot = Exclude<MapBallot, PresidentBallot>
export const DEFAULT_MAP_BALLOT: MapBallot = 'c2024'

export const isChamberBallot = (ballot: MapBallot): ballot is ChamberBallot => ballot === 'c2012' || ballot === 'c2020' || ballot === 'c2024'
export const isCountyCouncilBallot = (ballot: MapBallot): ballot is CountyCouncilBallot => ballot.startsWith('cj')
export const isPresidentBallot = (ballot: MapBallot): ballot is PresidentBallot => ballot.startsWith('p')

/** The kinds of election, in the picker's order: the Chamber, European, county councils, local councils, president. */
export type MapKind = 'c' | 'eu' | 'cj' | 'lc' | 'p'
export const MAP_KINDS: readonly MapKind[] = ['c', 'eu', 'cj', 'lc', 'p']

export const mapKindOf = (ballot: MapBallot): MapKind => (ballot.startsWith('eu') ? 'eu' : ballot.startsWith('cj') ? 'cj' : ballot.startsWith('lc') ? 'lc' : ballot.startsWith('p') ? 'p' : 'c')

/** A kind's elections, newest first (the list's own order). */
export const ballotsOfKind = (kind: MapKind): readonly MapBallot[] => ELECTIONS_MAP_BALLOTS.filter((ballot) => mapKindOf(ballot) === kind)

export const mapKindLabel = (kind: MapKind): string =>
  // Its own context: the bare „Camera” elsewhere (parliament) keeps the Romanian word in English.
  kind === 'c' ? t({ message: 'Camera', context: 'Chamber of Deputies, election kind' }) : kind === 'eu' ? t`Europarlamentare` : kind === 'cj' ? t`Consilii județene` : kind === 'lc' ? t`Consilii locale` : t`Președinte`

/** Each election's ballot day. */
export const MAP_BALLOT_OCCURRENCE: Readonly<Record<MapBallot, string>> = {
  c2012: 'ro:parliamentary:2012:2012-12-09',
  c2020: 'ro:parliamentary:2020:2020-12-06',
  c2024: 'ro:parliamentary:2024:2024-12-01',
  eu2007: 'ro:european:2007:2007-11-25',
  eu2009: 'ro:european:2009:2009-06-07',
  eu2014: 'ro:european:2014:2014-05-25',
  eu2019: 'ro:european:2019:2019-05-26',
  eu2024: 'ro:european:2024:2024-06-09',
  cj2004: 'ro:local:2004:2004-06-06',
  cj2012: 'ro:local:2012:2012-06-10',
  cj2016: 'ro:local:2016:2016-06-05',
  cj2020: 'ro:local:2020:2020-09-27',
  cj2024: 'ro:local:2024:2024-06-09',
  lc2024: 'ro:local:2024:2024-06-09',
  p2000b: 'ro:presidential:2000:2000-12-10',
  p2014a: 'ro:presidential:2014:2014-11-02',
  p2014b: 'ro:presidential:2014:2014-11-16',
  p2019a: 'ro:presidential:2019:2019-11-10',
  p2019b: 'ro:presidential:2019:2019-11-24',
  p2024a: 'ro:presidential:2024:2024-11-24',
  p2025a: 'ro:presidential:2025:2025-05-04',
  p2025b: 'ro:presidential:2025:2025-05-18',
}

/** The annulled round (owner, 29 November 2026: shown, marked annulled). */
export const isAnnulledBallot = (ballot: MapBallot): boolean => ballot === 'p2024a'

const yearOf = (ballot: MapBallot) => MAP_BALLOT_OCCURRENCE[ballot].slice(-10, -6)
const roundOf = (ballot: PresidentBallot) => (ballot.endsWith('a') ? '1' : '2')

export const mapBallotLabel = (ballot: MapBallot): string => {
  const year = yearOf(ballot)
  if (isPresidentBallot(ballot)) {
    const round = roundOf(ballot)
    return isAnnulledBallot(ballot) ? t`Președinte ${year}, turul ${round} (anulat)` : t`Președinte ${year}, turul ${round}`
  }
  const kind = mapKindOf(ballot)
  return kind === 'c' ? t`Camera ${year}` : kind === 'cj' ? t`Consilii județene ${year}` : kind === 'lc' ? t`Consilii locale ${year}` : t`Europarlamentare ${year}`
}

/** An election's chip on the year row: its year, a presidential round's round, the annulled one marked. */
export const mapBallotChip = (ballot: MapBallot): string => {
  const year = yearOf(ballot)
  if (!isPresidentBallot(ballot)) return year
  const round = roundOf(ballot)
  return isAnnulledBallot(ballot) ? t`${year} · t${round} · tur anulat` : t`${year} · t${round}`
}

/** A place's votes folded into lines, and their whole (the place's valid votes). */
export type PlaceLines = {
  readonly code: string
  readonly name?: string
  readonly votes: readonly LineCount[]
  readonly whole: number
  /** Whether every vote row behind the place's figures is verified by the platform. */
  readonly verified: boolean
}

export type MapCounties = {
  readonly ballot: PartyBallot
  /** Each county the read serves with votes, by county code. */
  readonly counties: readonly PlaceLines[]
}

function placeLinesOf(code: string, tallies: readonly ElectionResultTally[], name?: string): PlaceLines | null {
  const votes = foldLines(tallies, 'votes', 'none')
  if (!votes) return null
  const rows = tallies.filter((tally) => tally.measure === 'votes')
  return { code, ...(name === undefined ? {} : { name: placeName(name) }), votes, whole: total(votes), verified: rows.every((tally) => tally.status === 'VERIFIED') }
}

/**
 * An election read as one contest per county, one alias each (`c_CJ`): the Chamber's county constituencies (the
 * diaspora constituency is not a county and is not read), and the county councils (București's General Council as `c_B`).
 */
export function chamberCountiesOf(ballot: ChamberBallot | CountyCouncilBallot, raw: ChamberCountiesResponse): MapCounties {
  return {
    ballot,
    counties: Object.entries(raw).flatMap(([alias, result]) => {
      const county = result ? placeLinesOf(alias.slice(2), result.tallies) : null
      return county ? [county] : []
    }),
  }
}

/** An election's county scopes (European, local councils). */
export function scopeCountiesOf(ballot: Exclude<PartyBallot, ChamberBallot | CountyCouncilBallot>, raw: ScopeCountiesResponse): MapCounties {
  return {
    ballot,
    counties: raw.counties.items.flatMap((item) => {
      const county = item.place.countyCode ? placeLinesOf(item.place.countyCode, item.tallies) : null
      return county ? [county] : []
    }),
  }
}

/** A county's localities at the Chamber 2024, every page folded: by SIRUTA code, with the place's name. */
export function chamberPlacesOf(pages: readonly ChamberPlacesResponse[]): readonly PlaceLines[] {
  return pages.flatMap((page) =>
    page.places.items.flatMap((item) => {
      const place = item.place.sirutaCode ? placeLinesOf(item.place.sirutaCode, item.tallies, item.place.name) : null
      return place ? [place] : []
    }),
  )
}

/** A presidential candidate (owner, 30 November 2026: named as on the front door), by the round's national votes. */
export type PresidentCandidate = {
  /** An independent's ballot name, a party's candidate by the party's short name (or the list's ballot name). */
  readonly label: string
  /** The colour's line: the backing party, or the independents'. */
  readonly line: Line
  /** The national votes; the counties' sum where the national result is not served. */
  readonly votes: number
}

export type PresidentCounty = {
  readonly code: string
  /** Aligned to the round's candidates: `null` where the county has no row for one (missing, never zero). */
  readonly votes: readonly (number | null)[]
  /** The county's valid votes: the sum of its vote rows. */
  readonly whole: number
  /** Whether every vote row behind the county's figures is verified by the platform. */
  readonly verified: boolean
  /** Aligned to the candidates: the row is marked SUSPECT (a known defect, said beside its share). */
  readonly suspect: readonly boolean[]
}

/** A presidential round by county: each candidate apart (two independents are two candidates), the browser's read. */
export type PresidentMap = {
  readonly ballot: PresidentBallot
  readonly candidates: readonly PresidentCandidate[]
  readonly counties: readonly PresidentCounty[]
}

type Tally = Pick<ElectionResultTally, 'measure' | 'value' | 'status' | 'competitor'>

/** A candidate's identity inside one round's read: never shown, never sent anywhere. */
const identityOf = (tally: Tally) => `${tally.competitor.kind}|${tally.competitor.actorKey ?? ''}|${tally.competitor.label}`
const voteRows = (tallies: readonly Tally[]) => tallies.filter((tally) => tally.measure === 'votes')

/**
 * A round's counties and national result, folded by candidate. The order is the national one (owner: the candidate's
 * national place; in 2025's first round the counties alone would swap the second and the third, decided abroad); a
 * candidate the national result leaves out, or a round without one, follows by the counties' sum.
 */
export function presidentMapOf(ballot: PresidentBallot, raw: PresidentCountiesResponse): PresidentMap {
  const national = new Map<string, number>()
  const counted = new Map<string, { readonly competitor: Tally['competitor']; sum: number }>()
  for (const tally of voteRows(raw.n?.tallies ?? [])) {
    national.set(identityOf(tally), (national.get(identityOf(tally)) ?? 0) + Number(tally.value))
    // A candidate the national result names stays on the roster although no county row names them: a shared place
    // (`candidat`) then still points at the same person.
    if (!counted.has(identityOf(tally))) counted.set(identityOf(tally), { competitor: tally.competitor, sum: 0 })
  }
  for (const item of raw.counties.items) {
    for (const tally of voteRows(item.tallies)) {
      const key = identityOf(tally)
      const seen = counted.get(key) ?? { competitor: tally.competitor, sum: 0 }
      seen.sum += Number(tally.value)
      counted.set(key, seen)
    }
  }
  const keys = [...counted.keys()].sort((a, b) => {
    const na = national.get(a)
    const nb = national.get(b)
    if (na !== undefined && nb !== undefined && na !== nb) return nb - na
    if ((na === undefined) !== (nb === undefined)) return na === undefined ? 1 : -1
    return (counted.get(b)?.sum ?? 0) - (counted.get(a)?.sum ?? 0) || a.localeCompare(b, 'ro')
  })
  const candidates = keys.map((key) => {
    const seen = counted.get(key)!
    return { label: candidateLabel(seen.competitor), line: lineOfCompetitor(seen.competitor), votes: national.get(key) ?? seen.sum }
  })
  const counties = raw.counties.items.flatMap((item): PresidentCounty[] => {
    const rows = voteRows(item.tallies)
    if (!item.place.countyCode || rows.length === 0) return []
    const byKey = new Map<string, number>()
    const suspect = new Set<string>()
    for (const tally of rows) {
      byKey.set(identityOf(tally), (byKey.get(identityOf(tally)) ?? 0) + Number(tally.value))
      if (tally.status === 'SUSPECT') suspect.add(identityOf(tally))
    }
    return [
      {
        code: item.place.countyCode,
        votes: keys.map((key) => byKey.get(key) ?? null),
        whole: rows.reduce((sum, tally) => sum + Number(tally.value), 0),
        verified: rows.every((tally) => tally.status === 'VERIFIED'),
        suspect: keys.map((key) => suspect.has(key)),
      },
    ]
  })
  return { ballot, candidates, counties }
}

/** A county's share for a candidate: `null` when the county has no row for them. */
export function presidentShare(county: PresidentCounty, index: number): number | null {
  const votes = county.votes[index]
  return votes === null || votes === undefined || county.whole <= 0 ? null : votes / county.whole
}

/** The candidate drawn: the address's place (1 = most voted), or the most voted when the round has no such place. */
export function candidateOf(map: PresidentMap, candidat: number | undefined): { readonly index: number; readonly swapped: boolean } {
  if (candidat === undefined) return { index: 0, swapped: false }
  return candidat <= map.candidates.length ? { index: candidat - 1, swapped: false } : { index: 0, swapped: true }
}

const isNamed = (line: Line) => line !== 'ind' && line !== 'other'

/** The named lines an election's counties name, the most voted across them first: the party picker's order. */
export function mapLinesOf(map: MapCounties): readonly Line[] {
  const sums = new Map<Line, number>()
  for (const county of map.counties) for (const row of county.votes) if (isNamed(row.line)) sums.set(row.line, (sums.get(row.line) ?? 0) + row.value)
  return [...sums].sort((a, b) => b[1] - a[1]).map(([line]) => line)
}

/** A place's share for a line: `null` when the place has no row for it (the line did not run there). */
export function placeShare(place: PlaceLines, line: Line): number | null {
  const row = place.votes.find((item) => item.line === line)
  return row && place.whole > 0 ? row.value / place.whole : null
}

/** Whether a line's row in a place is marked SUSPECT. */
export const placeSuspect = (place: PlaceLines, line: Line): boolean => Boolean(place.votes.find((item) => item.line === line)?.suspect)

/** Equal steps between the lowest and the highest value: the four inner edges of five shades. */
export function equalSteps(values: readonly number[], shades = 5): readonly number[] {
  if (values.length === 0) return []
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  return Array.from({ length: shades - 1 }, (_, index) => lo + ((hi - lo) * (index + 1)) / shades)
}

/** The shade a value takes (0 = lightest) against the steps' inner edges. */
export function shadeOf(value: number, edges: readonly number[]): number {
  let shade = 0
  for (const edge of edges) if (value >= edge) shade += 1
  return shade
}

export type CountyChange = {
  readonly code: string
  /** Whether each year's read serves the county at all: a county not served is missing, not a party that did not run. */
  readonly served: { readonly before: boolean; readonly after: boolean }
  /** The line's share each year; `null` where it did not run there or the county is not served. */
  readonly before: number | null
  readonly after: number | null
  /** The change in share, in fractions of the valid votes (0.031 = 3.1 points); `null` unless both years have a share. */
  readonly delta: number | null
  /** A SUSPECT row behind either year's share, and behind each year's own. */
  readonly suspect: boolean
  readonly suspectBefore: boolean
  readonly suspectAfter: boolean
}

/**
 * A line's change in share from one election to another, county by county, for every county either year serves. A
 * line that ran in one year only gets no change there („doar în 2020" / „nou în 2024"), never a change from zero; a
 * county only one year serves gets no change either, and says which year is missing.
 */
export function countyChangesOf(from: MapCounties, to: MapCounties, line: Line): readonly CountyChange[] {
  const before = new Map(from.counties.map((county) => [county.code, county]))
  const after = new Map(to.counties.map((county) => [county.code, county]))
  const codes = [...new Set([...after.keys(), ...before.keys()])]
  return codes.map((code) => {
    const was = before.get(code)
    const now = after.get(code)
    const a = was ? placeShare(was, line) : null
    const b = now ? placeShare(now, line) : null
    return {
      code,
      served: { before: was !== undefined, after: now !== undefined },
      before: a,
      after: b,
      delta: a !== null && b !== null ? b - a : null,
      suspect: Boolean((was && placeSuspect(was, line)) || (now && placeSuspect(now, line))),
      suspectBefore: Boolean(was && placeSuspect(was, line)),
      suspectAfter: Boolean(now && placeSuspect(now, line)),
    }
  })
}

/** A change that shows as 0.0 points: no gain and no loss on the map. */
export const isNoChange = (delta: number): boolean => Math.abs(delta) < 0.0005

/** Symmetric steps for a change: three on each side of zero, out to the largest change either way. */
export function divergingSteps(deltas: readonly number[]): readonly number[] {
  const most = Math.max(0, ...deltas.map((delta) => Math.abs(delta)))
  if (most === 0) return [0]
  return [-(2 * most) / 3, -most / 3, 0, most / 3, (2 * most) / 3]
}

/**
 * Whether a county's localities can be drawn for these places: the outlines are today's INS localities, so a county
 * whose figures come by other units (București by sector, one outline in the INS file) has nothing to draw them on.
 */
export function placesDrawable(geometry: UatMapGeometry, county: string, codes: Iterable<string>): boolean {
  const outlines = new Set(geometry.siruta.filter((_, index) => geometry.county[index] === county))
  for (const code of codes) if (outlines.has(code)) return true
  return false
}

/** A county's localities as the INS outlines name them: the places its locality map draws, by SIRUTA code. */
export function countyOutlines(geometry: UatMapGeometry, county: string): readonly { readonly code: string; readonly name: string }[] {
  return geometry.siruta.flatMap((code, index) => (geometry.county[index] === county ? [{ code, name: placeName(geometry.name[index] ?? code) }] : []))
}
