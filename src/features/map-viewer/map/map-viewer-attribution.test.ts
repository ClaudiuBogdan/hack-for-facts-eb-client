import { describe, expect, it } from 'vitest'
import { collapseNewCompactAttribution } from './map-viewer-attribution'

function frame(classes: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = `<details class="maplibregl-ctrl maplibregl-ctrl-attrib ${classes}" open></details>`
  return root
}
const credits = (root: HTMLElement) => root.querySelector('.maplibregl-ctrl-attrib')!

describe('collapseNewCompactAttribution', () => {
  it('closes the credits MapLibre has just made compact (a frame up to 640 px), leaving the (i) button', () => {
    const root = frame('maplibregl-compact maplibregl-compact-show')
    expect(collapseNewCompactAttribution({ root, wasCompact: false })).toBe(true)
    expect(credits(root)).toHaveClass('maplibregl-compact')
    expect(credits(root)).not.toHaveClass('maplibregl-compact-show')
  })

  it('leaves credits the reader opened while they stay compact', () => {
    const root = frame('maplibregl-compact maplibregl-compact-show')
    expect(collapseNewCompactAttribution({ root, wasCompact: true })).toBe(true)
    expect(credits(root)).toHaveClass('maplibregl-compact-show')
  })

  it('leaves the full credits of a wider frame alone', () => {
    const root = frame('')
    expect(collapseNewCompactAttribution({ root, wasCompact: true })).toBe(false)
    expect(credits(root).className).toBe('maplibregl-ctrl maplibregl-ctrl-attrib ')
  })
})
