import type { UatMapGeometry } from './uat-map-geometry'
import type { ViewBox } from '@/components/maps/svg-zoom/view-box'

/** A UAT's name where it is drawn, zoomed in. */
export interface UatLabel {
  readonly index: number
  readonly x: number
  readonly y: number
  readonly text: string
}

/** The names' size on screen, whatever the zoom. */
export const LABEL_PX = 11
/** An average glyph's width in the map's font, as a share of its size: enough to keep two names apart. */
const GLYPH_WIDTH = 0.29
/** A name needs this much room around its point, on screen, to be drawn at all. */
const MIN_ROOM_PX = 9

/**
 * The names that fit: in view, with room around their point, largest room
 * first, none overlapping another.
 */
export function visibleLabels(
  geometry: UatMapGeometry,
  box: ViewBox,
  pxPerUnit: number,
  options: {
    readonly only?: (index: number) => boolean
    readonly max?: number
    readonly fitText?: boolean
    readonly valueAt?: (index: number) => string | undefined
    readonly measureText?: (text: string) => number
  } = {},
): readonly UatLabel[] {
  const [bx, by, bw, bh] = box
  const candidates: { index: number; x: number; y: number; room: number }[] = []
  for (let i = 0; i < geometry.siruta.length; i += 1) {
    if (options.only && !options.only(i)) continue
    const x = geometry.labels[i * 3]!
    const y = geometry.labels[i * 3 + 1]!
    const room = geometry.labels[i * 3 + 2]! * pxPerUnit
    if (x < bx || x > bx + bw || y < by || y > by + bh || room < MIN_ROOM_PX) continue
    candidates.push({ index: i, x, y, room })
  }
  candidates.sort((a, b) => b.room - a.room)
  const placed: { x0: number; x1: number; y0: number; y1: number }[] = []
  const out: UatLabel[] = []
  const place = ({ index, x, y, room }: (typeof candidates)[number], text: string) => {
    const halfWidthPx = (options.measureText ? options.measureText(text) / 2 : text.length * LABEL_PX * GLYPH_WIDTH) + 3
    if (options.fitText && Math.hypot(halfWidthPx, 8) > room) return false
    const halfW = halfWidthPx / pxPerUnit
    const halfH = 8 / pxPerUnit
    const rect = { x0: x - halfW, x1: x + halfW, y0: y - halfH, y1: y + halfH }
    if (options.fitText && (rect.x0 < bx || rect.x1 > bx + bw || rect.y0 < by || rect.y1 > by + bh)) return false
    if (placed.some((p) => p.x0 < rect.x1 && rect.x0 < p.x1 && p.y0 < rect.y1 && rect.y0 < p.y1)) return false
    placed.push(rect)
    out.push({ index, x, y, text })
    return true
  }
  for (const candidate of candidates) {
    const name = geometry.name[candidate.index]!
    const value = options.valueAt?.(candidate.index)
    // Try the complete reading first. A collision, a clipped edge or a narrow
    // polygon may still leave room for the name alone.
    if (!value || !place(candidate, `${name} · ${value}`)) place(candidate, name)
    if (options.max && out.length >= options.max) break
  }
  return out
}
