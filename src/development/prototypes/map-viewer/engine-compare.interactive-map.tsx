import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import { InteractiveMap, __interactiveMapMapLibreTestUtils } from '@/components/maps/InteractiveMap'
import { MAP_ANALYTICS_MIN_ZOOM } from '@/features/advanced-map-analytics/map-viewport-utils'
import { defaultMapFilters } from '@/schemas/map-filters'
import type { EngineProps } from './engine-compare.frame'

/**
 * Variant A: today's `InteractiveMap`, fed as the public view feeds it
 * (`map-analytics-public-view.tsx`), except for the start view (Romania
 * fitted to the frame, as in B) and the click, which opens no details panel.
 * Loaded lazily, as the public view loads it.
 */

const MAIN_SOURCE_ID = __interactiveMapMapLibreTestUtils.sourceIds.main

type Fire = maplibregl.Map['fire']

/**
 * `InteractiveMap` hands out neither its MapLibre map nor its events, so its
 * first idle is read by shadowing `Map.prototype.fire` while this variant is
 * mounted: the first `idle` of a map inside `frame` whose UAT source has
 * features (an idle before the data is set is an empty map). Restored at that
 * idle or on unmount, whichever comes first.
 */
function watchFirstDrawnIdle({ frame, onIdle }: { readonly frame: HTMLElement; readonly onIdle: () => void }): () => void {
  const prototype = maplibregl.Map.prototype
  const hadOwnFire = Object.prototype.hasOwnProperty.call(prototype, 'fire')
  const original = prototype.fire
  const restore = () => {
    if (prototype.fire !== patched) return
    if (hadOwnFire) prototype.fire = original
    else Reflect.deleteProperty(prototype, 'fire')
  }
  function patched(this: maplibregl.Map, ...args: Parameters<Fire>): ReturnType<Fire> {
    const result = original.apply(this, args)
    const [event] = args
    const type = typeof event === 'string' ? event : event.type
    if (type === 'idle' && frame.contains(this.getContainer()) && this.getSource(MAIN_SOURCE_ID) && this.querySourceFeatures(MAIN_SOURCE_ID).length > 0) {
      restore()
      onIdle()
    }
    return result
  }
  prototype.fire = patched
  return restore
}

export function InteractiveMapEngine({ data, camera, frameRef, onFirstIdle }: Readonly<EngineProps>) {
  const onFirstIdleRef = useRef(onFirstIdle)
  useEffect(() => {
    onFirstIdleRef.current = onFirstIdle
  })

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    return watchFirstDrawnIdle({ frame, onIdle: () => onFirstIdleRef.current() })
  }, [frameRef])

  return (
    <InteractiveMap
      onFeatureClick={ignoreFeatureClick}
      getFeatureStyle={data.getFeatureStyle}
      heatmapData={data.heatmapData}
      geoJsonData={data.geoJsonData}
      countyBoundaryGeoJsonData={data.countyBoundaryGeoJsonData}
      groupingBoundaryGeoJsonData={data.groupingBoundaryGeoJsonData}
      zoom={camera.zoom}
      minZoom={MAP_ANALYTICS_MIN_ZOOM}
      center={camera.center}
      mapViewType={data.mapViewType}
      filters={defaultMapFilters}
      mapHeight="100%"
      showLabels={data.showLabels}
      labelMode="active-series"
      activeSeriesValuesBySirutaCode={data.activeSeriesDisplayValues}
      activeRenderUnits={data.activeRenderUnits}
      activeSeriesUnit={data.activeUnit}
      showRoads={data.showRoads}
      showPopulationGrid={data.showPopulationGrid}
      onShowRoadsChange={data.setRoadsEnabled}
      onShowPopulationGridChange={data.setPopulationGridEnabled}
      getTooltipContent={data.getTooltipContent}
      mobilePanMode="pinch-zoom-until-unlocked"
      preferCanvasRenderer={false}
    />
  )
}

function ignoreFeatureClick() {}
