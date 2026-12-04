import asset from '@/features/statistics/data/uat-map-geometry.json'

export type UatKind = 'comuna' | 'oras' | 'municipiu' | 'resedinta' | 'capitala'

export interface UatMapGeometry {
  /** The GeoJSON the shapes come from. */
  readonly source: string
  /** The grid: the `viewBox` is `0 0 width height`, integer units. */
  readonly width: number
  readonly height: number
  readonly siruta: readonly string[]
  readonly name: readonly string[]
  /** The county code (`CJ`, `B`). */
  readonly county: readonly string[]
  readonly kind: readonly UatKind[]
  /** One SVG path per UAT: an absolute move, then relative lines. */
  readonly paths: readonly string[]
  /** Per UAT, flat: the label point (the point farthest from the edges) and that distance — x, y, room. */
  readonly labels: readonly number[]
  /** Per county code, the bounding box on the grid: x0, y0, x1, y1. */
  readonly counties: Readonly<Record<string, readonly [number, number, number, number]>>
  /** The borders between counties, as open lines. */
  readonly countyBorders: string
  /** The country's outline. */
  readonly outline: string
}

/** Import this module dynamically when a view needs the ANCPI shapes (geo-spatial.org, OGL-ROU 1.0).
 * The generated geometry folds the six București sectors into one municipality. */
export const UAT_MAP_GEOMETRY = asset as unknown as UatMapGeometry
