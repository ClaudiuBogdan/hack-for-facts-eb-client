/**
 * The geometry of the study's cover city, computed once when the module loads:
 * an 11×11 plan of tiles, every solid built in plan coordinates (`u` along the
 * rows, `v` along the columns, `z` up) and projected 2:1 onto the page.
 *
 * Nothing here is data: no building stands for a locality and no height for a
 * value. The plan only places a dense city inside the square of its
 * administrative limit, houses and new blocks around it, and scattered houses,
 * fields and woods farther out.
 *
 * Three things keep the drawing cheap:
 * - Solids that do not overlap on the page share paths. Each solid gets a
 *   layer one above the deepest solid it covers, and a layer is drawn as one
 *   path per colour, one per tone and one for its windows.
 * - The lit windows are drawn last, in a few shared paths, so only windows
 *   that nothing later covers may light up, and a window wholly behind a later
 *   wall is not drawn at all. That is decided here, not in the browser.
 * - Paths are written in tenths of a unit with relative moves between points
 *   that were rounded first, so they are short and nothing drifts.
 */

/** Half the width and half the height of one ground tile (a 2:1 diamond). */
const A = 22
const B = 11
const SIZE = 11
/** The thickness of the slab the scene stands on. */
const SLAB = 7

/**
 * One character per tile. Inside the limit: `b`/`B` blocks of flats, `S` a long
 * slab, `T` a tower with a setback, `G` an office tower, `o` an old-town house,
 * `c` the church, `p` the square. Around it: `h`/`H` houses with a fenced yard,
 * `n` a new block of flats. Farther: `v` a house, `f` a field, `t` a conifer,
 * `r` two trees, `w` a wood.
 *
 * The tiles just past the limit's two near edges stay mostly low or empty, so
 * the dashed line is read along its whole length.
 */
const PLAN = [
  '.fw..v..t.f',
  '.v..hh.r...',
  't..hHnh.n.w',
  '..hbBSBbr..',
  'f.hBTGSbnh.',
  '.hnbTSBB.H.',
  'v.HBSBcoh.t',
  '.rhbboop.r.',
  't.nh.Hr..h.',
  '.wf.n.h.hH.',
  'fv.t..f.v.r',
] as const

/** Floors of the city's blocks, as hexadecimal digits, for rows and columns 3–7 of the plan. */
const FLOORS = ['46864', '6ac84', '59765', '67500', '44000'] as const

/** The tiles inside the administrative limit: the square the dashed line draws. */
const LIMIT = { from: 3, to: 8 } as const

/** How many groups of windows switch on and off; each is one animated element. */
export const LIGHT_GROUPS = 8

type Point = readonly [number, number]
type Outline = readonly Point[]

export type SceneFill = 'core' | 'surroundings' | 'rest' | 'conifer' | 'leaf'
/** Tones laid over a solid's colour, lightest to darkest: a pale wall, a roof, the lit wall, the shaded wall. */
export type SceneTone = 'pale' | 'top' | 'half' | 'shade'

const FILLS: readonly SceneFill[] = ['core', 'surroundings', 'rest', 'conifer', 'leaf']
const TONES: readonly SceneTone[] = ['pale', 'top', 'half', 'shade']

interface Face {
  /** A convex outline; also what the overlap tests read. */
  readonly points: Outline
  readonly tones: readonly SceneTone[]
  /** A curved outline to draw instead of `points`. */
  readonly d?: string
}

interface Pane {
  /** Bottom left, top left, top right, bottom right. */
  readonly points: readonly [Point, Point, Point, Point]
  /** In [0, 1), from the tile and the pane's place on its wall: decides whether and when it lights. */
  readonly chance: number
}

interface Solid {
  readonly fill: SceneFill
  readonly faces: readonly Face[]
  /** The silhouette, when it is shorter to write than the faces one by one. */
  readonly hull?: Outline
  readonly panes: readonly Pane[]
  /** Past the limit's two near edges: drawn after the near half of the dashed line. */
  readonly front: boolean
}

interface Rect {
  readonly u0: number
  readonly u1: number
  readonly v0: number
  readonly v1: number
}

/** A point of the plan on the page. */
function at(u: number, v: number, z = 0): Point {
  return [(u - v) * A, (u + v) * B - z]
}

/** A length in tenths of a unit, as text: no leading zero. */
function tenths(value: number): string {
  return String(value / 10).replace(/^(-?)0\./, '$1.')
}

function pair(x: number, y: number): string {
  return `${tenths(x)}${y < 0 ? '' : ' '}${tenths(y)}`
}

