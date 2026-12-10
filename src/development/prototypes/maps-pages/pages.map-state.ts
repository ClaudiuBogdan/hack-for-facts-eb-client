import type { MapSummary, MapVisibility } from './pages.model'

/** The map editor's sketch state: what the panel edits, in the shape the screens need (not the real `mapState`). */

export type ViewKind = 'map' | 'table' | 'analytics'
export type Boundaries = 'UAT' | 'County'
export type SeriesKind = 'budget' | 'dataset' | 'ins'

export interface EditorSeries {
  readonly id: string
  readonly title: string
  readonly kind: SeriesKind
  readonly unit: string
  readonly enabled: boolean
}

export interface EditorGroup {
  readonly id: string
  readonly title: string
  readonly groups: number
  readonly uats: number
}

/** A colour scale for the series on the map (today's „Intervale” presets). */
export interface EditorScale {
  readonly id: string
  readonly title: string
  readonly colors: readonly string[]
}

/** A value filter (today's rules): the sentence it reads as and whether it is on. */
export interface EditorFilter {
  readonly id: string
  readonly text: string
  readonly enabled: boolean
}

export interface EditorState {
  readonly title: string
  readonly description: string
  readonly visibility: MapVisibility
  readonly boundaries: Boundaries
  readonly countyLines: boolean
  readonly activeSeriesId: string | null
  readonly series: readonly EditorSeries[]
  readonly groups: readonly EditorGroup[]
  readonly activeGroupId: string | null
  readonly scales: readonly EditorScale[]
  readonly activeScaleId: string | null
  readonly filters: readonly EditorFilter[]
}

export const KIND_NAMES: Readonly<Record<SeriesKind, string>> = {
  budget: 'Execuție bugetară',
  dataset: 'Serie de date',
  ins: 'Statistică INS',
}

const YELLOW_RED = ['#fff7bc', '#fec44f', '#fe9929', '#ec7014', '#d7301f']
const BLUES = ['#deebf7', '#9ecae1', '#3182bd']

export function initialState(map: MapSummary, fresh: boolean): EditorState {
  const busy = map.id === 'm-metro'
  const hasSeries = map.seriesIds.length > 0 || busy
  return {
    title: map.title,
    description: fresh ? '' : 'Plăți pe locuitor, pe UAT; zonele metropolitane ca grupuri.',
    visibility: map.state,
    boundaries: 'UAT',
    countyLines: true,
    activeSeriesId: hasSeries ? 'e-plati' : null,
    series: hasSeries
      ? [
          { id: 'e-plati', title: 'Cheltuieli pe zonă metropolitană', kind: 'budget', unit: 'lei/locuitor', enabled: true },
          { id: 'e-biblioteci', title: 'Biblioteci publice la 10.000 de locuitori', kind: 'dataset', unit: 'biblioteci', enabled: true },
          { id: 'e-populatie', title: 'Populația rezidentă, 2024', kind: 'ins', unit: 'persoane', enabled: false },
        ]
      : [],
    groups: busy
      ? [
          { id: 'g-metro', title: 'Zone metropolitane', groups: 4, uats: 17 },
          { id: 'g-departe', title: 'Orașe depărtate', groups: 2, uats: 4 },
        ]
      : [],
    activeGroupId: busy ? 'g-metro' : null,
    scales: hasSeries
      ? [
          { id: 'c-gradient', title: 'Gradient cheltuieli', colors: YELLOW_RED },
          ...(busy ? [{ id: 'c-praguri', title: 'Praguri proprii', colors: BLUES }] : []),
        ]
      : [],
    activeScaleId: hasSeries ? 'c-gradient' : null,
    filters: busy ? [{ id: 'f-pop', text: 'Populația rezidentă: peste 5.000', enabled: true }] : [],
  }
}

export function countChanges(current: EditorState, saved: EditorState): number {
  return (Object.keys(current) as Array<keyof EditorState>).filter((key) => JSON.stringify(current[key]) !== JSON.stringify(saved[key])).length
}
