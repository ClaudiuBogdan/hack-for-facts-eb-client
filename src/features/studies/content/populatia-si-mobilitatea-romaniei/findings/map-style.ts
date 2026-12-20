import { PLACE_GROUPS, type GroupKey } from './d01.data'
import { FRAME_GRID } from './d01.morph.frame'

/**
 * The light half of finding 1's morph map: what the server can draw before the
 * 3,181 dots arrive (the country's outline and the largest cities' names), the
 * inks, the group ranges and the radius rule. Every count comes from the PS.*
 * claims; the dots module is checked against them when it loads.
 */

export type MapState = 'places' | 'people'

export const GRID = FRAME_GRID

/** The equal dot's radius, in grid units (the grid is 4,000 wide). */
export const DOT = 15

interface GroupCounts {
  readonly units: number
  readonly residents: number
  readonly allUnits: number
  readonly allResidents: number
}

function counts(key: GroupKey): GroupCounts {
  const group = PLACE_GROUPS.find((candidate) => candidate.key === key)
  const units = group?.units
  const residents = group?.residents
  if (
    units?.numerator === undefined ||
    units.denominator === undefined ||
    residents?.numerator === undefined ||
    residents.denominator === undefined
  ) {
    throw new Error(`Group ${key} has no counts`)
  }
  return { units: units.numerator, residents: residents.numerator, allUnits: units.denominator, allResidents: residents.denominator }
}

const TOP = counts('top')
const MIDDLE = counts('middle')
const SMALL = counts('small')

export interface GroupRange {
  readonly key: GroupKey
  readonly start: number
  readonly end: number
  readonly residents: number
}

/** Ranks are most populous first, so each group is a range of ranks: the 204, the next 476, the last 2,501. */
export const GROUP_RANGES: readonly GroupRange[] = [
  { key: 'top', start: 0, end: TOP.units, residents: TOP.residents },
  { key: 'middle', start: TOP.units, end: TOP.units + MIDDLE.units, residents: MIDDLE.residents },
  { key: 'small', start: TOP.units + MIDDLE.units, end: TOP.units + MIDDLE.units + SMALL.units, residents: SMALL.residents },
]

/** Sized by residents, the circles spend the same ink as the equal dots: area in proportion to the share of people. */
export function peopleRadius(residents: number): number {
  return Math.sqrt((residents / TOP.allResidents) * TOP.allUnits * DOT * DOT)
}

/** A theme token, optionally see-through; the canvas resolves it at paint time, so the theme follows. */
export interface Ink {
  readonly token: string
  readonly alpha?: number
}

export function cssColor(ink: Ink): string {
  return `hsl(var(--${ink.token}) / ${ink.alpha ?? 1})`
}

export const MAP_INKS = {
  groups: {
    top: { token: 'choropleth-5' },
    middle: { token: 'choropleth-3' },
    small: { token: 'chart-3' },
  } satisfies Record<GroupKey, Ink>,
  /** The country's edge, firm; over everything. */
  outline: { token: 'foreground', alpha: 0.55 } satisfies Ink,
  /** The county lines, quiet; after the 204 largest circles, under everything smaller. */
  counties: { token: 'foreground', alpha: 0.2 } satisfies Ink,
  /** The thin gap that keeps touching circles apart. */
  edge: { token: 'background' } satisfies Ink,
  /** Opacity of the groups not chosen in the picker. */
  dim: 0.1,
}

/** Line widths in CSS pixels. */
export const LINE_WIDTH = { outline: 1.25, counties: 0.75, edge: 0.6 } as const

/** The box's shape, fixed before anything loads, so nothing below it moves. */
export const MAP_ASPECT = `${GRID.width} / ${GRID.height}`
