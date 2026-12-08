import type { LinkOptions } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { DEFAULT_MAYORALTY_PAIR, type MayoraltyPair } from '@/schemas/elections-search'
import { countyNameRo } from '@/lib/territory-counties'
import { leaderOf, lineLabel, lineStyle, onSwatch, rowShare, shareLabel, type Line } from '../../analytics/lib/lines'
import type { CountyMandates } from '../../analytics/lib/mandates'
import { SHADES, SHADE_SWATCHES } from '../../analytics/lib/map-shades'
import { equalSteps, shadeOf, type PlaceLines } from '../../analytics/lib/party-map'
import type { PresidentCounty } from '../../analytics/lib/president'
import { analyticsSearch } from './front-door'

/**
 * The front door's one map (owner, 28 November 2026: buttons switch the dataset, the map and its legend stay):
 * each county coloured by who led it, or shaded by its turnout. A county the data does not serve has no cell and is
 * drawn dashed by the map; a tie is said, never coloured for one side. Every map ships with its table.
 */

export const MAP_MODES = ['primarii', 'presedinte', 'prezenta', 'europarlamentare'] as const
export type MapMode = (typeof MAP_MODES)[number]

export type FrontMapCell = { readonly className: string; readonly label: string; readonly labelClass?: string; readonly link?: LinkOptions }
export type FrontMapLegend = { readonly swatch: string; readonly text: string }
export type FrontMapRow = { readonly key: string; readonly name: string; readonly cells: readonly string[] }
export type FrontMap = {
  readonly cells: ReadonlyMap<string, FrontMapCell>
  readonly legend: readonly FrontMapLegend[]
  readonly columns: readonly string[]
  readonly rows: readonly FrontMapRow[]
}

const TIE = 'fill-muted-foreground/40'
const TIE_SWATCH = 'bg-muted-foreground/40'
const countyName = (code: string) => countyNameRo(code) ?? code
const countiesText = (count: number) => plural(count, { one: '# județ', few: '# județe', other: '# de județe' })
const byName = <T extends { readonly code: string }>(rows: readonly T[]) => rows.slice().sort((a, b) => countyName(a.code).localeCompare(countyName(b.code), 'ro'))

type Leader = { readonly code: string; readonly figure: string; readonly link?: LinkOptions } & (
  | { readonly name: string; readonly line: Line }
  | { readonly status: 'tie' | 'undetermined' }
)

function localityLink(judet: string, reading: { dupa: 'primarii'; pereche: MayoraltyPair } | { dupa: 'putere'; alegere: 'p2025b'; candidat?: number }): LinkOptions {
  return {
    to: '/alegeri/analize',
    preload: false,
    search: (previous) => ({ ...analyticsSearch('harta')(previous), ...reading, judet, nivel: 'localitati' }),
  }
}

/** Cells, a legend counting the counties each one leads, and the table, from each county's leader. */
function leadersMap(leaders: readonly Leader[], columns: readonly string[]): FrontMap {
  const cells = new Map<string, FrontMapCell>()
  const seen = new Map<string, { line: Line; counties: number }>()
  const counts = { tie: 0, undetermined: 0 }
  const statusLabel = { tie: t`egalitate`, undetermined: t`lider nedeterminat` }
  const statusStyle = { tie: [TIE, TIE_SWATCH], undetermined: ['fill-muted', 'bg-muted'] } as const
  for (const leader of leaders) {
    if ('status' in leader) {
      counts[leader.status] += 1
      cells.set(leader.code, { className: statusStyle[leader.status][0], label: `${countyName(leader.code)}: ${statusLabel[leader.status]}`, link: leader.link })
      continue
    }
    seen.set(leader.name, { line: leader.line, counties: (seen.get(leader.name)?.counties ?? 0) + 1 })
    cells.set(leader.code, {
      className: lineStyle(leader.line).fill,
      labelClass: onSwatch(leader.line) === 'text-white' ? 'fill-white' : 'fill-black',
      label: `${countyName(leader.code)}: ${leader.name}, ${leader.figure}`,
      link: leader.link,
    })
  }
  const legend = [...seen]
    .sort((a, b) => b[1].counties - a[1].counties || a[0].localeCompare(b[0], 'ro'))
    .map(([name, entry]) => ({ swatch: lineStyle(entry.line).swatch, text: `${name} · ${countiesText(entry.counties)}` }))
  return {
    cells,
    legend: [...legend, ...(['tie', 'undetermined'] as const).flatMap((status) =>
      counts[status] ? [{ swatch: statusStyle[status][1], text: `${statusLabel[status]} · ${countiesText(counts[status])}` }] : [],
    )],
    columns,
    rows: byName(leaders).map((leader) => ({ key: leader.code, name: countyName(leader.code), cells: ['status' in leader ? statusLabel[leader.status] : leader.name, leader.figure] })),
  }
}