/**
 * Outlines as one path: every point is rounded to a tenth first and then
 * written relative to the one before, so the path is short and exact.
 */
function encode(outlines: readonly Outline[], closed = true): string {
  let d = ''
  let [fromX, fromY] = [0, 0]
  outlines.forEach((outline, index) => {
    const points = outline.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)] as const)
    const [startX, startY] = points[0] ?? [0, 0]
    d += index === 0 ? `M${pair(startX, startY)}` : `m${pair(startX - fromX, startY - fromY)}`
    let [x, y] = [startX, startY]
    let drawing = false
    for (const [nextX, nextY] of points.slice(1)) {
      const dx = nextX - x
      const dy = nextY - y
      if (dx === 0 && dy === 0) continue
      if (dx === 0) d += `v${tenths(dy)}`
      else if (dy === 0) d += `h${tenths(dx)}`
      else d += `${drawing ? (dx < 0 ? '' : ' ') : 'l'}${pair(dx, dy)}`
      drawing = dx !== 0 && dy !== 0
      x = nextX
      y = nextY
    }
    if (closed) d += 'z'
    // A closed outline leaves the pen at its start; an open one at its end.
    fromX = closed ? startX : x
    fromY = closed ? startY : y
  })
  return d
}

/** A repeatable number in [0, 1) from integers: the server and the browser must draw the same city. */
function chance(...keys: readonly number[]): number {
  let hash = 2166136261
  for (const key of keys) {
    hash ^= key + 0x9e3779b9 + (hash << 6) + (hash >>> 2)
    hash = Math.imul(hash, 16777619)
  }
  hash ^= hash >>> 15
  hash = Math.imul(hash, 2246822507)
  hash ^= hash >>> 13
  return (hash >>> 0) / 4294967296
}

/** A rectangle inside tile (i, j): its size as a share of the tile, and where its centre sits. */
function rect(i: number, j: number, su: number, sv: number, cu = 0.5, cv = 0.5): Rect {
  return { u0: i + cu - su / 2, u1: i + cu + su / 2, v0: j + cv - sv / 2, v1: j + cv + sv / 2 }
}

type Shape = Pick<Solid, 'faces' | 'hull'>

/**
 * A box: the wall facing the light (left on the page), the wall turned away
 * from it (right) and the top. The top is the lightest, and even the lit wall
 * is a step darker than the solid's colour, so a lit window stands out on it.
 * `rim` leaves a lighter edge around a flat roof.
 */
function box(r: Rect, z0: number, z1: number, pale = false, rim = 0): Shape {
  const { u0, u1, v0, v1 } = r
  const faces: Face[] = [
    { points: [at(u0, v1, z0), at(u0, v1, z1), at(u1, v1, z1), at(u1, v1, z0)], tones: pale ? ['pale'] : ['half'] },
    { points: [at(u1, v1, z0), at(u1, v1, z1), at(u1, v0, z1), at(u1, v0, z0)], tones: pale ? ['pale', 'shade'] : ['shade'] },
    { points: [at(u0, v1, z1), at(u0, v0, z1), at(u1, v0, z1), at(u1, v1, z1)], tones: ['top'] },
  ]
  if (rim > 0) {
    faces.push({
      points: [at(u0 + rim, v1 - rim, z1), at(u0 + rim, v0 + rim, z1), at(u1 - rim, v0 + rim, z1), at(u1 - rim, v1 - rim, z1)],
      tones: ['half'],
    })
  }
  return { faces, hull: [at(u0, v1, z0), at(u0, v1, z1), at(u0, v0, z1), at(u1, v0, z1), at(u1, v0, z0), at(u1, v1, z0)] }
}

/** Two walls under a pitched roof: the slope and the gable the reader sees. `along` is the ridge's direction. */
function gabled(r: Rect, wall: number, rise: number, along: 'u' | 'v', pale: boolean): Shape {
  const { u0, u1, v0, v1 } = r
  const walls = box(r, 0, wall, pale).faces.slice(0, 2)
  const top = wall + rise
  if (along === 'u') {
    const vm = (v0 + v1) / 2
    return {
      faces: [
        ...walls,
        { points: [at(u0, v1, wall), at(u0, vm, top), at(u1, vm, top), at(u1, v1, wall)], tones: ['top'] },
        { points: [at(u1, v1, wall), at(u1, vm, top), at(u1, v0, wall)], tones: pale ? ['pale', 'shade'] : ['shade'] },
      ],
      hull: [at(u0, v1), at(u0, v1, wall), at(u0, vm, top), at(u1, vm, top), at(u1, v0, wall), at(u1, v0), at(u1, v1)],
    }
  }
  const um = (u0 + u1) / 2
  return {
    faces: [
      ...walls,
      { points: [at(u0, v1, wall), at(um, v1, top), at(u1, v1, wall)], tones: pale ? ['pale'] : ['half'] },
      // The slope turned from the light keeps the solid's own colour: between the lit slope and a wall.
      { points: [at(u1, v1, wall), at(um, v1, top), at(um, v0, top), at(u1, v0, wall)], tones: [] },
    ],
    hull: [at(u0, v1), at(u0, v1, wall), at(um, v1, top), at(um, v0, top), at(u1, v0, wall), at(u1, v0), at(u1, v1)],
  }
}

