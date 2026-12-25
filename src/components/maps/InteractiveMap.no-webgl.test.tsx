import { useState, type ComponentProps } from 'react'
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
const strokes: Array<{ readonly color: string; readonly px: number }> = []
function contextStub() {
  return {
    scale: 1,
    setTransform(scale: number) {
      this.scale = scale
    },
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
    stroke() {
      strokes.push({ color: this.strokeStyle, px: this.lineWidth * this.scale })
    },
    fill() {
      fills.push(this.fillStyle)
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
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
    strokes.length = 0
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

  // The legend sits at the bottom of the map, over the details.
  it('opens the details below the pointer in the upper half of the map, and above it in the lower half', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100)
    renderMap()
    const map = screen.getByRole('img')
    const topOf = (y: number) => {
      fireEvent.pointerMove(map, { clientX: 400, clientY: y, pointerType: 'mouse' })
      return Number(/, (-?[\d.]+)px\)/.exec(screen.getByText('Place 1').parentElement?.style.transform ?? '')?.[1])
    }
    expect(topOf(200)).toBe(212)
    expect(topOf(400)).toBe(288)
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

  it('reads colours given as CSS variables, which a canvas ignores', () => {
    document.documentElement.style.setProperty('--test-border', '#8a8a84')
    renderMap({ getFeatureStyle: () => ({ color: 'var(--test-border)', weight: 1, fillColor: 'var(--test-missing)', fillOpacity: 1 }) })
    expect(new Set(strokes.map(({ color }) => color))).toEqual(new Set(['#8a8a84']))
    expect(new Set(fills)).toEqual(new Set(['#f0f0f0']))
  })

  it('fills in what a page leaves out of a style, as the WebGL map does', () => {
    renderMap({ zoom: 9, getFeatureStyle: () => ({}) })
    expect(new Set(fills)).toEqual(new Set(['#f0f0f0']))
    expect(strokes[0]).toEqual({ color: '#cccccc', px: 1 })
  })

  it('thins the borders of places over the whole country, not the county outlines', () => {
    renderMap({ zoom: 6, getFeatureStyle: () => ({ color: '#aaaaaa', weight: 2 }), countyBoundaryGeoJsonData: GEOMETRY })
    const width = (color: string) => strokes.find((stroke) => stroke.color === color)?.px
    expect(width('#aaaaaa')).toBeCloseTo(0.5)
    expect(width('#6b7280')).toBeCloseTo(1.9)
  })

  describe('in a page that passes the view back, as the entity page does', () => {
    /** Rounds the zoom to 0.1, as the map analytics page does. */
    function Page({ onView, zoom: opened = 7 }: { readonly onView: (zoom: number) => void; readonly zoom?: number }) {
      const [view, setView] = useState<{ readonly center: [number, number]; readonly zoom: number }>({ center: [46, 25], zoom: opened })
      return (
        <>
          <button onClick={() => setView({ center: [46, 25], zoom: opened })}>Recentre</button>
          <InteractiveMap
            onFeatureClick={vi.fn()}
            getFeatureStyle={() => ({})}
            heatmapData={[]}
            geoJsonData={GEOMETRY}
            mapViewType="UAT"
            filters={defaultMapFilters}
            center={view.center}
            zoom={view.zoom}
            onViewChange={(center, zoom) => {
              onView(zoom)
              setView({ center, zoom: Math.round(zoom * 10) / 10 })
            }}
          />
        </>
      )
    }
    const drag = (map: HTMLElement, x: number) => {
      fireEvent.pointerDown(map, { clientX: 400, clientY: 300, button: 0, pointerId: 1 })
      fireEvent.pointerMove(map, { clientX: x, clientY: 300, pointerId: 1 })
      fireEvent.pointerUp(map, { clientX: x, clientY: 300, button: 0, pointerId: 1 })
    }

    it('lets one finger move the map in every direction once zoomed in', () => {
      render(<Page onView={vi.fn()} />)
      const map = screen.getByRole('img')
      expect(map.style.touchAction).toBe('pan-y')
      fireEvent.click(screen.getByRole('button', { name: 'Apropie' }))
      expect(map.style.touchAction).toBe('none')
    })

    it('keeps its exact zoom when the page rounds it', () => {
      const onView = vi.fn()
      render(<Page onView={onView} zoom={7.04} />)
      const map = screen.getByRole('img')
      drag(map, 300)
      drag(map, 300)
      expect(onView.mock.calls).toEqual([[7.04], [7.04]])
    })

    it('goes back when the page asks for the same place again after a drag', () => {
      render(<Page onView={vi.fn()} />)
      const map = screen.getByRole('img')
      drag(map, -600)
      fireEvent.pointerMove(map, { clientX: 400, clientY: 300, pointerType: 'mouse' })
      expect(screen.queryByText(/Place 1/)).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Recentre' }))
      fireEvent.pointerMove(map, { clientX: 400, clientY: 300, pointerType: 'mouse' })
      expect(screen.getByText(/Place 1/)).toBeInTheDocument()
    })
  })

  it('goes back to a place asked for again, though the page never followed the drag', () => {
    const props = { onFeatureClick: vi.fn(), getFeatureStyle: () => ({}), heatmapData: [], geoJsonData: GEOMETRY, mapViewType: 'UAT' as const, filters: defaultMapFilters, zoom: 7 }
    const { rerender } = render(<InteractiveMap {...props} center={[46, 25]} />)
    const map = screen.getByRole('img')
    fireEvent.pointerDown(map, { clientX: 400, clientY: 300, button: 0 })
    fireEvent.pointerMove(map, { clientX: -600, clientY: 300 })
    fireEvent.pointerUp(map, { clientX: -600, clientY: 300, button: 0 })
    rerender(<InteractiveMap {...props} center={[46, 25]} />)
    fireEvent.pointerMove(map, { clientX: 400, clientY: 300, pointerType: 'mouse' })
    expect(screen.getByText(/Place 1/)).toBeInTheDocument()
  })

  it('does not jump when a second finger comes down', () => {
    const onViewChange = vi.fn()
    renderMap({ onViewChange })
    const map = screen.getByRole('img')
    fireEvent.pointerDown(map, { clientX: 300, clientY: 300, button: 0, pointerId: 1 })
    fireEvent.pointerDown(map, { clientX: 500, clientY: 300, button: 0, pointerId: 2 })
    fireEvent.pointerMove(map, { clientX: 301, clientY: 300, pointerId: 1 })
    fireEvent.pointerUp(map, { clientX: 301, clientY: 300, button: 0, pointerId: 1 })
    fireEvent.pointerUp(map, { clientX: 500, clientY: 300, button: 0, pointerId: 2 })
    expect(onViewChange).not.toHaveBeenCalled()
  })

  describe('under a finger', () => {
    const slide = (map: HTMLElement, by: number, pointerType = 'touch') => {
      fireEvent.pointerDown(map, { clientX: 400, clientY: 300, button: 0, pointerId: 1, pointerType })
      fireEvent.pointerMove(map, { clientX: 400 + by, clientY: 300, pointerId: 1, pointerType })
      fireEvent.pointerUp(map, { clientX: 400 + by, clientY: 300, button: 0, pointerId: 1, pointerType })
    }

    it('opens a place when the finger slips a little, where a mouse drags', () => {
      const onFeatureClick = vi.fn()
      renderMap({ onFeatureClick })
      const map = screen.getByRole('img')
      slide(map, 6)
      expect(onFeatureClick).toHaveBeenCalledTimes(1)
      slide(map, 6, 'mouse')
      expect(onFeatureClick).toHaveBeenCalledTimes(1)
    })

    it('stays where it is under a pinch', () => {
      const onViewChange = vi.fn()
      const onFeatureClick = vi.fn()
      renderMap({ onViewChange, onFeatureClick })
      const map = screen.getByRole('img')
      fireEvent.pointerDown(map, { clientX: 300, clientY: 300, button: 0, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerDown(map, { clientX: 500, clientY: 300, button: 0, pointerId: 2, pointerType: 'touch' })
      fireEvent.pointerMove(map, { clientX: 200, clientY: 300, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerMove(map, { clientX: 600, clientY: 300, pointerId: 2, pointerType: 'touch' })
      fireEvent.pointerUp(map, { clientX: 200, clientY: 300, button: 0, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerUp(map, { clientX: 600, clientY: 300, button: 0, pointerId: 2, pointerType: 'touch' })
      expect(onViewChange).not.toHaveBeenCalled()
      expect(onFeatureClick).not.toHaveBeenCalled()
    })

    // 8.3 - 1 is a hair over 7.3.
    it.each([7, 7.3])('goes back to where it opened when zoomed back out to %s', (zoom) => {
      const onViewChange = vi.fn()
      renderMap({ onViewChange, zoom })
      fireEvent.click(screen.getByRole('button', { name: 'Apropie' }))
      slide(screen.getByRole('img'), -200)
      expect(onViewChange.mock.lastCall?.[0][1]).toBeGreaterThan(25.1)
      fireEvent.click(screen.getByRole('button', { name: 'Depărtează' }))
      expect(onViewChange).toHaveBeenLastCalledWith([46, 25], zoom)
      expect(screen.getByRole('img').style.touchAction).toBe('pan-y')
    })

    // The entity page shows a spinner while it reads other figures, then builds the map again at the reader's view. A
    // dialog of the page can have had a map of its own in between.
    it('still moves, and still knows the way back, when the page builds it again zoomed in', () => {
      const onViewChange = vi.fn()
      const page = renderMap({ onViewChange })
      fireEvent.click(screen.getByRole('button', { name: 'Apropie' }))
      slide(screen.getByRole('img'), -200)
      const [center, zoom] = onViewChange.mock.lastCall as [[number, number], number]
      renderMap({ center: [45, 24], zoom: 6 }).unmount()
      page.unmount()

      renderMap({ onViewChange, center, zoom })
      expect(screen.getByRole('img').style.touchAction).toBe('none')
      slide(screen.getByRole('img'), -200)
      expect(onViewChange.mock.lastCall?.[0][1]).toBeGreaterThan(center[1] + 0.1)
      fireEvent.click(screen.getByRole('button', { name: 'Depărtează' }))
      expect(onViewChange).toHaveBeenLastCalledWith([46, 25], 7)
      expect(screen.getByRole('img').style.touchAction).toBe('pan-y')
    })

    // The PNRR page fits its map to the places with projects once it has read them.
    it('leaves the page its scroll when the page itself moves the map closer', () => {
      const props = { onFeatureClick: vi.fn(), getFeatureStyle: () => ({}), heatmapData: [], geoJsonData: GEOMETRY, mapViewType: 'UAT' as const, filters: defaultMapFilters }
      const { rerender } = render(<InteractiveMap {...props} center={[46, 25]} zoom={6} />)
      rerender(<InteractiveMap {...props} center={[46.5, 25.5]} zoom={9} />)
      expect(screen.getByRole('img').style.touchAction).toBe('pan-y')
    })
  })

  it('leaves the page without a crash when WebGL is there but MapLibre still fails to start', () => {
    vi.mocked(supportsWebGl2).mockReturnValueOnce(true)
    const { unmount } = renderMap()
    expect(built.count).toBe(1)
    expect(() => unmount()).not.toThrow()
  })

  it('keeps the WebGL map where the browser has it', () => {
    vi.mocked(supportsWebGl2).mockReturnValueOnce(true)
    built.painter = true
    const { container } = renderMap()
    expect(built.count).toBe(1)
    expect(container.querySelector('canvas')).toBeNull()
  })
})
