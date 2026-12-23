import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { GeoJsonObject } from 'geojson'
import { InteractiveMap } from './InteractiveMap'
import { defaultMapFilters } from '@/schemas/map-filters'

/** Any MapLibre object: every property is another one, every call returns one; the map never loads. */
function inert(): unknown {
  // A function target, so that `new` works on it too.
  return new Proxy(function inertTarget() {}, {
    get: (_target, property) => (property === 'then' ? undefined : property === Symbol.toPrimitive ? () => 0 : inert()),
    apply: () => inert(),
    construct: () => inert() as object,
  })
}

vi.mock('maplibre-gl', () => ({
  Map: inert(),
  NavigationControl: inert(),
  Popup: inert(),
  setWorkerUrl: () => undefined,
  addProtocol: () => undefined,
}))
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }))
vi.mock('./webgl-support', () => ({ supportsWebGl2: () => true }))
vi.mock('pmtiles', () => ({ Protocol: inert() }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: null }) }))
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }))

const GEOMETRY: GeoJsonObject = { type: 'FeatureCollection', features: [] } as GeoJsonObject

function renderMap(props: Partial<ComponentProps<typeof InteractiveMap>> = {}) {
  return render(
    <InteractiveMap onFeatureClick={vi.fn()} getFeatureStyle={() => ({})} heatmapData={[]} geoJsonData={GEOMETRY} mapViewType="UAT" filters={defaultMapFilters} {...props} />,
  )
}

describe('InteractiveMap, the county outlines layer', () => {
  it('sits beside roads and the population grid in the map editor, and calls its handler', () => {
    const onShowCountyLinesChange = vi.fn()
    const { rerender } = renderMap({ showCountyLines: false, onShowCountyLinesChange })

    expect(screen.getByRole('button', { name: 'Show roads' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show population grid' })).toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: 'Show county outlines' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(toggle)
    expect(onShowCountyLinesChange).toHaveBeenCalledWith(true)

    rerender(
      <InteractiveMap
        onFeatureClick={vi.fn()}
        getFeatureStyle={() => ({})}
        heatmapData={[]}
        geoJsonData={GEOMETRY}
        mapViewType="UAT"
        filters={defaultMapFilters}
        showCountyLines
        onShowCountyLinesChange={onShowCountyLinesChange}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hide county outlines' }))
    expect(onShowCountyLinesChange).toHaveBeenLastCalledWith(false)
  })

  it('is disabled while the map is on counties', () => {
    const onShowCountyLinesChange = vi.fn()
    renderMap({ mapViewType: 'County', showCountyLines: true, onShowCountyLinesChange })

    const toggle = screen.getByRole('button', { name: 'Hide county outlines' })
    expect(toggle).toBeDisabled()
    fireEvent.click(toggle)
    expect(onShowCountyLinesChange).not.toHaveBeenCalled()
  })

  it('is not there for the public viewer, which passes no handler', () => {
    renderMap()

    expect(screen.getByRole('button', { name: 'Show roads' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /county outlines/ })).toBeNull()
  })
})
