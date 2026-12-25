import { at, CARD_HEIGHT, CARD_WIDTH } from './kit'

/**
 * The country as a card draws it: one place lit among its neighbours. The shapes of all localities and counties come from
 * one small file (`public/assets/share/places.json`, written by `yarn share:places` from the boundaries the maps use), read
 * once by the drawing process.
 */

/** Closed rings of a shape on the file's grid: the first point, then the step to each next one. */
type Rings = readonly (readonly number[])[]
export type PlacesFile = {
  readonly source: readonly string[]
  /** By SIRUTA code: communes, towns, municipalities, and Bucharest twice, whole and by its six sectors. */
  readonly localities: Readonly<Record<string, Rings>>
  /** By the county's two letters. */
  readonly counties: Readonly<Record<string, Rings>>
}

/** A place on the map: a locality by its SIRUTA code, a county by its letters. Never by its name: seven communes are called Fântânele. */
export type PlaceKey = { readonly level: 'locality' | 'county'; readonly code: string }

type Point = readonly [number, number]
type Box = { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
type Shape = { readonly code: string; readonly rings: readonly (readonly Point[])[]; readonly box: Box }
export type Places = Readonly<Record<PlaceKey['level'], ReadonlyMap<string, Shape>>>

/** The capital's shape is that of its sectors together: it is drawn as itself, never as a neighbour. */
export const CAPITAL = '179132'

function unpack(code: string, packed: Rings): Shape {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  const rings = packed.map((steps) => {
    const ring: Point[] = []
    let x = 0
    let y = 0
    for (let i = 0; i < steps.length; i += 2) {
      x += steps[i]!
      y += steps[i + 1]!
      ring.push([x, y])
      box.x0 = Math.min(box.x0, x)
      box.y0 = Math.min(box.y0, y)
      box.x1 = Math.max(box.x1, x)
      box.y1 = Math.max(box.y1, y)
    }
    return ring
  })
  return { code, rings, box }
}

const level = (shapes: Readonly<Record<string, Rings>>) => new Map(Object.entries(shapes).map(([code, rings]) => [code, unpack(code, rings)]))

/** The country when its file cannot be read: no place has a shape. */
export const NO_PLACES: Places = { locality: new Map(), county: new Map() }

export function readPlaces(file: PlacesFile): Places {
  return { locality: level(file.localities), county: level(file.counties) }
}

/** What is drawn of a neighbour: the card and a little around it, so that its cut edges stay out of sight. */
const VIEW: Box = { x0: -40, y0: -40, x1: CARD_WIDTH + 40, y1: CARD_HEIGHT + 40 }

/** A ring cut to `VIEW`, side by side (Sutherland and Hodgman). Moving far points to the edge instead would bend the borders in sight. */
function clip(ring: readonly Point[]): readonly Point[] {
  const sides: readonly [axis: 0 | 1, limit: number, sign: 1 | -1][] = [[0, VIEW.x0, 1], [0, VIEW.x1, -1], [1, VIEW.y0, 1], [1, VIEW.y1, -1]]
  return sides.reduce<readonly Point[]>((points, [axis, limit, sign]) => {
    const inside = (point: Point) => (point[axis] - limit) * sign >= 0
    return points.flatMap((to, i) => {
      const from = points[(i + points.length - 1) % points.length]!
      if (inside(from) === inside(to)) return inside(to) ? [to] : []
      const part = (limit - from[axis]) / (to[axis] - from[axis])
      const cut: Point = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]
      return inside(to) ? [cut, to] : [cut]
    })
  }, ring)
}

/** Points nearer than this to the last one add weight and nothing to see. */
const NEAR = 1.2

function outline(ring: readonly Point[]): string {
  let last: Point = [Number.NEGATIVE_INFINITY, 0]
  const kept = ring.filter((point) => {
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < NEAR) return false
    last = point
    return true
  })
  return kept.length > 2 ? `M${kept.map(([x, y]) => at(x, y)).join('L')}Z` : ''
}

/** More neighbours than this are a crowd; the places with so many are one or two in a hundred. */
const CROWD = 120

const over = (a: Box, b: Box) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0

/**
 * The place as large as `slot` holds it, in the middle of it, and around it, at the same scale, its neighbours: counties
 * around a county, localities around a locality. A long and narrow locality is small on the card and has hundreds of
 * neighbours, whose borders would be a net over the words: around it stand the counties. Null for a place without a shape.
 */
export function placeOnMap(places: Places, { level: kind, code }: PlaceKey, slot: Box): { readonly home: string; readonly around: string } | null {
  const shapes = places[kind]
  const home = shapes.get(code)
  if (!home) return null
  const { box } = home
  const k = Math.min((slot.x1 - slot.x0) / (box.x1 - box.x0), (slot.y1 - slot.y0) / (box.y1 - box.y0))
  const dx = (slot.x0 + slot.x1 - k * (box.x0 + box.x1)) / 2
  const dy = (slot.y0 + slot.y1 - k * (box.y0 + box.y1)) / 2
  const draw = (shape: Shape) => shape.rings.map((ring) => outline(clip(ring.map(([x, y]) => [x * k + dx, y * k + dy] as const)))).join('')
  const seen: Box = { x0: (VIEW.x0 - dx) / k, y0: (VIEW.y0 - dy) / k, x1: (VIEW.x1 - dx) / k, y1: (VIEW.y1 - dy) / k }
  const inSight = (level: PlaceKey['level']) => [...places[level].values()].filter((shape) => shape !== home && shape.code !== CAPITAL && over(shape.box, seen))
  const neighbours = inSight(kind)
  return { home: draw(home), around: (neighbours.length > CROWD ? inSight('county') : neighbours).map(draw).join('') }
}
