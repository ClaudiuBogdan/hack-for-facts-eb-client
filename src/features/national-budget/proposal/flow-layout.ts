import { domains, institutions, pairs, type BudgetLine, type Kind } from './api/proposal'

// Colour is tied to the budget chapter, even when the reader reverses the two axes.
const families = [
  ['51', '55', '56', '54', '53'],
  ['68', '65', '66', '67'],
  ['61', '60'],
  ['84', '83', '80', '81', '86', '82', '85', '87'],
  ['70', '74'],
]
const inks = ['#2c3494', '#c01848', '#5a6412', '#d06a00', '#00776b']
export const COLOR: Record<string, string> = Object.fromEntries(
  families.flatMap((codes, index) => codes.map((code) => [code, inks[index]])),
)
export const OTHER = '#171a3a'
export const BILLION = 1_000_000_000
export const MILLION = 1_000_000
const columnOrder = families.flat().map((code) => domains.find((row) => row.code === code)!)
const leaders = institutions.slice(0, 9)
export const remaining = institutions.slice(leaders.length)
const increments = [BILLION, 100 * MILLION, 10 * MILLION, MILLION, 100_000, 10_000, 1_000, 100, 10, 1]
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max))
export const smooth = (t: number) => t * t * t * (10 + t * (-15 + 6 * t))
export const opposite = (axis: Kind): Kind => (axis === 'domain' ? 'institution' : 'domain')

type Pair = (typeof pairs)[number]
export type Band = {
  readonly pair: Pair
  readonly ink: string
  readonly size: number
  dy: number
  y0: number
  y1: number
}
export type Bundle = {
  readonly axis: Kind
  readonly id: string
  readonly line?: BudgetLine
  readonly parts: Band[]
  readonly amount: number
  readonly ink: string
  readonly gap: number
  mid: number
  dy: number
}
type Side = { readonly axis: Kind; readonly group: Bundle[] }
export type Chart = {
  readonly w: number
  readonly h: number
  readonly phone: boolean
  readonly item?: BudgetLine
  readonly left: Side
  readonly right: Side
  readonly bands: readonly Band[]
  readonly unit: number
  readonly pitch: number
  readonly scaleTotal: number
  readonly x0: number
  readonly x1: number
}

function lineAt(pair: Pair, axis: Kind) {
  return axis === 'domain' ? pair.left : pair.right
}
function bundleId(pair: Pair, axis: Kind, detail: boolean) {
  const line = lineAt(pair, axis)
  return axis === 'institution' && !detail && !leaders.includes(line) ? 'rest' : line.id
}

function arrange(axis: Kind, bands: Band[], detail: boolean): Side {
  const order = axis === 'domain' ? columnOrder : institutions
  const across = axis === 'domain' ? institutions : columnOrder
  const byId = new Map<string, Band[]>()
  for (const band of bands) {
    const id = bundleId(band.pair, axis, detail)
    const parts = byId.get(id) ?? []
    parts.push(band)
    byId.set(id, parts)
  }
  const rank = (band: Band) => across.indexOf(lineAt(band.pair, opposite(axis)))
  const rows = [...byId].map(([id, parts]) => {
    const line = id === 'rest' ? undefined : lineAt(parts[0].pair, axis)
    return {
      axis,
      id,
      line,
      amount: parts.reduce((s, part) => s + part.size, 0),
      parts: parts.sort((a, b) => rank(a) - rank(b)),
      ink: axis === 'domain' && line ? COLOR[line.code] : OTHER,
    }
  })
  const position = (line: BudgetLine | undefined) => (line ? order.indexOf(line) : order.length)
  rows.sort((a, b) => (detail ? b.amount - a.amount : position(a.line) - position(b.line)))
  function spacing(i: number) {
    if (!i) return 0
    if (detail) return Math.min(7, 70 / (rows.length - 1))
    if (axis === 'domain') return rows[i - 1].ink === rows[i].ink ? 1.5 : 8
    return rows[i].line ? 4 : 16
  }
  return { axis, group: rows.map((entry, i) => ({ ...entry, gap: spacing(i), mid: 0, dy: 0 })) }
}

