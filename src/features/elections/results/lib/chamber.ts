import { t } from '@lingui/core/macro'
import type { Contender, Paint } from './contenders'

/** A chamber as it is drawn: who holds how many of its seats, and where each seat stands. */

const SMALL: Paint = { fill: 'fill-muted-foreground/40', swatch: 'bg-muted-foreground/40', light: true }
const MINORITIES: Paint = { fill: 'fill-muted-foreground/70', swatch: 'bg-muted-foreground/70', light: true }
/** Lists without a colour of their own that are still named one by one. */
const NAMED_GREYS = 3

const seatsOf = (rows: readonly Contender[]) => rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)

function together(key: string, name: string, paint: Paint, rows: readonly Contender[]): readonly Contender[] {
  // One list alone keeps its name.
  if (rows.length < 2) return rows
  return [{ key, name, line: 'other', paint, votes: null, share: null, seats: seatsOf(rows), awarded: false, suspect: rows.some((row) => row.suspect), bucket: true, minority: key === 'minorities' }]
}

/** The lists with seats, largest first; then the small ones without a colour, then the national minorities, each together. */
export function seatGroups(rows: readonly Contender[]): readonly Contender[] {
  const seated = rows.filter((row) => (row.seats ?? 0) > 0).sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
  const minorities = seated.filter((row) => row.minority && row.line === 'other')
  const own = seated.filter((row) => !minorities.includes(row))
  const greys = own.filter((row) => row.line === 'other')
  const small = greys.slice(NAMED_GREYS)
  return [...own.filter((row) => !small.includes(row)), ...together('small', t`Alte partide`, SMALL, small), ...together('minorities', t`Minoritățile naționale`, MINORITIES, minorities)]
}

export interface Seat {
  readonly x: number
  readonly y: number
}

const INNER = 42
const DEPTH = 56
const CENTRE = 104

const hundredths = (value: number) => Math.round(100 * value) / 100

const ringsFor = (total: number) => (total > 250 ? 9 : total > 100 ? 7 : total > 50 ? 5 : 3)
/** How large a seat is drawn, in the same units (the half circle is 208 wide). */
export const seatRadius = (total: number) => (total > 250 ? 2.35 : total > 100 ? 3 : total > 50 ? 4 : 5.6)

/** Every seat's place in the half circle, from left to right, so that a list's seats stand together. */
export function seatsInHalfCircle(total: number): readonly Seat[] {
  const rings = Math.min(ringsFor(total), Math.max(1, total))
  const radii = Array.from({ length: rings }, (_, ring) => INNER + (DEPTH * ring) / Math.max(1, rings - 1))
  const length = radii.reduce((sum, radius) => sum + radius, 0)
  let left = total
  return radii
    .flatMap((radius, ring) => {
      const count = ring === rings - 1 ? left : Math.min(left, Math.round((total * radius) / length))
      left -= count
      return Array.from({ length: count }, (_, at) => ({ radius, angle: count > 1 ? Math.PI * (1 - at / (count - 1)) : Math.PI / 2 }))
    })
    .sort((a, b) => b.angle - a.angle || a.radius - b.radius)
    // Rounded: the last digits of a sine differ between the server's engine and the browser's.
    .map(({ radius, angle }) => ({ x: hundredths(CENTRE + radius * Math.cos(angle)), y: hundredths(CENTRE - radius * Math.sin(angle)) }))
}
