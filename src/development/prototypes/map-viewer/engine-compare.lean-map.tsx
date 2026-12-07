import 'maplibre-gl/dist/maplibre-gl.css'

import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import * as maplibregl from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { FeatureCollection } from 'geojson'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { MAPLIBRE_GLYPHS_URL, resolveSelfHostedGlyphPath } from '@/components/maps/map-glyphs'
import { buildHeatmapDataMap, getStyleForFeature } from '@/components/maps/utils'
import { MAP_ANALYTICS_MIN_ZOOM } from '@/features/advanced-map-analytics/map-viewport-utils'
import { ATTRIBUTION, GESTURE_HINT } from '@/features/landing/components/budget-map/map-engine'
import { ROMANIA_BOUNDS, mapAttribution, mapLocale, readTheme, type MapTheme, type MapWords } from '@/features/landing/lib/budget-map-style'
import { cn } from '@/lib/utils'
import type { EngineProps } from './engine-compare.frame'
import { buildFillPaint, collectFeatureStyles } from './engine-compare.style'

/**
 * Variant B: a lean MapLibre map modelled on the landing budget map's engine
 * (`map-engine.ts`): the same glyphs, credits, theme colours, gesture rule
 * and Romania box, with the minimum zoom of the analytics maps (4.5). It draws
 * the UAT fills in the colours the public view's style function gives each UAT
 * (so the same bins and the same no-data colour), the UAT borders, the active
 * group set's outlines, and on hover the UAT's name and active-series value.
 *
 * The group outlines are the ones `InteractiveMap` gets — the group set's
 * dissolved outer edges, from the same hook — drawn as one line layer. The
 * borders between members stay the faint UAT borders.
 *
 * The map is built once, with every source holding its data from the `load`
 * event on, so its first `idle` is a drawn map.
 */

const SOURCE = { uats: 'uats', groups: 'group-outlines' } as const
const LAYER = { fill: 'uat-fill', line: 'uat-line', active: 'uat-active', groups: 'group-outline' } as const

/** Zoomed in past the whole country by this much, one finger pans on a touch screen (as on the landing map). */
const ONE_FINGER_FROM = 0.3
/** The fill opacity the public view's style gives a coloured UAT. */
const FILL_OPACITY = 0.7
/** `InteractiveMap`'s group outline (`GROUP_BOUNDARY_STYLE`): width and opacity; the colour follows the theme. */
const GROUP_LINE_WIDTH = 2.5
const GROUP_LINE_OPACITY = 0.9

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

const transformRequest: maplibregl.RequestTransformFunction = (url, resourceType) => {
  if (String(resourceType) !== 'Glyphs') return undefined
  const path = resolveSelfHostedGlyphPath(url)
  return path ? { url: new URL(path, window.location.href).href } : undefined
}

function themePaint(theme: MapTheme): ReadonlyArray<readonly [string, 'line-color', string]> {
  return [
    [LAYER.line, 'line-color', theme.background],
    [LAYER.active, 'line-color', theme.foreground],
    [LAYER.groups, 'line-color', theme.foreground],
  ]
}

interface Hover {
  readonly code: string
  readonly name: string
  readonly x: number
  readonly y: number
}

