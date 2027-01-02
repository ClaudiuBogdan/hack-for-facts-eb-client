import { describe, expect, it } from 'vitest'
import { foldCompactAttribution } from './compact-attribution'

/** MapLibre's side: the credits it made, compact and open on a narrow frame, and its resize event. */
function mapWith(classes: string) {
  const root = document.createElement('div')
  root.innerHTML = `<details class="maplibregl-ctrl-attrib ${classes}" open></details>`
  const credits = root.firstElementChild!
  const listeners: (() => void)[] = []
  foldCompactAttribution({ on: (_type, listener) => listeners.push(listener) }, root)
  return { credits, resizeTo: (next: string) => { credits.className = `maplibregl-ctrl-attrib ${next}`; listeners.forEach((listener) => listener()) } }
}
const NARROW = 'maplibregl-compact maplibregl-compact-show'

describe('foldCompactAttribution', () => {
  it('folds the credits of a narrow map at once, leaving the (i) button', () => {
    const { credits } = mapWith(NARROW)
    expect(credits).toHaveClass('maplibregl-compact')
    expect(credits).not.toHaveClass('maplibregl-compact-show')
  })

  it('leaves credits the reader opened while the map stays narrow', () => {
    const { credits, resizeTo } = mapWith(NARROW)
    resizeTo(NARROW)
    expect(credits).toHaveClass('maplibregl-compact-show')
  })

  it('leaves the full line of a wider map alone, and folds it once the map becomes narrow', () => {
    const { credits, resizeTo } = mapWith('')
    expect(credits.className).toBe('maplibregl-ctrl-attrib ')
    resizeTo(NARROW)
    expect(credits).not.toHaveClass('maplibregl-compact-show')
    resizeTo('')
    resizeTo(NARROW)
    expect(credits).not.toHaveClass('maplibregl-compact-show')
  })
})
