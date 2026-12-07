import type { ExpressionSpecification } from 'maplibre-gl'
import type { UatFeature } from '@/components/maps/interfaces'

/**
 * Pure parts of the lean MapLibre variant (B): the fill paint built from the
 * same per-UAT styles the public view hands `InteractiveMap`, and the camera
 * that fits a bounding box in a frame, shared by both variants so they start
 * on the same view.
 */

export interface FillStyle {
  readonly fillColor?: string
  readonly fillOpacity?: number
}

export interface NoDataPaint {
  readonly color: string
  readonly opacity: number
}

export interface FillPaint {
  readonly color: ExpressionSpecification | string
  readonly opacity: ExpressionSpecification | number
}

const CODE: ExpressionSpecification = ['to-string', ['get', 'natcode']]

/** Each UAT's style by its SIRUTA code; features without a code are left to the no-data arm. */
export function collectFeatureStyles({
  features,
  styleOf,
}: {
  readonly features: readonly UatFeature[]
  readonly styleOf: (feature: UatFeature) => FillStyle
}): ReadonlyMap<string, FillStyle> {
  const styles = new Map<string, FillStyle>()
  for (const feature of features) {
    const code = String(feature?.properties?.natcode ?? '').trim()
    if (code.length > 0) styles.set(code, styleOf(feature))
  }
  return styles
}

function matchBy<T extends string | number>(byValue: ReadonlyMap<T, string[]>, fallback: T): ExpressionSpecification | T {
  if (byValue.size === 0) return fallback
  const arms = [...byValue.entries()].flatMap(([value, codes]) => [codes, value])
  return ['match', CODE, ...arms, fallback] as unknown as ExpressionSpecification
}

/**
 * `fill-color` and `fill-opacity` as `match` expressions on the SIRUTA code,
 * one arm per distinct colour (or opacity). Anything without a colour — a UAT
 * the styles do not know, or a style with no fill — falls to the no-data arm,
 * never to a class.
 */
export function buildFillPaint({ styles, noData }: { readonly styles: ReadonlyMap<string, FillStyle>; readonly noData: NoDataPaint }): FillPaint {
  const byColor = new Map<string, string[]>()
  const byOpacity = new Map<number, string[]>()
  for (const [code, style] of styles) {
    if (!style.fillColor) continue
    const codes = byColor.get(style.fillColor)
    if (codes) codes.push(code)
    else byColor.set(style.fillColor, [code])
    const opacity = style.fillOpacity ?? noData.opacity
    if (opacity === noData.opacity) continue
    const sameOpacity = byOpacity.get(opacity)
    if (sameOpacity) sameOpacity.push(code)
    else byOpacity.set(opacity, [code])
  }
  return { color: matchBy(byColor, noData.color), opacity: matchBy(byOpacity, noData.opacity) }
}

export type LngLatBounds = readonly [readonly [number, number], readonly [number, number]]

export interface FitCamera {
  readonly center: { readonly lng: number; readonly lat: number }
  readonly zoom: number
}

/** MapLibre's world is 512 px wide at zoom 0. */
const WORLD_PX = 512

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
const latitudeOf = (y: number) => (360 / Math.PI) * Math.atan(Math.exp(y)) - 90

/**
 * The centre and zoom at which `bounds` just fits a `width` × `height` frame,
 * without padding or bearing: what MapLibre's `bounds` option does at
 * creation, computed ahead so `InteractiveMap` (which takes a centre and a
 * zoom) can start on the same view.
 */
export function fitBoundsCamera({ bounds, width, height }: { readonly bounds: LngLatBounds; readonly width: number; readonly height: number }): FitCamera {
  const [[west, south], [east, north]] = bounds
  const ySouth = mercatorY(south)
  const yNorth = mercatorY(north)
  const spanX = (east - west) / 360
  const spanY = (yNorth - ySouth) / (2 * Math.PI)
  const zoom = Math.log2(Math.min(width / (WORLD_PX * spanX), height / (WORLD_PX * spanY)))
  return { center: { lng: (west + east) / 2, lat: latitudeOf((ySouth + yNorth) / 2) }, zoom }
}