export function LeanMapEngine({ data, camera, onFirstIdle }: Readonly<EngineProps>) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [failed, setFailed] = useState(false)
  const [hover, setHover] = useState<Hover | null>(null)

  const words: MapWords = {
    windows: t`Folosește Ctrl + scroll pentru zoom pe hartă`,
    mac: t`Folosește ⌘ + scroll pentru zoom pe hartă`,
    mobile: t`Folosește două degete pentru a muta harta`,
    title: t`Harta primăriilor`,
    attributionToggle: t`Arată sursele hărții`,
    boundaries: t`Limite UAT: ANCPI, prin`,
  }

  const fillPaint = useMemo(() => {
    const heatmapDataMap = buildHeatmapDataMap(data.heatmapData)
    const styles = collectFeatureStyles({
      features: data.geoJsonFeatures,
      styleOf: (feature) => getStyleForFeature(feature, { heatmapDataMap, getFeatureStyle: data.getFeatureStyle }),
    })
    return buildFillPaint({ styles, noData: { color: data.noDataColor, opacity: FILL_OPACITY } })
  }, [data.geoJsonFeatures, data.getFeatureStyle, data.heatmapData, data.noDataColor])
  const groupOutlines = data.groupingBoundaryGeoJsonData ?? EMPTY

  // What the map is built with; later changes reach it through the effects below.
  const initial = useRef({ data, camera, fillPaint, groupOutlines, words, onFirstIdle })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const start = initial.current
    let instance: maplibregl.Map
    try {
      maplibregl.setWorkerUrl(maplibreWorkerUrl)
      instance = new maplibregl.Map({
        container,
        style: { version: 8, glyphs: MAPLIBRE_GLYPHS_URL, sources: {}, layers: [] },
        center: [start.camera.center.lng, start.camera.center.lat],
        zoom: start.camera.zoom,
        minZoom: MAP_ANALYTICS_MIN_ZOOM,
        maxZoom: 11,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        cooperativeGestures: true,
        attributionControl: { customAttribution: mapAttribution(start.words) },
        renderWorldCopies: false,
        locale: mapLocale(start.words),
        transformRequest,
      })
      instance.touchZoomRotate.disableRotation()
    } catch {
      queueMicrotask(() => setFailed(true))
      return
    }
    const built = instance
    const coarse = window.matchMedia('(pointer: coarse)').matches
    let loaded = false
    const measureFit = () => {
      if (!coarse) return
      const fitZoom = built.cameraForBounds(ROMANIA_BOUNDS)?.zoom ?? built.getZoom()
      if (built.getZoom() > fitZoom + ONE_FINGER_FROM) built.cooperativeGestures.disable()
      else built.cooperativeGestures.enable()
    }
    built.on('load', () => {
      loaded = true
      // The landing's padded Romania box, grown to hold the start view: a view
      // larger than the max bounds makes MapLibre zoom in past the fit.
      const maxBounds = new maplibregl.LngLatBounds(
        [ROMANIA_BOUNDS[0][0] - 2, ROMANIA_BOUNDS[0][1] - 1.5],
        [ROMANIA_BOUNDS[1][0] + 2, ROMANIA_BOUNDS[1][1] + 1.5],
      )
      built.setMaxBounds(maxBounds.extend(built.getBounds()))
      const theme = readTheme(container)
      built.addSource(SOURCE.uats, { type: 'geojson', data: start.data.geoJsonData as FeatureCollection, promoteId: 'natcode' })
      built.addSource(SOURCE.groups, { type: 'geojson', data: start.groupOutlines as FeatureCollection })
      built.addLayer({ id: LAYER.fill, type: 'fill', source: SOURCE.uats, paint: { 'fill-color': start.fillPaint.color, 'fill-opacity': start.fillPaint.opacity } })
      built.addLayer({
        id: LAYER.line,
        type: 'line',
        source: SOURCE.uats,
        paint: { 'line-color': theme.background, 'line-width': ['interpolate', ['linear'], ['zoom'], 5.5, 0, 7, 0.5, 10, 1] },
      })
      built.addLayer({
        id: LAYER.groups,
        type: 'line',
        source: SOURCE.groups,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': theme.foreground, 'line-width': GROUP_LINE_WIDTH, 'line-opacity': GROUP_LINE_OPACITY },
      })
      built.addLayer({
        id: LAYER.active,
        type: 'line',
        source: SOURCE.uats,
        paint: { 'line-color': theme.foreground, 'line-width': ['case', ['boolean', ['feature-state', 'active'], false], 2, 0] },
      })
      built.once('idle', () => start.onFirstIdle())
      measureFit()
      setMap(built)
    })
    built.on('error', () => {
      if (!loaded) setFailed(true)
    })
    built.on('zoomend', measureFit)
    built.on('resize', measureFit)
    const themeWatch = new MutationObserver(() => {
      if (!loaded) return
      for (const [layer, property, color] of themePaint(readTheme(container))) built.setPaintProperty(layer, property, color)
    })
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
    return () => {
      themeWatch.disconnect()
      setMap(null)
      built.remove()
    }
  }, [])

  useEffect(() => {
    if (!map) return
    map.setPaintProperty(LAYER.fill, 'fill-color', fillPaint.color)
    map.setPaintProperty(LAYER.fill, 'fill-opacity', fillPaint.opacity)
  }, [map, fillPaint])

  useEffect(() => {
    if (!map) return
    const source = map.getSource<maplibregl.GeoJSONSource>(SOURCE.groups)
    source?.setData(groupOutlines as FeatureCollection)
  }, [map, groupOutlines])

  useEffect(() => {
    if (!map) return
    let active: string | null = null
    const outline = (code: string | null) => {
      if (code === active) return
      if (active) map.setFeatureState({ source: SOURCE.uats, id: active }, { active: false })
      active = code
      if (code) map.setFeatureState({ source: SOURCE.uats, id: code }, { active: true })
    }
    const onMove = (event: maplibregl.MapMouseEvent) => {
      const feature = map.queryRenderedFeatures(event.point, { layers: [LAYER.fill] })[0]
      const code = feature ? String(feature.properties?.natcode ?? feature.id ?? '') : ''
      outline(code || null)
      setHover(code ? { code, name: String(feature?.properties?.name ?? code), x: event.point.x, y: event.point.y } : null)
    }
    const onLeave = () => {
      outline(null)
      setHover(null)
    }
    map.on('mousemove', onMove)
    map.on('mouseout', onLeave)
    return () => {
      map.off('mousemove', onMove)
      map.off('mouseout', onLeave)
    }
  }, [map])

  if (failed) {
    return (
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <p className="text-sm text-destructive">{t`MapLibre could not start here (WebGL 2 is needed).`}</p>
      </div>
    )
  }

  return (
    <div className={cn('absolute inset-0', GESTURE_HINT, ATTRIBUTION)}>
      <div ref={containerRef} className="h-full w-full" />
      {hover ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 max-w-60 rounded-md border bg-popover px-3 py-2 text-popover-foreground shadow-md"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          <p className="text-sm font-medium">{hover.name}</p>
          <p className="text-xs tabular-nums text-muted-foreground">{formatAdvancedMapAnalyticsSeriesValue(data.activeSeriesDisplayValues?.get(hover.code), data.activeUnit)}</p>
        </div>
      ) : null}
    </div>
  )
}
