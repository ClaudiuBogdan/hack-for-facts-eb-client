import { useEffect, useMemo, useRef, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { FeatureCollection, GeoJsonObject, Point } from 'geojson'
import { t } from '@lingui/core/macro'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { resolveUatDisplayTitle } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-uat-properties'
import type { UatFeature, UatProperties } from '@/components/maps/interfaces'
import { MAPLIBRE_GLYPHS_URL, resolveSelfHostedGlyphPath } from '@/components/maps/map-glyphs'
import { useGroupWorkspaceBoundaryGeoJsonData } from '@/features/advanced-map-analytics/components/map-analytics-group-boundary-hooks'
import { adaptMapBoundaryData } from '@/features/advanced-map-analytics/map-boundary-data'
import { MAP_ANALYTICS_MIN_ZOOM } from '@/features/advanced-map-analytics/map-viewport-utils'
import { useMapLabelPoints } from '@/features/landing/hooks/use-budget-map-data'
import { ROMANIA_BOUNDS, UAT_LABEL_ZOOM, uatLabelPoints, mapAttribution, mapLocale, readTheme, type MapWords } from '@/features/landing/lib/budget-map-style'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { quietImport } from '@/lib/chunk-recovery'
import { createLogger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import { isActiveSeriesRefused, modelColouringGroupWorkspace, type MapViewerModel } from '../model/map-viewer-model'
import { collapseNewCompactAttribution } from './map-viewer-attribution'
import { fitPaddingKey, refitFittedView, shouldRefitToPadding, type FitPadding } from './map-viewer-fit'
import { connectMapViewerZoom, isWholeCountryCamera, type MapViewerZoomHandle } from './map-viewer-zoom'
import { loadViewerMapLibre, supportsWebGl2 } from './map-viewer-warmup'
import { onceUntilRejected } from './map-viewer-once'
import {
  DEFAULT_MAP_VIEWER_DISPLAY,
  layerVisibility,
  type MapViewerDisplay,
  MAP_VIEWER_LAYER,
  MAP_VIEWER_SOURCE,
  createGroupCentres,
  createLabelWriter,
  savedMapLayers,
  overlayInsertBefore,
  viewportOfCamera,
  buildFillPaint,
  buildGroupFocusFilter,
  buildGroupOutlineFilter,
  buildMapHover,
  buildRenderKeys,
  countyLabelPoints,
  groupLabelOf,
  groupLabelPoints,
  labelPointOf,
  mapFrameSize,
  mapViewerLayers,
  noDataColorOf,
  noDataTextOf,
  PADDED_ROMANIA_BOUNDS,
  resolveClickTarget,
  resolveStartCamera,
  selectionScopeKey,
  shouldApplyStartView,
  shouldDropSelection,
  showsTooltipOnClick,
  startViewKey,
  themePaint,
  type MapViewerHover,
  type MapViewerStartView,
  type MapViewerTarget,
} from './map-viewer-layers'

export type { MapViewerTarget }

/**
 * The viewer's map: the model drawn on a lean MapLibre map modelled on the `/map` engine
 * (`landing/components/budget-map/map-engine.ts`), as the engine comparison ruled (variant B).
 *
 * - Layers: the UAT fills from one `match` expression (no-data colour for anything without a value), county borders,
 *   the active group set's outlines (on a halo) and names, the hovered or selected unit's outline, county names, and
 *   the hovered or selected unit's name.
 * - Server and hydration render the frame alone, at `height` (or, with `fitWidth`, at its width's share of it), so
 *   nothing moves when the map arrives. The public route warms MapLibre alongside the boundaries in the browser.
 *   The map is built once the shapes are in, so its first
 *   `idle` is a drawn map. Model changes reach it through `setPaintProperty`, `setFilter` and `setData`.
 * - The map starts in parallel with the values. Until the model is ready the units wear a faint loading wash (never
 *   the no-data colour), there is no hover and no selection, and a small "Loading data…" sits on the frame, except
 *   for an unavailable series, whose message is the page's; an unavailable or failed model draws no fills and leaves
 *   its message to the page. A start view or a minimum zoom that arrives later is applied once the model is ready,
 *   unless the reader has already moved the map.
 * - Mouse: hover shows the value, a click selects. Touch: a tap selects, and shows the value too unless `tapTooltip` is
 *   off (a page, where the details sheet shows it); on the whole country one
 *   finger scrolls the page and two move the map, zoomed in one finger pans (the `/map` rule).
 * - The selection is the parent's when it passes `selected`, else the map's own. A click on empty ground, or a change
 *   of group set, view type or series, or the model leaving ready, clears it and reports `null`; the hover goes too.
 * - Marks for the measuring script: `viewer:map-mounted` and `viewer:map-first-idle`; the frame then carries
 *   `data-first-idle="true"`.
 */

export interface MapViewerMapProps {
  readonly model: MapViewerModel
  /** The frame's height; with `fitWidth`, its most. */
  readonly height: number
  /** The height follows the width (`mapFrameSize`): the page's map. */
  readonly fitWidth?: boolean
  /** The frame fills its parent's height (the full-bleed page); `height` is then unused but by the table. */
  readonly fill?: boolean
  /**
   * The fitted view's padding (`desktopFitPadding` from `md`, `phoneFitPadding` below). New padding refits
   * a fitted start view until the reader moves the map (`shouldRefitToPadding`); it never pans on its own after that.
   */
  readonly fitPadding?: FitPadding
  /** Group outlines and labels shown or hidden (`layerVisibility`); all shown when left out. */
  readonly display?: MapViewerDisplay
  readonly startView?: MapViewerStartView
  /** Called when a move the reader made ends (never for the map's own fits and jumps): the centre `[lat, lng]`, the zoom. */
  readonly onViewportChange?: (viewport: { readonly center: [number, number]; readonly zoom: number }) => void
  /** The selection when the parent keeps it (the details beside the map); left out, the map keeps its own. */
  readonly selected?: MapViewerTarget | null
  readonly onSelect?: (target: MapViewerTarget | null) => void
  readonly minZoom?: number
  /** Whether a tap shows the tooltip as well as selecting: on in the embed (its only details), off where a sheet opens. */
  readonly tapTooltip?: boolean
  /** The page's zoom buttons (`MapViewerZoomControls`): once built, the map attaches its zoom and reset to them. */
  readonly zoomControl?: MapViewerZoomHandle
}

const logger = createLogger('map-viewer-map')

/** Zoomed in past the whole country by this much, one finger pans on a touch screen (as on `/map`). */
const ONE_FINGER_FROM = 0.3
const MAX_ZOOM = 11
const FIT_PADDING = 16
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }
/** The loading wash until the theme is read from the page (the map is not drawn before then). */
const FALLBACK_LOADING_COLOR = '#94a3b8'

/** MapLibre's gesture hint as a small pill in the page's colours (`map-engine.ts`'s `GESTURE_HINT`). */
const GESTURE_HINT = cn(
  '[&_.maplibregl-cooperative-gesture-screen]:bg-transparent!',
  '[&_.maplibregl-cooperative-gesture-screen]:text-sm! [&_.maplibregl-cooperative-gesture-screen]:leading-snug! [&_.maplibregl-cooperative-gesture-screen]:text-foreground!',
  '[&_.maplibregl-cooperative-gesture-screen>div]:rounded-full [&_.maplibregl-cooperative-gesture-screen>div]:border [&_.maplibregl-cooperative-gesture-screen>div]:bg-background/95',
  '[&_.maplibregl-cooperative-gesture-screen>div]:px-4 [&_.maplibregl-cooperative-gesture-screen>div]:py-1.5 [&_.maplibregl-cooperative-gesture-screen>div]:text-center [&_.maplibregl-cooperative-gesture-screen>div]:shadow-sm',
)

/** MapLibre's credits in the page's colours (`map-engine.ts`'s `ATTRIBUTION`). */
const ATTRIBUTION = cn(
  '[&_.maplibregl-ctrl-attrib]:bg-background/80! [&_.maplibregl-ctrl-attrib]:text-[10px]! [&_.maplibregl-ctrl-attrib]:text-muted-foreground!',
  '[&_.maplibregl-ctrl-attrib_a]:text-muted-foreground! [&_.maplibregl-ctrl-attrib_a:hover]:text-foreground!',
  'dark:[&_.maplibregl-ctrl-attrib-button]:invert',
)

type MapLibre = typeof import('maplibre-gl')

const transformRequest: maplibregl.RequestTransformFunction = (url, resourceType) => {
  if (String(resourceType) !== 'Glyphs') return undefined
  const path = resolveSelfHostedGlyphPath(url)
  return path ? { url: new URL(path, window.location.href).href } : undefined
}

function featuresOf(data: GeoJsonObject | null | undefined): UatFeature[] {
  if (data?.type !== 'FeatureCollection') return []
  const features = (data as { features?: unknown }).features
  return Array.isArray(features) ? (features as UatFeature[]) : []
}

const codeOf = (feature: { properties?: Record<string, unknown> | null } | undefined) => String(feature?.properties?.natcode ?? '').trim()

type Status = 'pending' | 'ready' | 'unsupported' | 'failed'

interface Hover {
  readonly siruta: string
  readonly x: number
  readonly y: number
  /** The tooltip opens toward the frame's middle, so it stays inside. */
  readonly flipX: boolean
  readonly flipY: boolean
}

/** One unit in the tooltip: its name, an optional second line, its value and its notes. */
function HoverPart({ hover, subtitle }: Readonly<{ hover: MapViewerHover; subtitle?: string }>) {
  return (
    <>
      <p className="text-sm font-medium leading-tight">{hover.title}</p>
      {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
      {hover.value ? <p className={cn('mt-1 text-sm tabular-nums', hover.missing ? 'text-muted-foreground' : 'font-semibold')}>{hover.value}</p> : null}
      {hover.notes.map((note) => (
        <p key={note} className="text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </>
  )
}

const displayKey = (display: MapViewerDisplay) => `${display.outlines}:${display.labels}`

// The PMTiles reader, registered with MapLibre once, the first time a saved overlay is drawn. Its chunk loads quietly:
// a stale deploy's failure leaves the overlays out (logged), never reloads the page; a failed load is tried again the
// next time the map draws an overlay (Astra r2 7).
const registerPmtiles = onceUntilRejected(() =>
  Promise.all([quietImport(() => import('pmtiles')), import('maplibre-gl')]).then(([{ Protocol }, maplibre]) => {
    maplibre.addProtocol('pmtiles', new Protocol().tile)
  }),
)

const targetKey = (target: MapViewerTarget | null) => (target ? (target.kind === 'group' ? `group:${target.groupId}` : `uat:${target.siruta}`) : null)

export function MapViewerMap({
  model,
  height,
  fitWidth,
  fill,
  fitPadding,
  display = DEFAULT_MAP_VIEWER_DISPLAY,
  startView,
  onViewportChange,
  selected: parentSelected,
  onSelect,
  minZoom = MAP_ANALYTICS_MIN_ZOOM,
  tapTooltip = true,
  zoomControl,
}: Readonly<MapViewerMapProps>) {
  const frameRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [status, setStatus] = useState<Status>('pending')
  const [firstIdle, setFirstIdle] = useState(false)
  const [pointerHover, setHover] = useState<Hover | null>(null)
  const [ownSelected, setOwnSelected] = useState<MapViewerTarget | null>(null)
  const selected = parentSelected === undefined ? ownSelected : parentSelected

  // ── the shapes: the public view's files and cache entries ─────────────
  const workspace = model.activeGroupWorkspace
  const colouring = modelColouringGroupWorkspace(model)
  const { data: rawShapes, error: shapesError } = useGeoJsonData(model.mapViewType)
  const shapes = useMemo(() => adaptMapBoundaryData(rawShapes, model.mapViewType) ?? null, [rawShapes, model.mapViewType])
  const features = useMemo(() => featuresOf(shapes), [shapes])
  const { data: counties } = useGeoJsonData('County')
  const countyLabels = useMemo(() => countyLabelPoints(counties), [counties])
  const groupOutlines = useGroupWorkspaceBoundaryGeoJsonData({ enabled: model.mapViewType === 'UAT' && Boolean(workspace), workspace, geoJsonFeatures: features })
  const featureBySiruta = useMemo(() => new Map(features.map((feature) => [codeOf(feature), feature])), [features])
  const groupLabels = useMemo(
    () => groupLabelPoints({ workspace: model.mapViewType === 'UAT' ? workspace : undefined, features }),
    [features, model.mapViewType, workspace],
  )

  // ── what the model gives the map ──────────────────────────────────────
  const ready = model.status === 'ready'
  // The theme's muted colour, read from the page once the map is built (and on a switch of theme): the loading wash.
  const [loadingColor, setLoadingColor] = useState(FALLBACK_LOADING_COLOR)
  const fillInputs = useMemo(
    // Coloured by group only under a series of the set; a series of no set colours UATs, under the same outlines.
    () => ({ valuesBySiruta: model.valuesBySiruta, groupAggregates: model.groupAggregates, activeGroupWorkspace: colouring, bins: model.bins }),
    [model.valuesBySiruta, model.groupAggregates, model.bins, colouring],
  )
  const fillPaint = useMemo(() => buildFillPaint({ status: model.status, inputs: fillInputs, loadingColor }), [model.status, fillInputs, loadingColor])
  const startKey = startViewKey(startView)
  const outlineFilter = useMemo(() => buildGroupOutlineFilter(workspace), [workspace])
  const renderKeys = useMemo(() => buildRenderKeys(workspace), [workspace])
  const noDataColor = noDataColorOf(model.bins)
  const activeSeries = model.series.find((series) => series.id === model.activeSeriesId)
  const [closeZoom, setCloseZoom] = useState(false)
  useEffect(() => {
    if (!map) return
    const update = () => setCloseZoom(map.getZoom() >= UAT_LABEL_ZOOM)
    update()
    map.on('zoom', update)
    return () => { map.off('zoom', update) }
  }, [map])

  const showUats = closeZoom && display.labels && ready && model.mapViewType === 'UAT' && model.activeSeriesDomain === 'uat'
  const { data: anchors } = useMapLabelPoints(showUats)
  const { automaticLabels, labelByCode } = useMemo(() => {
    const labelByCode = new Map<string, { point: number[]; value: string }>()
    if (!showUats || !anchors) return { automaticLabels: EMPTY, labelByCode }
    const points = uatLabelPoints(anchors, (code) => featureBySiruta.get(code)?.properties?.name ?? '', (code) => {
      const value = model.valuesBySiruta.get(code)
      return value === undefined ? null : formatAdvancedMapAnalyticsSeriesValue(value, activeSeries?.unit)
    })
    points.features = points.features.filter(({ geometry, properties }, index) => {
      if (!properties.name) return false
      labelByCode.set(anchors.uats.id[index]!, { point: geometry.coordinates, value: String(properties.value) })
      return true
    })
    return { automaticLabels: points, labelByCode }
  }, [showUats, anchors, featureBySiruta, model.valuesBySiruta, activeSeries?.unit])

  const mapTitle = model.title || t`Map`
  const seriesLabel = activeSeries?.label
  let frameLabel: string
  if (model.title) frameLabel = seriesLabel ? t`Map: ${mapTitle}. Series: ${seriesLabel}` : t`Map: ${mapTitle}`
  else frameLabel = seriesLabel ? t`Map. Series: ${seriesLabel}` : t`Map`

  // What the hover outlines: a UAT inside a group brings its group's outline too.
  const targetOf = (siruta: string): MapViewerTarget => {
    const groupId = renderKeys.get(siruta)
    return groupId ? { kind: 'group', groupId } : { kind: 'uat', siruta }
  }
  const clickTargetOf = (siruta: string) => resolveClickTarget({ siruta, renderKeys, activeSeriesDomain: model.activeSeriesDomain })
  const select = (target: MapViewerTarget | null) => {
    setOwnSelected(target)
    onSelect?.(target)
  }
  const unitName = (siruta: string) => resolveUatDisplayTitle(featureBySiruta.get(siruta)?.properties as UatProperties | undefined, siruta)

  // The latest of everything, for MapLibre's handlers and the build, which run outside React's render.
  const padding = fitPadding ?? FIT_PADDING
  const latest = useRef({
    shapes,
    counties,
    countyLabels,
    groupOutlines,
    groupLabels,
    fillInputs,
    status: model.status,
    ready,
    outlineFilter,
    noDataColor,
    features,
    startView,
    minZoom,
    mapTitle,
    clickTargetOf,
    select,
    selected,
    onSelect,
    tapTooltip,
    padding,
    display,
    onViewportChange,
  })
  useEffect(() => {
    latest.current = {
      shapes,
      counties,
      countyLabels,
      groupOutlines,
      groupLabels,
      fillInputs,
      status: model.status,
      ready,
      outlineFilter,
      noDataColor,
      features,
      startView,
      minZoom,
      mapTitle,
      clickTargetOf,
      select,
      selected,
      onSelect,
      tapTooltip,
      padding,
      display,
      onViewportChange,
    }
  })

  // A selection or a hover belongs to the group set, view type and series it was made on, and is dropped when a ready
  // model goes back to loading; one made before the values arrive (from the page address) waits for them.
  const scopeKey = selectionScopeKey(model)
  const scope = useRef({ key: scopeKey, ready })
  useEffect(() => {
    const next = { key: scopeKey, ready }
    const drop = shouldDropSelection({ previous: scope.current, next })
    scope.current = next
    if (!drop) return
    setHover(null)
    setOwnSelected(null)
    if (latest.current.selected) latest.current.onSelect?.(null)
  }, [scopeKey, ready])
  // The start view the map shows, and whether the reader has moved the map since (then no start view moves it).
  const appliedStart = useRef<string | null>(null)
  const userMoved = useRef(false)
  // Whether the view is the whole-country fit, not moved since (the zoom buttons' reset is then off).
  const atReset = useRef(false)
  // The padding the fitted view was last fitted with.
  const fitKey = fitPaddingKey(fitPadding)
  const appliedFit = useRef('')

  useEffect(() => {
    performance.mark('viewer:map-mounted')
    // Client navigation can prefetch geometry on hover. Start workers only once the map mounts.
    if (supportsWebGl2()) void loadViewerMapLibre().catch(() => undefined)
  }, [])

  // Built once, when the shapes first arrive; a later change of shapes is a `setData`, not a new map.
  const [shapesArrived, setShapesArrived] = useState(false)
  if (features.length > 0 && !shapesArrived) setShapesArrived(true)

  // What each source and paint holds, so a re-render with the same data does not re-tile it.
  const applied = useRef(new Map<string, unknown>())

  useEffect(() => {
    const container = containerRef.current
    if (!shapesArrived || !container) return
    let cancelled = false
    let teardown: (() => void) | null = null
    const fail = (message: string, error: unknown) => {
      logger.error(message, { error })
      setStatus('failed')
    }

    const build = (maplibre: MapLibre) => {
      const start = latest.current
      const camera = resolveStartCamera(start.startView, start.features)
      const words: MapWords = {
        windows: t`Folosește Ctrl + scroll pentru zoom pe hartă`,
        mac: t`Folosește ⌘ + scroll pentru zoom pe hartă`,
        mobile: t`Folosește două degete pentru a muta harta`,
        title: start.mapTitle,
        attributionToggle: t`Arată sursele hărții`,
        boundaries: t`Limite UAT: ANCPI, prin`,
      }
      let built: maplibregl.Map
      try {
        built = new maplibre.Map({
          container,
          style: { version: 8, glyphs: MAPLIBRE_GLYPHS_URL, sources: {}, layers: [] },
          ...(camera.kind === 'camera' ? { center: camera.center, zoom: camera.zoom } : { bounds: camera.bounds, fitBoundsOptions: { padding: start.padding } }),
          minZoom: start.minZoom,
          maxZoom: MAX_ZOOM,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          cooperativeGestures: true,
          attributionControl: { customAttribution: mapAttribution(words) },
          renderWorldCopies: false,
          // Labels are placed in full on every frame, with no fade: a label source that arrives (or a refit) right
          // after a placement is drawn on the next frame, not after MapLibre's 300 ms placement window and a fade.
          fadeDuration: 0,
          locale: mapLocale(words),
          transformRequest,
        })
        built.touchZoomRotate.disableRotation()
      } catch (error) {
        fail('The viewer map could not start', error)
        return
      }
      appliedStart.current = startViewKey(start.startView)
      appliedFit.current = fitPaddingKey(typeof start.padding === 'number' ? undefined : start.padding)
      atReset.current = isWholeCountryCamera(camera)
      applied.current.set('min-zoom', start.minZoom)
      applied.current.set('title', start.mapTitle)

      let loaded = false
      const coarse = window.matchMedia('(pointer: coarse)').matches
      const measureFit = () => {
        if (!coarse) return
        const fitZoom = built.cameraForBounds(ROMANIA_BOUNDS)?.zoom ?? built.getZoom()
        if (built.getZoom() > fitZoom + ONE_FINGER_FROM) built.cooperativeGestures.disable()
        else built.cooperativeGestures.enable()
      }
      built.on('load', () => {
        loaded = true
        const now = latest.current
        // The frame may have settled at another size since the map was made: the fitted view is fitted again to it.
        const camera = resolveStartCamera(now.startView, now.features)
        if (refitFittedView({ map: built, camera, padding: now.padding, userMoved: userMoved.current, outer: PADDED_ROMANIA_BOUNDS })) {
          appliedFit.current = fitPaddingKey(typeof now.padding === 'number' ? undefined : now.padding)
        } else {
          // The padded Romania box, grown to hold the start view: a view larger than the max bounds makes MapLibre
          // zoom in past it.
          built.setMaxBounds(new maplibre.LngLatBounds(PADDED_ROMANIA_BOUNDS).extend(built.getBounds()))
        }
        const theme = readTheme(container)
        const paint = buildFillPaint({ status: now.status, inputs: now.fillInputs, loadingColor: theme.muted })
        const sources: ReadonlyArray<readonly [string, GeoJsonObject | null | undefined]> = [
          [MAP_VIEWER_SOURCE.units, now.shapes],
          [MAP_VIEWER_SOURCE.counties, now.counties],
          [MAP_VIEWER_SOURCE.countyLabels, now.countyLabels],
          [MAP_VIEWER_SOURCE.groups, now.groupOutlines],
          [MAP_VIEWER_SOURCE.groupLabels, now.groupLabels],
          [MAP_VIEWER_SOURCE.uatLabels, EMPTY],
          [MAP_VIEWER_SOURCE.focusLabels, EMPTY],
        ]
        for (const [id, data] of sources) {
          built.addSource(id, { type: 'geojson', data: (data ?? EMPTY) as FeatureCollection, ...(id === MAP_VIEWER_SOURCE.units ? { promoteId: 'natcode' } : {}) })
          applied.current.set(id, data)
        }
        for (const layer of mapViewerLayers(theme, now.noDataColor)) built.addLayer(layer)
        built.setPaintProperty(MAP_VIEWER_LAYER.fill, 'fill-color', paint.color)
        built.setPaintProperty(MAP_VIEWER_LAYER.fill, 'fill-opacity', paint.opacity)
        built.setFilter(MAP_VIEWER_LAYER.groupHalo, now.outlineFilter)
        built.setFilter(MAP_VIEWER_LAYER.groupOutline, now.outlineFilter)
        applied.current.set('fill-paint', paint)
        applied.current.set('outline-filter', now.outlineFilter)
        for (const [layer, visibility] of layerVisibility(now.display)) built.setLayoutProperty(layer, 'visibility', visibility)
        applied.current.set('display', displayKey(now.display))
        setLoadingColor(theme.muted)
        built.once('idle', () => {
          performance.mark('viewer:map-first-idle')
          setFirstIdle(true)
        })
        measureFit()
        setStatus('ready')
        setMap(built)
      })
      built.on('error', (event: maplibregl.ErrorEvent) => {
        if (loaded) logger.warn('The viewer map reported an error', { error: event.error })
        else fail('The viewer map failed while loading', event.error)
      })
      built.on('webglcontextlost', () => fail('The viewer map lost its WebGL context', new Error('webglcontextlost')))
      built.on('zoomend', measureFit)
      built.on('resize', measureFit)
      // On a narrow frame MapLibre's credits are an (i) button: closed from the start (they open on a tap), not two lines over the map.
      let attributionCompact = false
      const collapseCredits = () => {
        attributionCompact = collapseNewCompactAttribution({ root: container, wasCompact: attributionCompact })
      }
      built.on('load', collapseCredits)
      built.on('resize', collapseCredits)
      // The frame changes size (it settles at its final height, the window is resized or rotated, the sidebar opens):
      // its fitted view is fitted again, until the reader moves the map, so the first fit the reader sees is the one
      // for the sizes that settled.
      built.on('resize', () => {
        const now = latest.current
        refitFittedView({ map: built, camera: resolveStartCamera(now.startView, now.features), padding: now.padding, userMoved: userMoved.current, outer: PADDED_ROMANIA_BOUNDS })
      })
      // Only a move the reader made carries the browser's event; the start view's own jumps do not. Where such a move
      // ends goes to the address (`onViewportChange`); a fit or a jump never does.
      let readerMoving = false
      // Every frame of a reader's move carries its event, also one that began while the map was still easing on its
      // own (MapLibre then sends no new `movestart`).
      const markReaderMove = (event: { originalEvent?: unknown }) => {
        if (!event.originalEvent) return
        userMoved.current = true
        atReset.current = false
        readerMoving = true
      }
      built.on('movestart', markReaderMove)
      built.on('move', markReaderMove)
      built.on('moveend', () => {
        if (!readerMoving) return
        readerMoving = false
        latest.current.onViewportChange?.(viewportOfCamera(built.getCenter(), built.getZoom()))
      })
      const themeWatch = new MutationObserver(() => {
        if (!loaded) return
        const theme = readTheme(container)
        for (const [layer, property, color] of themePaint(theme)) built.setPaintProperty(layer, property, color)
        setLoadingColor(theme.muted)
      })
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
      teardown = () => {
        // A reader's move cut short by the map going away (a switch to Table mid-zoom) still says where it got to.
        if (readerMoving) latest.current.onViewportChange?.(viewportOfCamera(built.getCenter(), built.getZoom()))
        themeWatch.disconnect()
        applied.current.clear()
        setMap(null)
        built.remove()
      }
    }

    if (!supportsWebGl2()) {
      queueMicrotask(() => {
        if (!cancelled) setStatus('unsupported')
      })
      return () => {
        cancelled = true
      }
    }
    loadViewerMapLibre().then(
      (maplibre) => {
        if (!cancelled) build(maplibre)
      },
      (error: unknown) => {
        if (!cancelled) fail('The viewer map code did not load', error)
      },
    )
    return () => {
      cancelled = true
      teardown?.()
    }
  }, [shapesArrived])

  // ── model and shape changes, applied to the map built ─────────────────
  useEffect(() => {
    if (!map) return
    const sources: ReadonlyArray<readonly [string, GeoJsonObject | null | undefined]> = [
      [MAP_VIEWER_SOURCE.units, shapes],
      [MAP_VIEWER_SOURCE.counties, counties],
      [MAP_VIEWER_SOURCE.countyLabels, countyLabels],
      [MAP_VIEWER_SOURCE.groups, groupOutlines],
      [MAP_VIEWER_SOURCE.groupLabels, groupLabels],
      [MAP_VIEWER_SOURCE.uatLabels, automaticLabels],
    ]
    for (const [id, data] of sources) {
      if (!data || applied.current.get(id) === data) continue
      map.getSource<maplibregl.GeoJSONSource>(id)?.setData(data as FeatureCollection)
      applied.current.set(id, data)
    }
  }, [map, shapes, counties, countyLabels, groupOutlines, groupLabels, automaticLabels])

  useEffect(() => {
    if (!map || applied.current.get('fill-paint') === fillPaint) return
    map.setPaintProperty(MAP_VIEWER_LAYER.fill, 'fill-color', fillPaint.color)
    map.setPaintProperty(MAP_VIEWER_LAYER.fill, 'fill-opacity', fillPaint.opacity)
    applied.current.set('fill-paint', fillPaint)
  }, [map, fillPaint])

  // The minimum zoom is a limit, not a view: it follows its prop even after the reader has moved the map.
  useEffect(() => {
    if (!map || applied.current.get('min-zoom') === minZoom) return
    map.setMinZoom(minZoom)
    applied.current.set('min-zoom', minZoom)
  }, [map, minZoom])

  // A start view that arrives with the model (or later) is applied, unless the reader has moved the map.
  useEffect(() => {
    if (!map || !shouldApplyStartView({ ready, userMoved: userMoved.current, appliedKey: appliedStart.current, nextKey: startKey })) return
    appliedStart.current = startKey
    const camera = resolveStartCamera(latest.current.startView, features)
    atReset.current = isWholeCountryCamera(camera)
    map.setMaxBounds(null)
    if (camera.kind === 'camera') map.jumpTo({ center: camera.center, zoom: camera.zoom })
    else {
      map.fitBounds(camera.bounds, { padding: latest.current.padding, animate: false })
      appliedFit.current = fitKey
    }
    map.setMaxBounds(map.getBounds().extend(PADDED_ROMANIA_BOUNDS))
  }, [map, ready, startKey, features, fitKey])

  // The page's zoom buttons: what the map allows them now (after every frame of a move and every resize), and their
  // actions. A button's zoom carries the click as the reader's event, so the move watch above writes where it ends to
  // the address, as a wheel's does. Reset is the first load's fit: the reader's moves are forgotten (a later resize
  // fits it again), and the start view is the fitted one again (the page clears the address's centre and zoom).
  useEffect(() => {
    if (!map || !zoomControl) return
    return connectMapViewerZoom({
      map,
      handle: zoomControl,
      isAtReset: () => atReset.current,
      padding: () => latest.current.padding,
      outer: PADDED_ROMANIA_BOUNDS,
      afterReset: () => {
        const { padding: now } = latest.current
        userMoved.current = false
        atReset.current = true
        appliedStart.current = startViewKey(undefined)
        appliedFit.current = fitPaddingKey(typeof now === 'number' ? undefined : now)
      },
    })
  }, [map, zoomControl])

  // The cards on the map changed size (they arrived, a title wrapped, the window was resized): the fitted view is fitted
  // again into the room they leave, until the reader moves the map. A card that is not measured (the details) never moves it.
  useEffect(() => {
    if (!map) return
    const camera = resolveStartCamera(latest.current.startView, features)
    if (!shouldRefitToPadding({ userMoved: userMoved.current, cameraKind: camera.kind, appliedKey: appliedFit.current, nextKey: fitKey })) return
    appliedFit.current = fitKey
    refitFittedView({ map, camera, padding: latest.current.padding, userMoved: userMoved.current, outer: PADDED_ROMANIA_BOUNDS })
  }, [map, fitKey, features])

  // The reader's display switches: layer visibility only, no refit.
  const shownKey = displayKey(display)
  useEffect(() => {
    if (!map || applied.current.get('display') === shownKey) return
    for (const [layer, visibility] of layerVisibility(latest.current.display)) map.setLayoutProperty(layer, 'visibility', visibility)
    applied.current.set('display', shownKey)
  }, [map, shownKey])

  // The published map's layer settings, as today's page drew them (Astra 9): county boundaries on unless saved off; the
  // roads and the population grid, from the editor's files and styles, only when saved on (their reader loads then).
  const mapLayers = model.mapState.mapLayers
  const savedLayersKey = JSON.stringify(mapLayers ?? null)
  useEffect(() => {
    if (!map || applied.current.get('saved-layers') === savedLayersKey) return
    applied.current.set('saved-layers', savedLayersKey)
    const saved = savedMapLayers(mapLayers)
    if (map.getLayer(MAP_VIEWER_LAYER.countyLine)) map.setLayoutProperty(MAP_VIEWER_LAYER.countyLine, 'visibility', saved.countyLine)
    for (const overlay of saved.overlays) {
      if (overlay.visibility === 'none' && map.getLayer(overlay.layer.id)) map.setLayoutProperty(overlay.layer.id, 'visibility', 'none')
    }
    const shown = saved.overlays.filter((overlay) => overlay.visibility === 'visible')
    if (shown.length === 0) return
    let alive = true
    registerPmtiles()
      .then(() => {
        if (!alive) return
        const hasLayer = (id: string) => map.getLayer(id) !== undefined
        saved.overlays.forEach((overlay, index) => {
          if (overlay.visibility !== 'visible') return
          if (!map.getSource(overlay.sourceId)) map.addSource(overlay.sourceId, overlay.source)
          if (!hasLayer(overlay.layer.id)) map.addLayer(overlay.layer, overlayInsertBefore(saved.overlays, index, hasLayer))
          map.setLayoutProperty(overlay.layer.id, 'visibility', 'visible')
        })
      })
      .catch((error: unknown) => logger.warn('The saved map layers could not be drawn', { error }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the settings' content, not their object
  }, [map, savedLayersKey])

  // MapLibre names its canvas once, at creation; the map's title may arrive later.
  useEffect(() => {
    if (!map || applied.current.get('title') === mapTitle) return
    map.getCanvas().setAttribute('aria-label', mapTitle)
    applied.current.set('title', mapTitle)
  }, [map, mapTitle])

  useEffect(() => {
    if (!map || applied.current.get('outline-filter') === outlineFilter) return
    map.setFilter(MAP_VIEWER_LAYER.groupHalo, outlineFilter)
    map.setFilter(MAP_VIEWER_LAYER.groupOutline, outlineFilter)
    applied.current.set('outline-filter', outlineFilter)
  }, [map, outlineFilter])

  // ── the pointer: hover under a mouse, a tap under a finger, a click or a tap selects ─
  useEffect(() => {
    if (!map) return
    const frame = frameRef.current
    const sirutaAt = (point: maplibregl.PointLike) => codeOf(map.queryRenderedFeatures(point, { layers: [MAP_VIEWER_LAYER.fill] })[0]) || null
    const hoverAt = (siruta: string | null, point: { x: number; y: number }): Hover | null =>
      siruta
        ? { siruta, x: point.x, y: point.y, flipX: frame ? point.x > frame.clientWidth / 2 : false, flipY: frame ? point.y > frame.clientHeight / 2 : false }
        : null
    // The kind of pointer last used: a touch laptop's mouse brings hover back on its first move.
    let pointerType = 'mouse'
    const onPointer = (event: PointerEvent) => {
      pointerType = event.pointerType
    }
    const onMove = (event: maplibregl.MapMouseEvent) => {
      if (pointerType !== 'mouse') return
      setHover(latest.current.ready ? hoverAt(sirutaAt(event.point), event.point) : null)
    }
    const onLeave = () => {
      if (pointerType === 'mouse') setHover(null)
    }
    const onClick = (event: maplibregl.MapMouseEvent) => {
      // Nothing to show or select until the values are in.
      if (!latest.current.ready) {
        setHover(null)
        return
      }
      const siruta = sirutaAt(event.point)
      if (showsTooltipOnClick({ pointerType, tapTooltip: latest.current.tapTooltip })) setHover(hoverAt(siruta, event.point))
      else if (pointerType !== 'mouse') setHover(null)
      latest.current.select(siruta ? latest.current.clickTargetOf(siruta) : null)
    }
    // A tap's content belongs to where the map was.
    const onMoveStart = () => {
      if (pointerType !== 'mouse') setHover(null)
    }
    const canvas = map.getCanvasContainer()
    canvas.addEventListener('pointerdown', onPointer)
    canvas.addEventListener('pointermove', onPointer)
    map.on('mousemove', onMove)
    map.on('mouseout', onLeave)
    map.on('click', onClick)
    map.on('movestart', onMoveStart)
    return () => {
      canvas.removeEventListener('pointerdown', onPointer)
      canvas.removeEventListener('pointermove', onPointer)
      map.off('mousemove', onMove)
      map.off('mouseout', onLeave)
      map.off('click', onClick)
      map.off('movestart', onMoveStart)
    }
  }, [map])

  // ── the hovered and selected units: outline, heavier group outline, name ─
  // No hover until the values are in: an unloaded value must not read as a missing one.
  const hover = ready ? pointerHover : null
  const hoverTarget = hover ? targetOf(hover.siruta) : null
  const hoverKey = targetKey(hoverTarget)
  const selectedKey = targetKey(selected)
  // A UAT series in a group set leads its tooltip with the UAT, so the UAT is outlined as well as its group.
  const hoverUnit = hover && (hoverTarget?.kind === 'uat' || model.activeSeriesDomain === 'uat') ? hover.siruta : null
  // A UAT selected inside a group (a UAT series) keeps its group's heavier outline, as its details show the group.
  const selectedUnitGroup = selected?.kind === 'uat' ? (renderKeys.get(selected.siruta) ?? null) : null
  const focusState = useRef<{ hover: string | null; selected: string | null }>({ hover: null, selected: null })
  // A group's label point once per group, and the label source written only when its targets change (Astra 13).
  const groupCentreOf = useMemo(() => createGroupCentres(features, workspace), [features, workspace])
  const writeLabels = useMemo(
    () =>
      map
        ? createLabelWriter<FeatureCollection<Point, { name: string; value?: string }>>((data) => map.getSource<maplibregl.GeoJSONSource>(MAP_VIEWER_SOURCE.focusLabels)?.setData(data))
        : undefined,
    [map],
  )
  useEffect(() => {
    if (!map) return
    const parse = (key: string | null): MapViewerTarget | null => {
      if (!key) return null
      const split = key.indexOf(':')
      const id = key.slice(split + 1)
      return key.slice(0, split) === 'group' ? { kind: 'group', groupId: id } : { kind: 'uat', siruta: id }
    }
    const targets = { hover: parse(hoverKey), selected: parse(selectedKey) }
    const next = {
      hover: hoverUnit,
      selected: targets.selected?.kind === 'uat' ? targets.selected.siruta : null,
    }
    for (const state of ['hover', 'selected'] as const) {
      const previous = focusState.current[state]
      if (previous === next[state]) continue
      if (previous) map.setFeatureState({ source: MAP_VIEWER_SOURCE.units, id: previous }, { [state]: false })
      if (next[state]) map.setFeatureState({ source: MAP_VIEWER_SOURCE.units, id: next[state] }, { [state]: true })
    }
    focusState.current = next

    const groupIds = [targets.hover, targets.selected].flatMap((target) => (target?.kind === 'group' ? [target.groupId] : []))
    if (selectedUnitGroup) groupIds.push(selectedUnitGroup)
    map.setFilter(MAP_VIEWER_LAYER.groupFocus, buildGroupFocusFilter(groupIds, workspace))

    writeLabels?.(
      `${hoverKey ?? ''}|${selectedKey ?? ''}`,
      () => {
        const labels: FeatureCollection<Point, { name: string; value?: string }> = { type: 'FeatureCollection', features: [] }
        const seen = new Set<string>()
        for (const target of [targets.hover, targets.selected]) {
          if (!target) continue
          const key = targetKey(target) ?? ''
          if (seen.has(key)) continue
          seen.add(key)
          if (target.kind === 'uat') {
            const feature = featureBySiruta.get(target.siruta)
            // Pin a focused name at the same anchor so it wins collisions with automatic labels.
            const anchor = labelByCode.get(target.siruta)
            const point = anchor?.point ?? labelPointOf(feature?.geometry)
            if (point && feature) {
              const name = resolveUatDisplayTitle(feature.properties as UatProperties | undefined, target.siruta)
              labels.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: point }, properties: { name, value: anchor?.value ?? '' } })
            }
            continue
          }
          const group = workspace?.groups.find((entry) => entry.id === target.groupId)
          const center = group ? groupCentreOf(group.id) : null
          if (group && center) labels.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: center }, properties: { name: groupLabelOf(group) } })
        }
        return labels
      },
      [featureBySiruta, groupCentreOf, labelByCode],
    )
  }, [map, hoverKey, hoverUnit, selectedKey, selectedUnitGroup, featureBySiruta, workspace, groupCentreOf, writeLabels, labelByCode])

  // ── what the hover (or a tap) shows ───────────────────────────────────
  const content = hover
    ? buildMapHover({
        status: model.status,
        siruta: hover.siruta,
        unitName: unitName(hover.siruta),
        valuesBySiruta: model.valuesBySiruta,
        unfilteredValuesBySiruta: model.unfilteredValuesBySiruta,
        groupAggregates: model.groupAggregates,
        activeGroupWorkspace: workspace,
        activeSeriesDomain: model.activeSeriesDomain,
        unit: activeSeries?.unit,
        noDataText: noDataTextOf(model.bins),
        hasActiveSeries: model.activeSeriesId !== undefined,
        isSeriesRefused: isActiveSeriesRefused(model),
      })
    : null

  const frameSize = mapFrameSize({ height, fitWidth, fill })
  // For a failed read and for an unavailable series the page has its own message in the middle: never two on one map.
  const pageHasMessage = model.status === 'error' || isActiveSeriesRefused(model)
  let notice: string | null = null
  if (pageHasMessage) notice = null
  else if (status === 'unsupported') notice = t`Harta nu poate fi afișată în acest browser.`
  else if (status === 'failed' || shapesError) notice = t`Harta nu s-a putut încărca.`

  return (
    <div
      ref={frameRef}
      role="region"
      aria-label={frameLabel}
      data-first-idle={firstIdle ? 'true' : undefined}
      className={cn('relative w-full overflow-hidden bg-muted/20', frameSize.className)}
      style={frameSize.style}
    >
      {/* MapLibre's stylesheet makes its container `position: relative`, which would undo `absolute inset-0` on it: the
          container fills a plain absolute box instead, which holds whether the frame's height is fixed or follows its width. */}
      <div className="absolute inset-0">
        <div ref={containerRef} className={cn('h-full w-full', GESTURE_HINT, ATTRIBUTION)} />
      </div>
      {notice ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
          <p className="rounded-md border bg-background/90 px-3 py-1.5 text-sm text-muted-foreground">{notice}</p>
        </div>
      ) : null}
      {model.status === 'loading' && !notice && !pageHasMessage ? (
        <p
          role="status"
          className={cn(
            'pointer-events-none absolute rounded-full border bg-background/90 px-3 py-1 text-xs text-muted-foreground',
            // A full-bleed frame has its title card on the top-left corner: the note sits in the middle instead.
            fill ? 'top-1/2 left-1/2 -translate-1/2' : 'top-3 left-3',
          )}
        >
          {t`Loading data…`}
        </p>
      ) : null}
      {hover && content ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 w-max max-w-64 rounded-md border bg-popover px-3 py-2 text-popover-foreground shadow-md"
          style={{
            ...(hover.flipX ? { right: `calc(100% - ${hover.x - 12}px)` } : { left: hover.x + 12 }),
            ...(hover.flipY ? { bottom: `calc(100% - ${hover.y - 12}px)` } : { top: hover.y + 12 }),
          }}
        >
          <HoverPart hover={content.main} subtitle={content.member} />
          {content.group ? (
            <div className="mt-2 border-t pt-2">
              <HoverPart hover={content.group} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