/** A known defect behind a figure, said after it. */
const defect = (suspect: boolean) => (suspect ? ` · ${t`defect cunoscut`}` : '')

/** Mayoralties: the line with the most mayors in each county (Bucharest counts its sector mayors). */
export function mayorsMap(counties: readonly CountyMandates[]): FrontMap {
  const leaders = counties.flatMap((county): Leader[] => {
    const leader = leaderOf(county.mayors)
    if (leader === null) return []
    const link = localityLink(county.code, { dupa: 'primarii', pereche: DEFAULT_MAYORALTY_PAIR })
    if (typeof leader === 'string') return [{ code: county.code, link, status: leader, figure: '' }]
    const mayors = plural(leader.value, { one: '# primar', few: '# primari', other: '# de primari' })
    return [{ code: county.code, link, name: lineLabel(leader.line), line: leader.line, figure: `${mayors}${defect(leader.suspect)}` }]
  })
  return leadersMap(leaders, [t`Județ`, t`Cele mai multe primării`, t`Primari`])
}

/**
 * The president's runoff: who had the most votes in each county, and their share there. A candidate is named by
 * the party or their printed ballot name. A county the read serves one candidate for is left out: its race is not established.
 */
export function presidentMap(counties: readonly PresidentCounty[], pct: (share: number) => string): FrontMap {
  const leaders = counties.flatMap((county): Leader[] => {
    if (county.second === null) return []
    const figure = county.first.share === null ? '—' : shareLabel(pct(county.first.share), county.first.reportedBasis ? 'reported' : 'published')
    if (county.tied) return [{ code: county.code, status: 'tie', figure }]
    const name = county.first.label
    const position = county.first.mapPosition
    const link = position ? localityLink(county.code, { dupa: 'putere', alegere: 'p2025b', candidat: position === 1 ? undefined : position }) : undefined
    return [{ code: county.code, name, line: county.first.line, figure, link }]
  })
  return leadersMap(leaders, [t`Județ`, t`Cele mai multe voturi`, t`Pondere`])
}

/** A party election by county: the line with the most votes in each, and its share there. */
export function linesMap(counties: readonly PlaceLines[], pct: (share: number) => string): FrontMap {
  const leaders = counties.flatMap((county): Leader[] => {
    const leader = leaderOf(county.votes)
    if (leader === null || county.whole <= 0) return []
    if (typeof leader === 'string') return [{ code: county.code, status: leader, figure: '' }]
    const share = rowShare(leader, county.whole)
    if (share === null) return []
    return [{ code: county.code, name: lineLabel(leader.line), line: leader.line, figure: `${shareLabel(pct(share.value), share.basis)}${defect(leader.suspect)}` }]
  })
  return leadersMap(leaders, [t`Județ`, t`Cele mai multe voturi`, t`Pondere`])
}

/** Turnout by county, in five equal steps between the lowest and the highest served rate. */
export function turnoutMap(rates: readonly { readonly code: string; readonly rate: number }[], pct: (share: number) => string): FrontMap {
  const edges = equalSteps(rates.map((row) => row.rate))
  const cells = new Map(rates.map((row) => [row.code, { className: SHADES[shadeOf(row.rate, edges)] ?? SHADES[0], label: `${countyName(row.code)}: ${pct(row.rate)}` }] as const))
  const lo = Math.min(...rates.map((row) => row.rate))
  const hi = Math.max(...rates.map((row) => row.rate))
  const bounds = [lo, ...edges, hi]
  return {
    cells,
    legend: rates.length ? SHADE_SWATCHES.map((swatch, index) => ({ swatch, text: `${pct(bounds[index] ?? lo)}–${pct(bounds[index + 1] ?? hi)}` })) : [],
    columns: [t`Județ`, t`Prezență`],
    rows: byName(rates).map((row) => ({ key: row.code, name: countyName(row.code), cells: [pct(row.rate)] })),
  }
}
