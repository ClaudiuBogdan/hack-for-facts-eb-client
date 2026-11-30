import { t } from '@lingui/core/macro'
import type { UatMapGeometry } from '@/features/statistics/lib/uat-map-snapshot'
import type { ChamberCountiesResponse, ChamberPlacesResponse, ElectionResultTally, ScopeCountiesResponse } from '@/schemas/elections-results'
import { foldLines, total, type Line, type LineCount } from './lines'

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
 * The elections the Putere map switches between, newest first by kind (owner, 29 November 2026: the Chamber 2012 is
 * the only older Chamber with county contests; the European elections serve county scopes from 2007); Schimbare reads
 * the Chamber 2020 too.
 */
export const MAP_BALLOTS = ['c2024', 'c2012', 'eu2024', 'eu2019', 'eu2014', 'eu2009', 'eu2007', 'lc2024'] as const
export type MapBallot = (typeof MAP_BALLOTS)[number] | 'c2020'
/** The Chamber's elections: read from the 42 county contests. */
export type ChamberBallot = 'c2012' | 'c2020' | 'c2024'
export const DEFAULT_MAP_BALLOT: MapBallot = 'c2024'

export const isChamberBallot = (ballot: MapBallot): ballot is ChamberBallot => ballot === 'c2012' || ballot === 'c2020' || ballot === 'c2024'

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
  lc2024: 'ro:local:2024:2024-06-09',
}

export const mapBallotLabel = (ballot: MapBallot): string => {
  const year = MAP_BALLOT_OCCURRENCE[ballot].slice(-10, -6)
  return isChamberBallot(ballot) ? t`Camera ${year}` : ballot === 'lc2024' ? t`Consilii locale 2024` : t`Europarlamentare ${year}`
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
  readonly ballot: MapBallot
  /** Each county the read serves with votes, by county code. */
  readonly counties: readonly PlaceLines[]
}

function placeLinesOf(code: string, tallies: readonly ElectionResultTally[], name?: string): PlaceLines | null {
  const votes = foldLines(tallies, 'votes', 'none')
  if (!votes) return null
  const rows = tallies.filter((tally) => tally.measure === 'votes')
  return { code, ...(name === undefined ? {} : { name }), votes, whole: total(votes), verified: rows.every((tally) => tally.status === 'VERIFIED') }
}

/** The Chamber's county contests, one alias each (`c_CJ`): the diaspora constituency is not a county and is not read. */
export function chamberCountiesOf(ballot: ChamberBallot, raw: ChamberCountiesResponse): MapCounties {
  return {
    ballot,
    counties: Object.entries(raw).flatMap(([alias, result]) => {
      const county = result ? placeLinesOf(alias.slice(2), result.tallies) : null
      return county ? [county] : []
    }),
  }
}

/** An election's county scopes (European, local councils). */
export function scopeCountiesOf(ballot: Exclude<MapBallot, ChamberBallot>, raw: ScopeCountiesResponse): MapCounties {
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
  return geometry.siruta.flatMap((code, index) => (geometry.county[index] === county ? [{ code, name: geometry.name[index] ?? code }] : []))
}
