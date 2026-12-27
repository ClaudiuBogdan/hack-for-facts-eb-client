import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import type { Feature, FeatureCollection, GeoJsonObject, Geometry, Position } from 'geojson'
import { Minus, Plus } from 'lucide-react'
import { Analytics } from '@/lib/analytics'
import type { InteractiveMapProps } from './InteractiveMap'
import {
  COUNTY_BOUNDARY_STYLE,
  DEFAULT_FEATURE_STYLE,
  DEFAULT_MAX_ZOOM,
  DEFAULT_MIN_ZOOM,
  GROUP_BOUNDARY_STYLE,
  HIGHLIGHT_FEATURE_STYLE,
  SELECTED_GROUP_BOUNDARY_STYLE,
} from './constants'
import type { UatFeature } from './interfaces'
import { resolveCssColorValue, shouldIgnoreViewportPropEcho } from './interactive-map-data'
import type { InteractiveMapFeatureStyle } from './map-types'
import { buildHeatmapDataMap, createTooltipContent, getStyleForFeature } from './utils'

/**
 * The interactive map in a browser without WebGL 2, which MapLibre cannot draw in: the same places and colours on a
 * 2D canvas, with the details under the pointer, the click, a drag and the zoom buttons. It leaves out roads, the
 * population grid, the labels and the drawing of groups.
 */

interface View {
  readonly lat: number
  readonly lng: number
  readonly zoom: number
}
interface Camera {
  readonly view: View
  /** Where the page itself put the map: the reader's way back, and the zoom up to which a finger scrolls the page. */
  readonly opening: View
}
interface Size {
  readonly width: number
  readonly height: number
}
interface Shape {
  readonly feature: Feature<Geometry, unknown>
  readonly path: Path2D
  readonly box: readonly [number, number, number, number]
}
interface Drawn {
  readonly shape: Shape
  readonly style: InteractiveMapFeatureStyle
  /** Thinner over the whole country, as the WebGL map draws the ~3,200 places. */
  readonly thinned?: boolean
}

const DRAG_FROM_PX = { mouse: 4, finger: 10 }

const sameView = (a: View, b: View) => shouldIgnoreViewportPropEcho(a, a.zoom, b, b.zoom)
/** The camera of the last map taken away: a page that reads other figures builds its map again, at the reader's view. */
let lastCamera: Camera | null = null

// Web Mercator, as MapLibre: the world is 512 × 2^zoom pixels wide. Paths are in pixels at zoom 6, counted from the
// middle of Romania, so that they keep their precision (a Path2D holds 32-bit numbers).
const PATH_ZOOM = 6
const PATH_WORLD = 512 * 2 ** PATH_ZOOM
const mercator = ([lng, lat]: Position) => [((lng + 180) / 360) * PATH_WORLD, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * PATH_WORLD] as const
const ORIGIN = mercator([25, 46])
const project = (position: Position) => {
  const [x, y] = mercator(position)
  return [x - ORIGIN[0], y - ORIGIN[1]] as const
}
const unproject = (x: number, y: number) => ({
  lng: ((x + ORIGIN[0]) / PATH_WORLD) * 360 - 180,
  lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + ORIGIN[1])) / PATH_WORLD))) * 180) / Math.PI,
})
const scaleOf = (view: View) => 2 ** (view.zoom - PATH_ZOOM)

/** The place `x`, `y` pixels from the middle of the map, in path units. */
function pathPoint(view: View, x: number, y: number) {
  const [cx, cy] = project([view.lng, view.lat])
  return [cx + x / scaleOf(view), cy + y / scaleOf(view)] as const
}

function linesOf(coordinates: unknown): Position[][] {
  const list = coordinates as readonly unknown[]
  const first = list[0] as readonly unknown[] | undefined
  if (!first) return []
  return typeof first[0] === 'number' ? [list as Position[]] : list.flatMap(linesOf)
}

function shapesOf(data: GeoJsonObject | null | undefined): readonly Shape[] {
  return ((data as FeatureCollection | null | undefined)?.features ?? []).flatMap((feature) => {
    if (!feature.geometry || !('coordinates' in feature.geometry)) return []
    const path = new Path2D()
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const line of linesOf(feature.geometry.coordinates)) {
      line.forEach((position, index) => {
        const [x, y] = project(position)
        if (index === 0) path.moveTo(x, y)
        else path.lineTo(x, y)
        box[0] = Math.min(box[0], x)
        box[1] = Math.min(box[1], y)
        box[2] = Math.max(box[2], x)
        box[3] = Math.max(box[3], y)
      })
      if (feature.geometry.type.endsWith('Polygon')) path.closePath()
    }
    return [{ feature, path, box }]
  })
}

