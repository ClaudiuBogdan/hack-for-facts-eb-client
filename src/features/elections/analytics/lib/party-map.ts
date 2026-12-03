import type { ChamberBallot, CountyCouncilBallot, PartyBallot, PresidentBallot } from './map-ballots'
import type { UatMapGeometry } from '@/features/statistics/lib/uat-map-snapshot'
import type { ChamberCountiesResponse, ChamberPlacesResponse, ElectionResultTally, PresidentCountiesResponse, ScopeCountiesResponse } from '@/schemas/elections-results'
import { placeName } from './display-name'
import { comparisonBasis, foldLines, lineOfCompetitor, publishedShare, rowShare, voteShare, total, type Line, type LineCount, type ShareBasis } from './lines'
import { candidateLabel } from './president'

/**
 * The Hartă view's figures (owner, 29 November 2026; `docs/design/elections/pages.md`, Hartă): each county's votes
 * by party line, for the Chamber 2020 and 2024, the European election 2024 and the local councils 2024, and one
 * county's localities at the Chamber 2024. A line uses its qualified share where served, otherwise its share of the
 * reported votes, as on the Partide view. Only the folded lines are kept: an independent's name stays in the read.
 *
 * Missing is never zero: a county the read does not serve is missing (dashed); a county that is served but has no
 * row for a line is a county where the line did not run there („fără listă").
 */

export {
  DEFAULT_MAP_BALLOT, MAP_BALLOT_OCCURRENCE, MAP_KINDS, ballotsOfKind, isAnnulledBallot, isChamberBallot, isCountyCouncilBallot, isPresidentBallot,
  mapBallotChip, mapBallotLabel, mapBallotMessage, mapKindLabel, mapKindOf,
  type ChamberBallot, type CountyCouncilBallot, type MapBallot, type MapKind, type PartyBallot, type PresidentBallot,
} from './map-ballots'

/** A place's votes folded into lines, and the sum of its reported vote rows. */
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
  readonly actors?: Readonly<Partial<Record<Line, readonly string[]>>>
  readonly national?: readonly LineCount[]
  /** Each county the read serves with votes, by county code. */
  readonly counties: readonly PlaceLines[]
}

function placeLinesOf(code: string, tallies: readonly ElectionResultTally[], name?: string): PlaceLines | null {
  const votes = foldLines(tallies, 'votes', 'none')
  if (!votes) return null
  const rows = tallies.filter((tally) => tally.measure === 'votes')
  return { code, ...(name === undefined ? {} : { name: placeName(name) }), votes, whole: total(votes), verified: rows.every((tally) => tally.status === 'VERIFIED') }
}

/** A label-only list stays county-level, even when its label belongs to a familiar party line. */
function actorsOf(tallies: readonly ElectionResultTally[]): MapCounties['actors'] {
  const keys = new Map<Line, Set<string | null>>()
  for (const tally of tallies) {
    if (tally.measure !== 'votes') continue
    const line = lineOfCompetitor(tally.competitor)
    if (line === 'ind' || line === 'other') continue
    const group = keys.get(line) ?? new Set<string | null>()
    group.add(publicActorKey(tally.competitor.actorKey))
    keys.set(line, group)
  }
  return Object.fromEntries([...keys].map(([line, group]) => [line, group.has(null) ? [] : [...group].sort()]))
}

export function publicActorKey(key: string | null): string | null {
  return key && key.length <= 512 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(key) && !/\d{11}/u.test(key) ? key : null
}

/**
 * An election read as one contest per county, one alias each (`c_CJ`): the parliamentary county constituencies (the
 * diaspora constituency is not a county and is not read), and the county councils (București's General Council as `c_B`).
 */
export function chamberCountiesOf(ballot: ChamberBallot | Extract<PartyBallot, `s${string}`> | CountyCouncilBallot, raw: ChamberCountiesResponse): MapCounties {
  return {
    ballot,
    actors: actorsOf(Object.values(raw).flatMap((result) => result?.tallies ?? [])),
    national: foldLines(raw.n?.tallies ?? [], 'votes', 'none') ?? [],
    counties: Object.entries(raw).filter(([alias]) => alias !== 'n').flatMap(([alias, result]) => {
      const county = result ? placeLinesOf(alias.slice(2), result.tallies) : null
      return county ? [county] : []
    }),
  }
}