/** Two pale walls under a hipped roof with a short ridge along `u`; `ridge` 0 makes a pyramid. */
function hipped(r: Rect, wall: number, rise: number, ridge: number): Shape {
  const { u0, u1, v0, v1 } = r
  const vm = (v0 + v1) / 2
  const um = (u0 + u1) / 2
  const back = at(um - ridge / 2, vm, wall + rise)
  const front = at(um + ridge / 2, vm, wall + rise)
  return {
    faces: [
      ...box(r, 0, wall, true).faces.slice(0, 2),
      { points: [at(u0, v1, wall), back, front, at(u1, v1, wall)], tones: ['top'] },
      { points: [at(u1, v1, wall), front, at(u1, v0, wall)], tones: [] },
    ],
    hull: [at(u0, v1), at(u0, v1, wall), back, front, at(u1, v0, wall), at(u1, v0), at(u1, v1)],
  }
}

interface WindowRows {
  /** Height of the first sill above the ground. */
  readonly from: number
  readonly floors: number
  readonly floorHeight: number
  readonly paneHeight: number
  /** Panes per floor on the lit wall and on the shaded wall; 0 draws one ribbon across the wall, -1 none. */
  readonly columns: readonly [number, number]
}

/** Windows on both visible walls of a box, row by row. */
function windowPanes(r: Rect, rows: WindowRows, i: number, j: number): Pane[] {
  const panes: Pane[] = []
  const margin = 0.07
  for (const side of [0, 1] as const) {
    const columns = rows.columns[side]
    if (columns < 0) continue
    const span = (side === 0 ? r.u1 - r.u0 : r.v1 - r.v0) - margin * 2
    const pitch = span / Math.max(columns, 1)
    const width = columns === 0 ? span : Math.min(0.18, pitch * 0.64)
    for (let floor = 0; floor < rows.floors; floor += 1) {
      const low = rows.from + floor * rows.floorHeight
      const high = low + rows.paneHeight
      for (let column = 0; column < Math.max(columns, 1); column += 1) {
        const offset = margin + (columns === 0 ? 0 : pitch * (column + 0.5) - width / 2)
        const [near, far] = side === 0 ? [at(r.u0 + offset, r.v1), at(r.u0 + offset + width, r.v1)] : [at(r.u1, r.v1 - offset), at(r.u1, r.v1 - offset - width)]
        panes.push({
          points: [
            [near[0], near[1] - low],
            [near[0], near[1] - high],
            [far[0], far[1] - high],
            [far[0], far[1] - low],
          ],
          chance: chance(i, j, side, floor, column),
        })
      }
    }
  }
  return panes
}

/** A lit pane is drawn a little inside its window, which leaves a dark frame around the light. */
function litOutline([[x0, y0], [, y1], [x2], [, y3]]: Pane['points']): Outline {
  const slope = (y3 - y0) / (x2 - x0)
  const inset = Math.min(0.35, (x2 - x0) * 0.1)
  const [left, right] = [x0 + inset, x2 - inset]
  const [low, high] = [y0 + slope * inset - 0.35, y1 + slope * inset + 0.35]
  const run = slope * (right - left)
  return [
    [left, low],
    [left, high],
    [right, high + run],
    [right, low + run],
  ]
}

/** A flat shape straight on the page (a spire's cross, an antenna, a trunk). */
function upright(x: number, y: number, halfWidth: number, height: number): Face {
  return {
    points: [
      [x - halfWidth, y],
      [x - halfWidth, y - height],
      [x + halfWidth, y - height],
      [x + halfWidth, y],
    ],
    tones: [],
  }
}

const SOLIDS: Solid[] = []
/** Ground-level drawing, gathered while the tiles are built: one path each. */
const SHADOWS: Outline[] = []
const ROUND_SHADOWS: string[] = []
const FENCES: Outline[] = []
const FURROWS: Outline[] = []
const PAVING: Outline[] = []

