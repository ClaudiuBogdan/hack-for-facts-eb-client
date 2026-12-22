import { describe, expect, it } from 'vitest'
import { HALF, rankedPlaces, separateCircles } from './d01.half.data'
import * as dots from './d01.morph.dots'
import { GRID } from './map-style'

describe('half of the 2021 census population', () => {
  const ranking = rankedPlaces(dots)
  it('crosses half with locality 204, using unrounded counts', () => {
    expect(HALF.places).toBe(204)
    expect(ranking[202]?.cumulative).toBe(9_518_979)
    expect(ranking[203]?.cumulative).toBe(9_529_215)
    expect(9_518_979 * 2).toBeLessThan(HALF.allPeople)
    expect(HALF.population * 2).toBeGreaterThanOrEqual(HALF.allPeople)
  })

  it('keeps the original anchors and makes all the proportional circles individually visible', () => {
    const places = separateCircles(ranking.slice(0, HALF.places))
    expect(places).toHaveLength(HALF.places)
    for (const [index, place] of places.entries()) {
      expect(place.anchorX).toBe(ranking[index]?.x)
      expect(place.anchorY).toBe(ranking[index]?.y)
      expect(place.radius).toBe(ranking[index]?.radius)
      expect(place.x - place.radius).toBeGreaterThanOrEqual(0)
      expect(place.y - place.radius).toBeGreaterThanOrEqual(0)
      expect(place.x + place.radius).toBeLessThanOrEqual(GRID.width)
      expect(place.y + place.radius).toBeLessThanOrEqual(GRID.height)
      expect(places.slice(0, index).some((other) =>
        Math.hypot(place.x - other.x, place.y - other.y) < place.radius + other.radius,
      )).toBe(false)
    }
  })
})