/** An election's county scopes (European, local councils). */
export function scopeCountiesOf(ballot: Exclude<PartyBallot, CountyCouncilBallot>, raw: ScopeCountiesResponse): MapCounties {
  return {
    ballot,
    actors: actorsOf([...(raw.n?.tallies ?? []), ...raw.counties.items.flatMap((item) => item.tallies)]),
    national: foldLines(raw.n?.tallies ?? [], 'votes', 'none') ?? [],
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
  readonly competitor?: ElectionResultTally['competitor']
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
  readonly shares?: readonly (number | null)[]
  /** The county’s reported vote sum, used only for a fallback share. */
  readonly whole: number
  /** Whether every vote row behind the county's figures is verified by the platform. */
  readonly verified: boolean
  /** Aligned to the candidates: the row is marked SUSPECT (a known defect, said beside its share). */
  readonly suspect: readonly boolean[]
}

/** A presidential round by county: each candidate apart (two independents are two candidates), the browser's read. */
export type PresidentMap = {
  readonly ballot: PresidentBallot
  readonly countyOrderFallback?: boolean
  readonly candidates: readonly PresidentCandidate[]
  readonly counties: readonly PresidentCounty[]
}

type Tally = Pick<ElectionResultTally, 'measure' | 'value' | 'status' | 'competitor' | 'share'>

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
    if (na !== undefined && nb !== undefined) return nb - na || a.localeCompare(b, 'ro')
    if ((na === undefined) !== (nb === undefined)) return na === undefined ? 1 : -1
    return (counted.get(b)?.sum ?? 0) - (counted.get(a)?.sum ?? 0) || a.localeCompare(b, 'ro')
  })
  const candidates = keys.map((key) => {
    const seen = counted.get(key)!
    return { competitor: seen.competitor, label: candidateLabel(seen.competitor), line: lineOfCompetitor(seen.competitor), votes: national.get(key) ?? seen.sum }
  })
  const counties = raw.counties.items.flatMap((item): PresidentCounty[] => {
    const rows = voteRows(item.tallies)
    if (!item.place.countyCode || rows.length === 0) return []
    const byKey = new Map<string, Tally[]>()
    const suspect = new Set<string>()
    for (const tally of rows) {
      const key = identityOf(tally)
      const group = byKey.get(key)
      if (group) group.push(tally)
      else byKey.set(key, [tally])
      if (tally.status === 'SUSPECT') suspect.add(identityOf(tally))
    }
    return [
      {
        code: item.place.countyCode,
        votes: keys.map((key) => byKey.get(key)?.reduce((sum, row) => sum + Number(row.value), 0) ?? null),
        shares: keys.map((key) => publishedShare(byKey.get(key) ?? []) ?? null),
        whole: rows.reduce((sum, tally) => sum + Number(tally.value), 0),
        verified: rows.every((tally) => tally.status === 'VERIFIED'),
        suspect: keys.map((key) => suspect.has(key)),
      },
    ]
  })
  return { ballot, candidates, counties, countyOrderFallback: keys.some((key) => !national.has(key)) }
}

/** Keep all-zero counties unshaded. Their vote rows still distinguish a printed zero from an absent candidate. */
export function presidentVoteShare(county: PresidentCounty, index: number) {
  if (county.whole === 0) return null
  return voteShare(county.votes[index], county.shares?.[index], county.whole)
}

export function presidentShare(county: PresidentCounty, index: number): number | null {
  return presidentVoteShare(county, index)?.value ?? null
}

/** The candidate drawn: the address's place (1 = most voted), or the most voted when the round has no such place. */
export function candidateOf(map: PresidentMap, candidat: number | undefined): { readonly index: number; readonly swapped: boolean } {
  if (candidat === undefined) return { index: 0, swapped: false }
  return candidat <= map.candidates.length ? { index: candidat - 1, swapped: false } : { index: 0, swapped: true }
}

const isNamed = (line: Line) => line !== 'ind' && line !== 'other'

/** Published national order first. Lines without a national row follow in domestic county order. */
export function mapLinesOf(map: MapCounties): readonly Line[] {
  const sums = new Map<Line, number>()
  for (const county of map.counties) for (const row of county.votes) if (isNamed(row.line)) sums.set(row.line, (sums.get(row.line) ?? 0) + row.value)
  const national = (map.national ?? []).filter((row) => isNamed(row.line)).map((row) => row.line)
  for (const line of national) sums.delete(line)
  return [...national, ...[...sums].sort((a, b) => b[1] - a[1]).map(([line]) => line)]
}

/** A place's share for a line: `null` when the place has no row for it (the line did not run there). */
export function placeVoteShare(place: PlaceLines, line: Line, basis?: ShareBasis) {
  const row = place.votes.find((item) => item.line === line)
  return rowShare(row, place.whole, basis)
}

export function placeShare(place: PlaceLines, line: Line): number | null {
  return placeVoteShare(place, line)?.value ?? null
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
  /** The change on the shared basis (0.031 = 3.1 points); `null` unless both years have a share. */
  readonly delta: number | null
  /** A SUSPECT row behind either year's share, and behind each year's own. */
  readonly suspect: boolean
  readonly basis: ShareBasis
  readonly zeroWithoutShareBefore?: boolean
  readonly zeroWithoutShareAfter?: boolean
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
    const basis = comparisonBasis([was, now].map((place) => place?.votes.filter((row) => row.line === line) ?? []))
    const a = was && placeVoteShare(was, line, basis)
    const b = now && placeVoteShare(now, line, basis)
    return {
      code,
      served: { before: was !== undefined, after: now !== undefined },
      basis,
      before: a?.value ?? null,
      after: b?.value ?? null,
      delta: a && b ? b.value - a.value : null,
      suspect: Boolean((was && placeSuspect(was, line)) || (now && placeSuspect(now, line))),
      ...(!a && was?.votes.some((row) => row.line === line && row.value === 0) ? { zeroWithoutShareBefore: true } : {}),
      ...(!b && now?.votes.some((row) => row.line === line && row.value === 0) ? { zeroWithoutShareAfter: true } : {}),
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