const outlines = (data: GeoJsonObject | null | undefined, style: InteractiveMapFeatureStyle): readonly Drawn[] => shapesOf(data).map((shape) => ({ shape, style }))

function draw({
  canvas,
  size,
  view,
  items,
  thin = 1,
}: {
  readonly canvas: HTMLCanvasElement | null
  readonly size: Size
  readonly view: View
  readonly items: readonly Drawn[]
  readonly thin?: number
}) {
  const context = canvas?.getContext('2d')
  if (!canvas || !context || size.width === 0) return
  const density = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(size.width * density)
  canvas.height = Math.round(size.height * density)
  const scale = scaleOf(view) * density
  const [left, top] = pathPoint(view, -size.width / 2, -size.height / 2)
  const [right, bottom] = pathPoint(view, size.width / 2, size.height / 2)
  context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale)
  for (const { shape, style, thinned } of items) {
    if (shape.box[0] > right || shape.box[2] < left || shape.box[1] > bottom || shape.box[3] < top) continue
    if (style.fillColor && style.fillOpacity !== 0) {
      context.globalAlpha = style.fillOpacity ?? 1
      context.fillStyle = style.fillColor
      context.fill(shape.path, 'evenodd')
    }
    if (style.color && style.weight) {
      const dash = typeof style.dashArray === 'string' ? style.dashArray.split(/[\s,]+/u).map(Number) : (style.dashArray ?? [])
      context.globalAlpha = style.opacity ?? 1
      context.strokeStyle = style.color
      context.lineWidth = (style.weight * (thinned ? thin : 1) * density) / scale
      context.setLineDash(dash.map((length) => (length * density) / scale))
      context.stroke(shape.path)
    }
  }
}

function ZoomButton({ label, disabled, onClick, children }: { readonly label: string; readonly disabled: boolean; readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 place-items-center bg-white text-black hover:bg-neutral-100 disabled:opacity-40"
    >
      {children}
    </button>
  )
}

type CanvasMapProps = Omit<InteractiveMapProps, 'center' | 'maxBounds'> & {
  readonly center: { readonly lat: number; readonly lng: number }
  /** West-south and east-north, as MapLibre takes them. */
  readonly maxBounds?: readonly [readonly [number, number], readonly [number, number]]
}

