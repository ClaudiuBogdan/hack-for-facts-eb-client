import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { GeoJsonObject } from 'geojson'
import { defaultMapFilters } from '@/schemas/map-filters'
import { InteractiveMap } from './InteractiveMap'
import { supportsWebGl2 } from './webgl-support'

// MapLibre without WebGL 2, as of 6.0: the constructor returns a map with no painter, and `remove()` reads it.
const built = vi.hoisted(() => ({ count: 0, painter: false }))
vi.mock('maplibre-gl', () => {
  class HalfBuiltMap {
    constructor() {
      built.count++
    }
    addControl() {}
    once() {}
    on() {}
    off() {}
    remove() {
      if (!built.painter) throw new TypeError("Cannot read properties of undefined (reading 'destroy')")
    }
  }
  class Popup {
    remove() {}
  }
  return { Map: HalfBuiltMap, NavigationControl: class {}, Popup, setWorkerUrl: () => undefined, addProtocol: () => undefined }
})
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }))
vi.mock('pmtiles', () => ({ Protocol: class {} }))
vi.mock('./webgl-support', () => ({ supportsWebGl2: vi.fn(() => false) }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: null }) }))
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }))

/** Two square places side by side: the first covers the middle of the map, the second lies east of it. */
const square = (natcode: string, west: number) => ({
  type: 'Feature',
  properties: { natcode, name: `Place ${natcode}`, county: 'Cluj' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [west, 45],
        [west + 2, 45],
        [west + 2, 47],
        [west, 47],
        [west, 45],
      ],
    ],
  },
})
const GEOMETRY = { type: 'FeatureCollection', features: [square('1', 24), square('2', 26)] } as unknown as GeoJsonObject

/** jsdom draws nothing: a path is its points, and a hit is the box they span. */
class PathStub {
  readonly points: Array<readonly [number, number]> = []
  moveTo(x: number, y: number) {
    this.points.push([x, y])
  }
  lineTo(x: number, y: number) {
    this.points.push([x, y])
  }
  closePath() {}
}
const fills: string[] = []
function contextStub() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
    stroke: vi.fn(),
    fill() {
      fills.push(this.fillStyle)
    },
    fillStyle: '',
    isPointInPath: (path: PathStub, x: number, y: number) => {
      const xs = path.points.map(([px]) => px)
      const ys = path.points.map(([, py]) => py)
      return x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys)
    },
  }
}

function renderMap(props: Partial<ComponentProps<typeof InteractiveMap>> = {}) {
  return render(
    <InteractiveMap
      onFeatureClick={vi.fn()}
      getFeatureStyle={(feature) => ({ fillColor: feature.properties.natcode === '1' ? '#111111' : '#222222', fillOpacity: 1 })}
      heatmapData={[]}
      alwaysResolveFeatureStyle
      geoJsonData={GEOMETRY}
      mapViewType="UAT"
      center={[46, 25]}
      zoom={7}
      filters={defaultMapFilters}
      getTooltipContent={({ properties }) => `<b>${properties.name}</b>`}
      {...props}
    />,
  )
}

describe('InteractiveMap in a browser without WebGL 2', () => {
  beforeEach(() => {
    fills.length = 0
    built.count = 0
    built.painter = false
    vi.stubGlobal('Path2D', PathStub)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(contextStub as never)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800, height: 600 } as DOMRect)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // The half-built map threw while React removed the page, and the next page showed „Pagina s-a rupt".
  it('leaves the page without a crash, as it never builds the WebGL map', () => {
    const { unmount } = renderMap()
    expect(() => unmount()).not.toThrow()
    expect(built.count).toBe(0)
  })

  it('draws every place in its own colour', () => {
    renderMap()
    expect(fills).toEqual(expect.arrayContaining(['#111111', '#222222']))
  })

  it('shows the details of the place under the pointer, and opens it on a click', () => {
    const onFeatureClick = vi.fn()
    renderMap({ onFeatureClick })
    const map = screen.getByRole('img')
    fireEvent.pointerMove(map, { clientX: 400, clientY: 300, pointerType: 'mouse' })
    expect(screen.getByText('Place 1')).toBeInTheDocument()

    fireEvent.pointerDown(map, { clientX: 400, clientY: 300, button: 0 })
    fireEvent.pointerUp(map, { clientX: 400, clientY: 300, button: 0 })
    expect(onFeatureClick).toHaveBeenCalledTimes(1)
    expect(onFeatureClick.mock.calls[0][0]).toMatchObject({ natcode: '1' })
  })

  it('moves with a drag, which opens nothing, and tells the page where it is', () => {
    const onFeatureClick = vi.fn()
    const onViewChange = vi.fn()
    renderMap({ onFeatureClick, onViewChange })
    const map = screen.getByRole('img')
    fireEvent.pointerDown(map, { clientX: 400, clientY: 300, button: 0 })
    fireEvent.pointerMove(map, { clientX: 250, clientY: 300, pointerType: 'mouse' })
    fireEvent.pointerUp(map, { clientX: 250, clientY: 300, button: 0 })
    expect(onFeatureClick).not.toHaveBeenCalled()
    const [[lat, lng], zoom] = onViewChange.mock.calls[0]
    expect(lat).toBeCloseTo(46, 5)
    // 150 px west at zoom 7, on a world 512 × 2^7 px wide.
    expect(lng).toBeCloseTo(25 + (150 / (512 * 2 ** 7)) * 360, 5)
    expect(zoom).toBe(7)
  })

  it('zooms with its buttons, within the limits it is given', () => {
    const onViewChange = vi.fn()
    renderMap({ onViewChange, maxZoom: 8 })
    const closer = screen.getByRole('button', { name: 'Apropie' })
    fireEvent.click(closer)
    expect(onViewChange).toHaveBeenLastCalledWith([46, 25], 8)
    expect(closer).toBeDisabled()
  })

  it('keeps the WebGL map where the browser has it', () => {
    vi.mocked(supportsWebGl2).mockReturnValueOnce(true)
    built.painter = true
    const { container } = renderMap()
    expect(built.count).toBe(1)
    expect(container.querySelector('canvas')).toBeNull()
  })
})