/** The flat shadow a box throws on the ground, away from the light: to the right on the page. */
function castShadow({ u0, u1, v0, v1 }: Rect, height: number): void {
  const reach = Math.min(0.3, 0.07 + height / 260)
  SHADOWS.push([at(u0, v1), at(u1, v1), at(u1 + reach, v1 - reach), at(u1 + reach, v0 - reach), at(u0 + reach, v0 - reach), at(u0, v0)])
}

function num(value: number): string {
  return tenths(Math.round(value * 10))
}

/** A circle or an ellipse as two arcs. */
function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${num(cx - rx)} ${num(cy)}a${num(rx)} ${num(ry)} 0 1 0 ${num(rx * 2)} 0a${num(rx)} ${num(ry)} 0 1 0 ${num(-rx * 2)} 0z`
}

/** A circle as eight points, for the overlap tests. */
function ring(cx: number, cy: number, radius: number): Point[] {
  return Array.from({ length: 8 }, (_, index): Point => {
    const angle = (index / 8) * Math.PI * 2
    return [cx + Math.cos(angle) * radius * 1.05, cy + Math.sin(angle) * radius * 1.05]
  })
}

/** A broadleaf tree: a trunk and a round crown with a shaded crescent. */
function roundTree(u: number, v: number, size: number, front: boolean): void {
  const [x, y] = at(u, v)
  const radius = 5.2 * size
  const cy = y - 4 * size - radius + 1
  ROUND_SHADOWS.push(ellipse(x + 2.5, y, radius * 0.8, radius * 0.4))
  SOLIDS.push({
    fill: 'leaf',
    front,
    panes: [],
    faces: [
      upright(x, y, 0.8, 5 * size),
      { points: ring(x, cy, radius), tones: [], d: ellipse(x, cy, radius, radius) },
      {
        points: [
          [x, cy - radius],
          [x + radius, cy],
          [x, cy + radius],
        ],
        tones: ['shade'],
        d: `M${num(x)} ${num(cy - radius)}a${num(radius)} ${num(radius)} 0 0 1 0 ${num(radius * 2)}a${num(radius * 1.7)} ${num(radius * 1.7)} 0 0 0 0 ${num(-radius * 2)}z`,
      },
    ],
  })
}

/** A conifer: a trunk and two tiers, the right half of each in shade. */
function conifer(u: number, v: number, size: number, front: boolean): void {
  const [x, y] = at(u, v)
  const tiers = [
    { half: 5 * size, low: y - 2.5, high: y - 12.5 * size },
    { half: 3.6 * size, low: y - 8.5 * size, high: y - 18 * size },
  ]
  ROUND_SHADOWS.push(ellipse(x + 2.5, y, 3.6 * size, 1.8 * size))
  SOLIDS.push({
    fill: 'conifer',
    front,
    panes: [],
    faces: [
      upright(x, y, 0.7, 3),
      ...tiers.map(({ half, low, high }): Face => ({ points: [[x - half, low], [x, high], [x + half, low]], tones: [] })),
      ...tiers.map(({ half, low, high }): Face => ({ points: [[x, low], [x, high], [x + half, low]], tones: ['shade'] })),
    ],
  })
}

/** A block of flats: a box with a window grid, a roof with a rim and sometimes a stair housing. */
function block(i: number, j: number, front: boolean, options: { fill: SceneFill; floors: number; su: number; sv: number }): void {
  const turn = chance(i, j, 11) < 0.5
  const r = rect(i, j, turn ? options.sv : options.su, turn ? options.su : options.sv)
  const height = 5 + options.floors * 8
  const columns = (span: number) => (span > 0.7 ? 3 : 2)
  castShadow(r, height)
  SOLIDS.push({
    fill: options.fill,
    front,
    ...box(r, 0, height, false, 0.05),
    panes: windowPanes(r, { from: 6.2, floors: options.floors, floorHeight: 8, paneHeight: 4.6, columns: [columns(r.u1 - r.u0), columns(r.v1 - r.v0)] }, i, j),
  })
  if (chance(i, j, 12) < 0.65) {
    const cu = chance(i, j, 13) < 0.5 ? 0.38 : 0.6
    SOLIDS.push({ fill: options.fill, front, panes: [], ...box(rect(i, j, 0.2, 0.2, cu, 0.44), height, height + 4) })
  }
}

/** A tower: a slim box, a narrower floor set back on top and an antenna. */
function tower(i: number, j: number, floors: number): void {
  const r = rect(i, j, 0.62, 0.62)
  const height = 5 + floors * 8
  castShadow(r, height)
  SOLIDS.push({
    fill: 'core',
    front: false,
    ...box(r, 0, height),
    panes: windowPanes(r, { from: 6.2, floors, floorHeight: 8, paneHeight: 4.6, columns: [2, 2] }, i, j),
  })
  const setback = rect(i, j, 0.4, 0.4)
  SOLIDS.push({
    fill: 'core',
    front: false,
    ...box(setback, height, height + 10),
    panes: windowPanes(setback, { from: height + 3, floors: 1, floorHeight: 8, paneHeight: 4.4, columns: [0, 0] }, i, j + 100),
  })
  const [x, y] = at(i + 0.5, j + 0.5, height + 10)
  SOLIDS.push({ fill: 'core', front: false, panes: [], faces: [upright(x, y, 0.6, 9)] })
}

/** The office tower: ribbon windows, so whole floors light up, and a plant room on the roof. */
function officeTower(i: number, j: number, floors: number): void {
  const r = rect(i, j, 0.66, 0.66)
  const height = 5 + floors * 8
  castShadow(r, height)
  SOLIDS.push({
    fill: 'core',
    front: false,
    ...box(r, 0, height, false, 0.05),
    panes: windowPanes(r, { from: 6.2, floors, floorHeight: 8, paneHeight: 4.6, columns: [0, 0] }, i, j),
  })
  SOLIDS.push({ fill: 'core', front: false, panes: [], ...box(rect(i, j, 0.36, 0.36), height, height + 5) })
}

/** An old-town house: two floors of pale wall under a hipped roof in the city's colour. */
function oldHouse(i: number, j: number): void {
  const r = rect(i, j, 0.72, 0.7)
  castShadow(r, 20)
  SOLIDS.push({
    fill: 'core',
    front: false,
    ...hipped(r, 15, 10, 0.26),
    panes: windowPanes(r, { from: 2.5, floors: 2, floorHeight: 6.5, paneHeight: 3.8, columns: [3, 3] }, i, j),
  })
}

/** The church: a nave under a pitched roof and a bell tower with a spire and a cross. */
function church(i: number, j: number): void {
  const nave = rect(i, j, 0.56, 0.4, 0.44, 0.5)
  castShadow(nave, 20)
  SOLIDS.push({
    fill: 'core',
    front: false,
    ...gabled(nave, 13, 9, 'u', true),
    panes: windowPanes(nave, { from: 4, floors: 1, floorHeight: 8, paneHeight: 6, columns: [3, -1] }, i, j),
  })
  const belfry = rect(i, j, 0.28, 0.28, 0.74, 0.5)
  castShadow(belfry, 40)
  SOLIDS.push({
    fill: 'core',
    front: false,
    ...hipped(belfry, 30, 17, 0),
    panes: windowPanes(belfry, { from: 21, floors: 1, floorHeight: 8, paneHeight: 5.5, columns: [1, 1] }, i, j + 100),
  })
  const [x, y] = at(i + 0.74, j + 0.5, 47)
  SOLIDS.push({ fill: 'core', front: false, panes: [], faces: [upright(x, y + 1, 0.55, 7.5), upright(x, y - 3.4, 2.1, 1.1)] })
}

/** The square: paving, three trees and a small monument. */
function square(i: number, j: number): void {
  const pad = rect(i, j, 0.86, 0.86)
  PAVING.push([at(pad.u0, pad.v0), at(pad.u1, pad.v0), at(pad.u1, pad.v1), at(pad.u0, pad.v1)])
  roundTree(i + 0.24, j + 0.3, 0.9, false)
  roundTree(i + 0.7, j + 0.24, 1, false)
  const plinth = rect(i, j, 0.13, 0.13, 0.52, 0.54)
  castShadow(plinth, 8)
  SOLIDS.push({ fill: 'core', front: false, panes: [], ...box(plinth, 0, 8, true) })
  roundTree(i + 0.3, j + 0.76, 0.95, false)
}

/** A house: walls under a pitched roof, its ridge turned one way or the other; around the city it has a fenced yard. */
function house(i: number, j: number, front: boolean, options: { fill: SceneFill; large: boolean; yard: boolean }): void {
  const along = chance(i, j, 21) < 0.5 ? 'u' : 'v'
  const long = options.large ? 0.64 : 0.5
  const short = options.large ? 0.5 : 0.42
  const cu = 0.44 + chance(i, j, 22) * 0.12
  const cv = 0.44 + chance(i, j, 23) * 0.12
  const r = along === 'u' ? rect(i, j, long, short, cu, cv) : rect(i, j, short, long, cu, cv)
  const wall = options.large ? 9 : 7
  const tree = options.yard ? chance(i, j, 24) : 1
  if (options.yard) {
    const lot = rect(i, j, 0.9, 0.9)
    FENCES.push([at(lot.u0, lot.v1), at(lot.u1, lot.v1), at(lot.u1, lot.v0)])
  }
  castShadow(r, wall + 4)
  const wide = options.large ? 2 : 1
  SOLIDS.push({
    fill: options.fill,
    front,
    ...gabled(r, wall, options.large ? 8.5 : 7, along, options.yard),
    panes: windowPanes(r, { from: 2.2, floors: 1, floorHeight: 6, paneHeight: 3.6, columns: along === 'u' ? [wide, 1] : [1, wide] }, i, j),
  })
  // A yard tree stands at one of the lot's two near corners, in front of the house.
  if (tree < 0.4) roundTree(i + 0.2, j + 0.84, 0.7, front)
  else if (tree < 0.7) roundTree(i + 0.86, j + 0.3, 0.65, front)
}

/** A ploughed field: furrows across most of a tile. */
function field(i: number, j: number): void {
  const along = chance(i, j, 31) < 0.5
  for (let row = 0; row < 6; row += 1) {
    const offset = 0.14 + row * 0.144
    FURROWS.push(along ? [at(i + 0.12, j + offset), at(i + 0.88, j + offset)] : [at(i + offset, j + 0.12), at(i + offset, j + 0.88)])
  }
}

function buildTile(cell: string, i: number, j: number): void {
  const front = i >= LIMIT.to || j >= LIMIT.to
  const inside = i >= LIMIT.from && i < LIMIT.to && j >= LIMIT.from && j < LIMIT.to
  const floors = inside ? Number.parseInt(FLOORS[i - LIMIT.from]?.[j - LIMIT.from] ?? '4', 16) : 0
  switch (cell) {
    case 'b':
      return block(i, j, front, { fill: 'core', floors, su: 0.74, sv: 0.66 })
    case 'B':
      return block(i, j, front, { fill: 'core', floors, su: 0.78, sv: 0.6 })
    case 'S':
      return block(i, j, front, { fill: 'core', floors, su: 0.86, sv: 0.5 })
    case 'T':
      return tower(i, j, floors)
    case 'G':
      return officeTower(i, j, floors)
    case 'o':
      return oldHouse(i, j)
    case 'c':
      return church(i, j)
    case 'p':
      return square(i, j)
    case 'n':
      return block(i, j, front, { fill: 'surroundings', floors: chance(i, j, 41) < 0.5 ? 3 : 4, su: 0.74, sv: 0.56 })
    case 'h':
      return house(i, j, front, { fill: 'surroundings', large: false, yard: true })
    case 'H':
      return house(i, j, front, { fill: 'surroundings', large: true, yard: true })
    case 'v':
      return house(i, j, front, { fill: 'rest', large: false, yard: false })
    case 'f':
      return field(i, j)
    case 't':
      return conifer(i + 0.5, j + 0.5, 0.9 + chance(i, j, 51) * 0.25, front)
    case 'r':
      roundTree(i + 0.34, j + 0.62, 1, front)
      return roundTree(i + 0.68, j + 0.34, 0.75, front)
    case 'w':
      conifer(i + 0.3, j + 0.34, 1, front)
      roundTree(i + 0.7, j + 0.4, 0.9, front)
      return conifer(i + 0.52, j + 0.74, 0.85, front)
    default:
      return undefined
  }
}

/** Back to front, and everything behind the near half of the limit before everything in front of it. */
for (const front of [false, true]) {
  for (let depth = 0; depth <= (SIZE - 1) * 2; depth += 1) {
    for (let i = Math.max(0, depth - SIZE + 1); i <= Math.min(SIZE - 1, depth); i += 1) {
      const j = depth - i
      if ((i >= LIMIT.to || j >= LIMIT.to) === front) buildTile(PLAN[i]?.[j] ?? '.', i, j)
    }
  }
}

interface Bounds {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
}

function boundsOf(points: Outline): Bounds {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of points) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  return { x0, x1, y0, y1 }
}

function apart(first: Bounds, second: Bounds): boolean {
  return first.x1 <= second.x0 || second.x1 <= first.x0 || first.y1 <= second.y0 || second.y1 <= first.y0
}

/** Whether two convex outlines share more than an edge (separating axes, with a little slack). */
function overlap(first: Outline, second: Outline): boolean {
  const slack = 0.2
  for (const polygon of [first, second]) {
    for (let index = 0; index < polygon.length; index += 1) {
      const [x1, y1] = polygon[index] as Point
      const [x2, y2] = polygon[(index + 1) % polygon.length] as Point
      const length = Math.hypot(x2 - x1, y2 - y1)
      if (length < 1e-6) continue
      const nx = (y2 - y1) / length
      const ny = (x1 - x2) / length
      let [min1, max1, min2, max2] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const [x, y] of first) {
        const along = x * nx + y * ny
        min1 = Math.min(min1, along)
        max1 = Math.max(max1, along)
      }
      for (const [x, y] of second) {
        const along = x * nx + y * ny
        min2 = Math.min(min2, along)
        max2 = Math.max(max2, along)
      }
      if (max1 - slack <= min2 || max2 - slack <= min1) return false
    }
  }
  return true
}

/** Whether a convex outline holds every one of the points. */
function holds(outline: Outline, points: Outline): boolean {
  return points.every(([x, y]) => {
    let side = 0
    for (let index = 0; index < outline.length; index += 1) {
      const [x1, y1] = outline[index] as Point
      const [x2, y2] = outline[(index + 1) % outline.length] as Point
      const cross = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
      if (Math.abs(cross) < 1e-6) continue
      if (side !== 0 && Math.sign(cross) !== side) return false
      side = Math.sign(cross)
    }
    return true
  })
}

/** The boxes around each solid and each of its faces: most pairs are told apart by these alone. */
const SOLID_BOUNDS = SOLIDS.map((solid) => boundsOf(solid.faces.flatMap((face) => face.points)))
const FACE_BOUNDS = SOLIDS.map((solid) => solid.faces.map((face) => boundsOf(face.points)))

function covers(index: number, points: Outline, bounds: Bounds): boolean {
  if (apart(SOLID_BOUNDS[index] as Bounds, bounds)) return false
  const faceBounds = FACE_BOUNDS[index] as Bounds[]
  return (SOLIDS[index] as Solid).faces.some((face, order) => !apart(faceBounds[order] as Bounds, bounds) && overlap(face.points, points))
}

/** Each solid's layer: one above the deepest solid it covers, among those drawn in its half of the scene. */
const LAYER_OF: number[] = []
SOLIDS.forEach((solid, index) => {
  const bounds = SOLID_BOUNDS[index] as Bounds
  const faceBounds = FACE_BOUNDS[index] as Bounds[]
  let layer = 0
  for (let earlier = 0; earlier < index; earlier += 1) {
    const other = SOLIDS[earlier] as Solid
    if (other.front !== solid.front || (LAYER_OF[earlier] as number) < layer || apart(SOLID_BOUNDS[earlier] as Bounds, bounds)) continue
    if (solid.faces.some((face, order) => covers(earlier, face.points, faceBounds[order] as Bounds))) layer = (LAYER_OF[earlier] as number) + 1
  }
  LAYER_OF.push(layer)
})

/**
 * What becomes of each window: `hidden` behind a later wall and not drawn,
 * `covered` in part and so never lit, or free to light up.
 */
const PANE_STATE = SOLIDS.map((solid, index) =>
  solid.panes.map((pane): 'hidden' | 'covered' | 'free' => {
    const bounds = boundsOf(pane.points)
    let state: 'covered' | 'free' = 'free'
    for (let later = index + 1; later < SOLIDS.length; later += 1) {
      if (!covers(later, pane.points, bounds)) continue
      if ((SOLIDS[later] as Solid).faces.some((face) => face.d === undefined && holds(face.points, pane.points))) return 'hidden'
      state = 'covered'
    }
    return state
  }),
)

export interface SceneLayer {
  readonly fills: readonly { readonly fill: SceneFill; readonly d: string }[]
  readonly tones: readonly { readonly tone: SceneTone; readonly d: string }[]
  /** Every window of the layer that can be seen, unlit. */
  readonly panes: string
}

/** Straight outlines first, as one relative run; curved ones after, each with its own absolute start. */
function pathOf(faces: readonly Pick<Face, 'points' | 'd'>[]): string {
  const straight = faces.filter((face) => face.d === undefined).map((face) => face.points)
  return `${straight.length > 0 ? encode(straight) : ''}${faces.map((face) => face.d ?? '').join('')}`
}

function layersOf(front: boolean): SceneLayer[] {
  const layers: number[][] = []
  SOLIDS.forEach((solid, index) => {
    if (solid.front === front) (layers[LAYER_OF[index] as number] ??= []).push(index)
  })
  return layers.map((indexes) => {
    const solids = indexes.map((index) => SOLIDS[index] as Solid)
    return {
      fills: FILLS.map((fill) => ({
        fill,
        // Without a silhouette, a solid's untoned faces are its whole shape: the toned ones (a tree's shaded half) lie inside them.
        d: pathOf(
          solids
            .filter((solid) => solid.fill === fill)
            .flatMap((solid) => (solid.hull ? [{ points: solid.hull }] : solid.faces.filter((face) => face.tones.length === 0))),
        ),
      })).filter((entry) => entry.d !== ''),
      tones: TONES.map((tone) => ({
        tone,
        d: pathOf(solids.flatMap((solid) => solid.faces.filter((face) => face.tones.includes(tone)))),
      })).filter((entry) => entry.d !== ''),
      panes: encode(indexes.flatMap((index) => (SOLIDS[index] as Solid).panes.filter((_, pane) => PANE_STATE[index]?.[pane] !== 'hidden').map((pane) => pane.points))),
    }
  })
}

export const LAYERS_BEHIND = layersOf(false)
export const LAYERS_IN_FRONT = layersOf(true)

/** How the windows are shared out: some always lit, most in a group that switches, the rest never lit. */
const ALWAYS_LIT = 0.14
const SWITCHING = 0.62

const always: Outline[] = []
const groups: Outline[][] = Array.from({ length: LIGHT_GROUPS }, () => [])
SOLIDS.forEach((solid, index) => {
  solid.panes.forEach((pane, order) => {
    if (pane.chance >= ALWAYS_LIT + SWITCHING || PANE_STATE[index]?.[order] !== 'free') return
    const lit = litOutline(pane.points)
    if (pane.chance < ALWAYS_LIT) always.push(lit)
    else groups[Math.min(LIGHT_GROUPS - 1, Math.floor(((pane.chance - ALWAYS_LIT) / SWITCHING) * LIGHT_GROUPS))]?.push(lit)
  })
})

/** Windows lit all the time, and the groups that switch: only windows nothing else covers. */
export const LIT_ALWAYS = encode(always)
export const LIT_GROUPS: readonly string[] = groups.map((group) => encode(group))

const corner = (i: number, j: number): Point => at(i, j)

export const GROUND = encode([[corner(0, 0), corner(SIZE, 0), corner(SIZE, SIZE), corner(0, SIZE)]])
/** The two sides of the slab the reader sees, and the one turned away from the light. */
export const SLAB_SIDES = encode([[corner(0, SIZE), corner(SIZE, SIZE), corner(SIZE, 0), at(SIZE, 0, -SLAB), at(SIZE, SIZE, -SLAB), at(0, SIZE, -SLAB)]])
export const SLAB_SHADE = encode([[corner(SIZE, SIZE), corner(SIZE, 0), at(SIZE, 0, -SLAB), at(SIZE, SIZE, -SLAB)]])

/** The streets between the city's blocks, ending at the limit. */
export const STREETS = encode(
  Array.from({ length: LIMIT.to - LIMIT.from - 1 }, (_, index) => LIMIT.from + 1 + index).flatMap((line) => [
    [corner(line, LIMIT.from), corner(line, LIMIT.to)],
    [corner(LIMIT.from, line), corner(LIMIT.to, line)],
  ]),
  false,
)
/** Two roads through the city and out of it, along the edges between tiles. */
export const ROADS = encode(
  [
    [corner(6, 0), corner(6, SIZE)],
    [corner(0, 5), corner(SIZE, 5)],
  ],
  false,
)

export const PAVING_PATH = encode(PAVING)
export const SHADOWS_PATH = `${encode(SHADOWS)}${ROUND_SHADOWS.join('')}`
export const FENCES_PATH = encode(FENCES, false)
export const FURROWS_PATH = encode(FURROWS, false)

/** The dashed limit in two halves: the far one under the city, the near one over it and under what stands outside. */
export const LIMIT_FAR = encode([[corner(LIMIT.from, LIMIT.to), corner(LIMIT.from, LIMIT.from), corner(LIMIT.to, LIMIT.from)]], false)
export const LIMIT_NEAR = encode([[corner(LIMIT.to, LIMIT.from), corner(LIMIT.to, LIMIT.to), corner(LIMIT.from, LIMIT.to)]], false)

/** The ground's width, and as much height as the tallest antenna needs above the back corner. */
const TOP = Math.floor(Math.min(0, ...SOLID_BOUNDS.map((bounds) => bounds.y0))) - 3
export const VIEW_BOX = `${-SIZE * A - 2} ${TOP} ${SIZE * A * 2 + 4} ${SIZE * B * 2 + SLAB + 2 - TOP}`
