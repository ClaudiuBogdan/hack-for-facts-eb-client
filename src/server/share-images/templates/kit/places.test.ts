import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARD_HEIGHT, CARD_WIDTH } from './kit'
import { CAPITAL, placeOnMap, readPlaces, type PlacesFile } from './places'

const PLACES = readPlaces(JSON.parse(readFileSync('public/assets/share/places.json', 'utf8')) as PlacesFile)
const SLOT = { x0: 900, x1: 1160, y0: 44, y1: 366 }
const points = (path: string) => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])] as const)
const land = (code: string, level: 'locality' | 'county' = 'locality') => placeOnMap(PLACES, { level, code }, SLOT)

describe('the country\'s shapes (`yarn share:places`)', () => {
  it('has every locality and county of the boundaries the maps use', () => {
    const codes = (file: string, key: string) =>
      (JSON.parse(readFileSync(file, 'utf8')) as { features: { properties: Record<string, string> }[] }).features.map(({ properties }) => properties[key]!)
    const [localities, counties] = (JSON.parse(readFileSync('public/assets/share/places.json', 'utf8')) as PlacesFile).source as [string, string]
    const wanted = [...codes(localities, 'natcode'), CAPITAL]
    expect(wanted).toHaveLength(3187)
    expect(new Set(PLACES.locality.keys())).toEqual(new Set(wanted))
    expect(new Set(PLACES.county.keys())).toEqual(new Set(codes(counties, 'mnemonic')))
    expect(PLACES.county.size).toBe(42)
  })

  it('stays small enough to be read by every drawing process', () => {
    expect(readFileSync('public/assets/share/places.json').byteLength).toBeLessThan(500_000)
  })
})

describe('a place among its neighbours', () => {
  it('draws each place whole, as large as its room and in the middle of it', () => {
    for (const level of ['locality', 'county'] as const) {
      for (const code of PLACES[level].keys()) {
        const home = points(land(code, level)!.home)
        const [xs, ys] = [home.map(([x]) => x), home.map(([, y]) => y)]
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        const inside = x0 >= SLOT.x0 - 0.1 && x1 <= SLOT.x1 + 0.1 && y0 >= SLOT.y0 - 0.1 && y1 <= SLOT.y1 + 0.1
        // One side of its room is filled, but for the points left out as too near to the last one.
        const fills = Math.min(SLOT.x1 - SLOT.x0 - (x1 - x0), SLOT.y1 - SLOT.y0 - (y1 - y0)) < 3
        const centred = Math.abs(x0 + x1 - SLOT.x0 - SLOT.x1) < 5 && Math.abs(y0 + y1 - SLOT.y0 - SLOT.y1) < 5
        if (!inside || !fills || !centred) throw new Error(`${level} ${code}: ${[x0, x1, y0, y1].join()}`)
      }
    }
  })

  it('keeps all of a neighbour\'s points near the card and its borders where they are', () => {
    // Cluj-Napoca; its neighbour Florești reaches past the card.
    const { around } = land('54975')!
    for (const [x, y] of points(around)) {
      expect(x).toBeGreaterThanOrEqual(-60)
      expect(x).toBeLessThanOrEqual(CARD_WIDTH + 60)
      expect(y).toBeGreaterThanOrEqual(-60)
      expect(y).toBeLessThanOrEqual(CARD_HEIGHT + 60)
    }
    // A border both share: the two outlines meet at points of the same place.
    const home = new Set(points(land('54975')!.home).map(String))
    expect(points(around).filter((point) => home.has(String(point))).length).toBeGreaterThan(20)
  })

  it('cuts a long border at the edge of the picture instead of bending it', () => {
    const square = (x: number, size: number) => [[x, 0, size, 0, 0, size, -size, 0]]
    // The neighbour's upper border falls 1 in 10 over a hundred times the place's width: at the card's edge it must still do so.
    const places = readPlaces({ source: [], localities: { '1': square(0, 10), '2': [[10, 0, 1000, 100, 0, 1000, -1000, 0]] }, counties: {} })
    const { around } = placeOnMap(places, { level: 'locality', code: '1' }, { x0: 0, x1: 100, y0: 100, y1: 200 })!
    expect(points(around)).toContainEqual([100, 100])
    expect(points(around)).toContainEqual([CARD_WIDTH + 40, 100 + (CARD_WIDTH + 40 - 100) / 10])
  })

  it('draws the capital from its six sectors, never as a neighbour over them', () => {
    expect(land(CAPITAL)!.home.match(/Z/g)).toHaveLength(6)
    const sector = land('179141')!
    const shapes = sector.around.split('Z').map((shape) => points(shape))
    // Its western border with the country is drawn once, by the sector itself, not again by the whole capital.
    const own = points(sector.home).map(String)
    expect(Math.max(...shapes.map((shape) => shape.filter((point) => own.includes(String(point))).length))).toBeLessThan(own.length)
  })

  it('stands counties around a place whose neighbours would be a crowd', () => {
    // Mărașu, on two islands of the Danube: 500 localities in sight.
    const { around } = land('43493')!
    expect(around.match(/Z/g)!.length).toBeLessThan(40)
    expect(around).not.toBe('')
  })

  it('has none for a code without a shape', () => {
    expect(land('1')).toBeNull()
    expect(land('XX', 'county')).toBeNull()
  })
})