export function CanvasMap({
  geoJsonData,
  countyBoundaryGeoJsonData,
  groupingBoundaryGeoJsonData,
  selectedGroupingBoundaryGeoJsonData,
  heatmapData,
  getFeatureStyle,
  highlightedFeatureId,
  alwaysResolveFeatureStyle = false,
  mapViewType,
  filters,
  getTooltipContent,
  onFeatureClick,
  onBackgroundClick,
  onViewChange,
  sourceAttribution,
  mapHeight = '100vh',
  center,
  zoom = PATH_ZOOM,
  minZoom = DEFAULT_MIN_ZOOM,
  maxZoom = DEFAULT_MAX_ZOOM,
  maxBounds,
}: CanvasMapProps) {
  const frame = useRef<HTMLDivElement>(null)
  const layers = useRef<HTMLDivElement>(null)
  const places = useRef<HTMLCanvasElement>(null)
  const pointed = useRef<HTMLCanvasElement>(null)
  const details = useRef<HTMLDivElement>(null)
  const press = useRef<{ readonly pointer: number; readonly x: number; readonly y: number; moved: boolean } | null>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [{ view, opening }, setCamera] = useState<Camera>(() => {
    const asked = { lat: center.lat, lng: center.lng, zoom }
    return lastCamera && sameView(lastCamera.view, asked) ? lastCamera : { view: asked, opening: asked }
  })
  const [hover, setHover] = useState<{ readonly shape: Shape; readonly x: number; readonly y: number } | null>(null)

  // A new `center` with the same numbers still counts: the page asks for that place again.
  useEffect(() => {
    const asked = { lat: center.lat, lng: center.lng, zoom }
    setCamera((previous) => (sameView(previous.view, asked) ? previous : { view: asked, opening: asked }))
  }, [center, zoom])
  useEffect(
    () => () => {
      lastCamera = { view, opening }
    },
    [view, opening],
  )
  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return undefined
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const shapes = useMemo(() => shapesOf(geoJsonData), [geoJsonData])
  const drawn = useMemo(() => {
    const heatmapDataMap = buildHeatmapDataMap(heatmapData)
    return shapes.map((shape) => {
      const style = { ...DEFAULT_FEATURE_STYLE, ...getStyleForFeature(shape.feature, { heatmapDataMap, getFeatureStyle, highlightedFeatureId, alwaysResolveFeatureStyle }) }
      // A canvas takes no CSS variables.
      return { shape, style: { ...style, fillColor: resolveCssColorValue(style.fillColor, '#f0f0f0'), color: resolveCssColorValue(style.color, '#cccccc') }, thinned: true }
    })
  }, [shapes, heatmapData, getFeatureStyle, highlightedFeatureId, alwaysResolveFeatureStyle])
  const lines = useMemo(
    () => [
      ...outlines(countyBoundaryGeoJsonData, COUNTY_BOUNDARY_STYLE),
      ...outlines(groupingBoundaryGeoJsonData, GROUP_BOUNDARY_STYLE),
      ...outlines(selectedGroupingBoundaryGeoJsonData, SELECTED_GROUP_BOUNDARY_STYLE),
    ],
    [countyBoundaryGeoJsonData, groupingBoundaryGeoJsonData, selectedGroupingBoundaryGeoJsonData],
  )

  useLayoutEffect(() => {
    const thin = mapViewType === 'UAT' ? Math.min(1, Math.max(0.25, (view.zoom - 5) / 4)) : 1
    draw({ canvas: places.current, size, view, items: [...drawn, ...lines], thin })
    if (layers.current) layers.current.style.transform = ''
  }, [size, view, drawn, lines, mapViewType])
  const hovered = hover?.shape
  useLayoutEffect(() => {
    draw({ canvas: pointed.current, size, view, items: hovered ? [{ shape: hovered, style: { ...HIGHLIGHT_FEATURE_STYLE, fillOpacity: 0 } }] : [] })
  }, [size, view, hovered])

  // Beside the pointer, towards the middle of the map: its edge would cut the details off, and the legend cover them.
  useLayoutEffect(() => {
    if (!hover || !details.current) return
    const { offsetWidth, offsetHeight, style } = details.current
    const left = hover.x > size.width / 2 ? hover.x - offsetWidth - 12 : hover.x + 12
    const top = hover.y > size.height / 2 ? hover.y - offsetHeight - 12 : hover.y + 12
    style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, Math.min(top, size.height - offsetHeight - 4))}px)`
  }, [hover, size])

  const at = (event: PointerEvent) => {
    const { left, top } = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - left, y: event.clientY - top }
  }
  const placeAt = ({ x, y }: { readonly x: number; readonly y: number }) => {
    const context = places.current?.getContext('2d')
    if (!context) return undefined
    const [px, py] = pathPoint(view, x - size.width / 2, y - size.height / 2)
    context.setTransform(1, 0, 0, 1, 0, 0)
    return drawn.find(
      ({ shape: { box, path }, style }) =>
        style.interactive !== false && px >= box[0] && px <= box[2] && py >= box[1] && py <= box[3] && context.isPointInPath(path, px, py, 'evenodd'),
    )?.shape
  }
  // Zooms are decimals: 8.3 - 1 is a hair over 7.3.
  const zoomsOutToOpening = view.zoom > opening.zoom && view.zoom - opening.zoom < 1.01
  const moveTo = (next: View) => {
    const [[west, south], [east, north]] = maxBounds ?? [
      [-180, -85],
      [180, 85],
    ]
    const kept = { lat: Math.min(north, Math.max(south, next.lat)), lng: Math.min(east, Math.max(west, next.lng)), zoom: Math.min(maxZoom, Math.max(minZoom, next.zoom)) }
    setHover(null)
    setCamera((previous) => ({ ...previous, view: kept }))
    onViewChange?.([kept.lat, kept.lng], kept.zoom)
  }

  const onPointerDown = (event: PointerEvent) => {
    // A second finger pinches, which this map does not follow: the first one lets go of it.
    if (press.current) return letGo()
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    press.current = { pointer: event.pointerId, ...at(event), moved: false }
  }
  const onPointerMove = (event: PointerEvent) => {
    const point = at(event)
    const pressed = press.current
    if (!pressed) {
      if (event.pointerType !== 'mouse') return
      const shape = placeAt(point)
      setHover(shape ? { shape, ...point } : null)
      return
    }
    if (event.pointerId !== pressed.pointer) return
    const [dx, dy] = [point.x - pressed.x, point.y - pressed.y]
    if (!pressed.moved && Math.hypot(dx, dy) < DRAG_FROM_PX[event.pointerType === 'mouse' ? 'mouse' : 'finger']) return
    pressed.moved = true
    setHover(null)
    // The drawn map follows the pointer; it is drawn again once, where the drag ends.
    if (layers.current) layers.current.style.transform = `translate(${dx}px, ${dy}px)`
  }
  const onPointerUp = (event: PointerEvent) => {
    const pressed = press.current
    if (!pressed || event.pointerId !== pressed.pointer) return
    press.current = null
    const point = at(event)
    if (pressed.moved) {
      moveTo({ ...unproject(...pathPoint(view, pressed.x - point.x, pressed.y - point.y)), zoom: view.zoom })
      return
    }
    const place = placeAt(point)
    if (!place) {
      onBackgroundClick?.()
      return
    }
    const { properties } = place.feature as UatFeature
    Analytics.capture(Analytics.EVENTS.MapFeatureClicked, { map_view_type: mapViewType, feature_id: properties.natcode ?? properties.mnemonic ?? properties.id })
    onFeatureClick(properties, {
      latlng: unproject(...pathPoint(view, point.x - size.width / 2, point.y - size.height / 2)),
      containerPoint: point,
      originalEvent: event.nativeEvent,
      target: event.currentTarget,
    })
  }
  const letGo = () => {
    press.current = null
    if (layers.current) layers.current.style.transform = ''
  }

  const properties = (hovered?.feature as UatFeature | undefined)?.properties
  // Both builders escape what they read, as for the WebGL map's popup.
  const tooltip = properties
    ? (getTooltipContent?.({ properties, heatmapData, mapViewType, filters }) ?? createTooltipContent(properties, heatmapData, mapViewType, filters))
    : null

  return (
    <div ref={frame} data-testid="leaflet-map" data-map-interaction-root="true" className="relative z-0 isolate overflow-hidden" style={{ height: mapHeight, width: '100%' }}>
      <div ref={layers} className="absolute inset-0">
        <canvas ref={places} aria-hidden="true" className="absolute inset-0 size-full" />
        <canvas ref={pointed} aria-hidden="true" className="absolute inset-0 size-full" />
      </div>
      <div
        role="img"
        aria-label={t`Hartă`}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        // Zoomed in, one finger moves the map; before that, it scrolls the page.
        style={{ touchAction: view.zoom > opening.zoom ? 'none' : 'pan-y' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={letGo}
        onPointerLeave={() => setHover(null)}
      />
      <div className="absolute top-2.5 left-2.5 grid divide-y overflow-hidden rounded border shadow-sm">
        <ZoomButton label={t`Apropie`} disabled={view.zoom >= maxZoom} onClick={() => moveTo({ ...view, zoom: view.zoom + 1 })}>
          <Plus className="size-4" aria-hidden="true" />
        </ZoomButton>
        <ZoomButton label={t`Depărtează`} disabled={view.zoom <= minZoom} onClick={() => moveTo(zoomsOutToOpening ? opening : { ...view, zoom: view.zoom - 1 })}>
          <Minus className="size-4" aria-hidden="true" />
        </ZoomButton>
      </div>
      {sourceAttribution ? (
        <a href={sourceAttribution.href} target="_blank" rel="noopener noreferrer" className="absolute right-0 bottom-0 bg-white/80 px-1 text-[11px] text-black/75">
          {sourceAttribution.label}
        </a>
      ) : null}
      {hover && tooltip ? (
        <div
          ref={details}
          className="pointer-events-none absolute top-0 left-0 z-10 max-w-[360px] rounded bg-white p-2 text-black shadow-md"
          dangerouslySetInnerHTML={{ __html: tooltip }}
        />
      ) : null}
    </div>
  )
}
