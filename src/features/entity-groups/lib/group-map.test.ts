import type { Feature, FeatureCollection } from 'geojson'
import { describe, expect, it } from 'vitest'

import { groupViewport } from './group-map'

const square = (natcode: string, [minLon, minLat, maxLon, maxLat]: readonly [number, number, number, number]): Feature => ({
  type: 'Feature',
  properties: { natcode },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [minLon, minLat],
        [maxLon, minLat],
        [maxLon, maxLat],
        [minLon, maxLat],
        [minLon, minLat],
      ],
    ],
  },
})

// Two far-apart members, roughly Timișoara and Constanța, plus a tiny shape.
const geoJson: FeatureCollection = {
  type: 'FeatureCollection',
  features: [square('TM-1', [21.15, 45.7, 21.3, 45.8]), square('CT-1', [28.55, 44.13, 28.68, 44.25]), square('XS-1', [25.0, 45.0, 25.01, 45.01])],
}

describe('groupViewport', () => {
  // The pair wants about 4.83 at 360 px; a floor of 5 would push the members to the map's edges.
  it('zooms below 5 on a 360 px phone so far-apart members fit', () => {
    const zoom = groupViewport(geoJson, ['TM-1', 'CT-1'], 360)?.mapZoom
    expect(zoom).toBeDefined()
    expect(zoom).toBeLessThan(5)
    expect(zoom).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the desktop zoom it had with the floor at 5', () => {
    const zoom = groupViewport(geoJson, ['TM-1', 'CT-1'], 1280)?.mapZoom
    expect(zoom).toBeCloseTo(5.8646, 3)
  })

  it('clamps a single small member to the maximum zoom', () => {
    expect(groupViewport(geoJson, ['XS-1'], 360)?.mapZoom).toBe(10)
  })
})