// On narrow screens only the left margin has room for a full set of labels.
// Pull each destination towards its largest contributor to reduce crossings.
function reorderPhone(left: Side, right: Side) {
  const centres = new Map<string, number>()
  let offset = 0
  for (const row of left.group) {
    centres.set(row.id, offset + row.amount / 2)
    offset += row.amount
  }
  const centre = (row: Bundle) => {
    const main = row.parts.reduce((best, p) => (p.size > best.size ? p : best))
    return centres.get(bundleId(main.pair, left.axis, false))!
  }
  right.group.sort((a, b) => centre(a) - centre(b))
  const positions = new Map(right.group.map((entry, index) => [entry.id, index]))
  const position = (band: Band) => positions.get(bundleId(band.pair, right.axis, false))!
  for (const entry of left.group) entry.parts.sort((a, b) => position(a) - position(b))
}

export function buildFlow(w: number, h: number, view: Kind, item?: BudgetLine): Chart {
  const lens = item?.kind ?? view
  // Only reported allocations get ink. Blank cells stay in the detail breakdown.
  const bands: Band[] = []
  for (const pair of pairs) {
    const size = pair.valuesRon.draft27
    if (size === null || (item && lineAt(pair, lens) !== item)) continue
    bands.push({ pair, ink: COLOR[pair.function], size, dy: 0, y0: 0, y1: 0 })
  }
  const left = arrange(lens, bands, !!item)
  const right = arrange(opposite(lens), bands, !!item)
  const phone = w <= 760
  if (item) left.group[0].parts.splice(0, bands.length, ...right.group.flatMap((entry) => entry.parts))
  else if (phone) reorderPhone(left, right)

  const scaleTotal = bands.reduce((s, band) => s + band.size, 0)
  const unit = item ? (increments.find((step) => scaleTotal >= (phone ? 55 : 95) * step) ?? 1) : BILLION
  const space = (side: Side) => side.group.reduce((s, row) => s + row.gap, 0)
  const gaps = Math.max(space(left), space(right)) * (phone ? 0.65 : 1)
  const pixelsPerLeu = (h - gaps) / scaleTotal
  for (const band of bands) band.dy = band.size * pixelsPerLeu
  for (const side of [left, right]) {
    const spacing = space(side)
    let y = spacing ? 0 : gaps / 2
    for (const row of side.group) {
      if (spacing) y += (row.gap * gaps) / spacing
      row.dy = row.amount * pixelsPerLeu
      row.mid = y + row.dy / 2
      for (const band of row.parts) {
        if (side === left) band.y0 = y
        else band.y1 = y
        y += band.dy
      }
    }
  }
  const edge = clamp(w * 0.159, 154, 268)
  const x0 = phone ? 2 : item ? clamp(w * 0.115, 114, 224) : edge
  const rightEdge = right.group.length <= 3 ? clamp(w * 0.17, 197, 245) : clamp(w * 0.24, 231, 398)
  const x1 = phone ? w - 2 - (item ? (right.group.length === 1 ? 2 : w * 0.37) : 0) : w - (item ? rightEdge : edge)
  return { w, h, phone, item, left, right, bands, unit, scaleTotal, pitch: unit * pixelsPerLeu, x0, x1 }
}

// Evaluate the same smooth curve as the renderer.
export function covers(chart: Chart, band: Band, x: number, y: number, slack = 0) {
  const t = smooth(clamp((x - chart.x0) / (chart.x1 - chart.x0), 0, 1))
  const from = band.y0 + (band.y1 - band.y0) * t
  return y >= from - slack && y <= from + band.dy + slack
}

// The last visible strand wins at crossings. The held one keeps a small margin past
// its edges, but never so much that a thin neighbour cannot be reached.
export function hitBand(chart: Chart, x: number, y: number, held?: Band) {
  let hit: Band | undefined
  for (let i = chart.bands.length - 1; i >= 0 && !hit; i--) {
    const b = chart.bands[i]
    if (b.dy >= 1.55 && covers(chart, b, x, y)) hit = b
  }
  if (held && !covers(chart, held, x, y) && covers(chart, held, x, y, hit ? Math.min(2, hit.dy / 3) : 4)) return held
  return hit
}
