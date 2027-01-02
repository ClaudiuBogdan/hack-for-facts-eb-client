import { useRef } from 'react'
import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useMapInstance } from './map-engine'

type Handler = (event?: unknown) => void

const built = vi.hoisted(() => ({ maps: [] as { container: HTMLElement; fire: (type: string) => void; credits: () => Element }[] }))

vi.mock('@/components/maps/webgl-support', () => ({ supportsWebGl2: () => true }))
vi.mock('@/components/maps/interactive-map-prewarm', () => ({ prewarmInteractiveMap: () => {} }))
vi.mock('maplibre-gl', () => ({
  // MapLibre's side of the contract: on a narrow frame its credits are compact, and open.
  Map: class {
    touchZoomRotate = { disableRotation: () => {} }
    cooperativeGestures = { enable: () => {}, disable: () => {} }
    constructor({ container }: { container: HTMLElement }) {
      const handlers = new Map<string, Handler[]>()
      this.on = (type, handler) => void handlers.set(type, [...(handlers.get(type) ?? []), handler])
      container.innerHTML = '<details class="maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show" open></details>'
      built.maps.push({ container, fire: (type) => handlers.get(type)?.forEach((handler) => handler()), credits: () => container.querySelector('.maplibregl-ctrl-attrib')! })
    }
    on: (type: string, handler: Handler) => void
    getZoom = () => 6
    cameraForBounds = () => ({ zoom: 6 })
    setMinZoom() {}
    setMaxBounds() {}
    addSource() {}
    addLayer() {}
    remove() {}
  },
}))

const WORDS = { windows: '', mac: '', mobile: '', title: '', attributionToggle: '', boundaries: '' }

function Frame() {
  const ref = useRef<HTMLDivElement | null>(null)
  useMapInstance(ref, WORDS)
  return <div ref={ref} />
}

describe('useMapInstance', () => {
  beforeEach(() => {
    built.maps.length = 0
  })

  it('folds the credits of a narrow map from the start, before it has loaded, and leaves them open once the reader opens them', () => {
    render(<Frame />)
    const [map] = built.maps
    expect(map!.credits()).toHaveClass('maplibregl-compact')
    expect(map!.credits()).not.toHaveClass('maplibregl-compact-show')
    map!.credits().classList.add('maplibregl-compact-show')
    act(() => {
      map!.fire('load')
      map!.fire('resize')
    })
    expect(map!.credits()).toHaveClass('maplibregl-compact-show')
  })
})
