import type { ReactElement } from 'react'
import { BASE, CARD_WIDTH, clearBefore, fitted, FOOT, GROUNDS, Line, Lines, measure, MONEY_STEPS, px, py, RIGHT, roomFor, type Fitted } from './kit'

/** One part of a whole, in percent; `short` is what its name shortens to where it does not fit; a `long` word may be set smaller than the others. */
export type Part = { readonly share: number; readonly name: string; readonly short?: string; readonly long?: true }
/** A whole of 100: its largest parts by name, and what is left. */
export type Whole = { readonly named: readonly Part[]; readonly rest: Part }

/**
 * How large a bar stands: its top, its numbers (`low` beside names of two lines), its names, the number of the rest, the room left of a
 * part's words, and the least share a third part is named from.
 */
type Look = {
  readonly top: number
  readonly number: { readonly max: number; readonly low: number; readonly min: number }
  readonly name: { readonly max: number; readonly min: number; readonly long: number }
  readonly rest: number
  readonly left: number
  readonly third: number
}
/** The bar under a card's figure. */
export const BAR: Look = { top: 414, number: { max: 84, low: 64, min: 46 }, name: { max: 32, min: 30, long: 26 }, rest: 60, left: 20, third: 12 }
/** What stays free at the right end of a part. */
const CLEAR = 16
/** The least width a part's words want. */
const ROOM = 120

/** How many parts are named at most; the third only when it is a sizeable one (`Look.third`). */
const NAMED = 3
/** What is named must be a fifth of the whole at least: „the rest: 84%" tells nobody anything. */
const LEAST = 20

/** `x` is the left end of the words, or with `right` their right end. */
type Label = { readonly x: number; readonly right?: boolean; readonly number: number; readonly name: Fitted }
type Drawn = Part & { readonly fill: string; readonly x: number; readonly width: number; readonly label: Label }
export type Bar = { readonly look: Look; readonly unit: string; readonly parts: readonly Drawn[]; readonly rest: Part & { readonly x: number } }

const written = ({ share }: Part, unit: string) => `${Math.round(share)}${unit}`

/** The largest a share is written in `width` px; 0 when that is too small to be read. */
function numberIn(number: string, width: number, { max, min }: Look['number']): number {
  const size = Math.floor(Math.min(1, width / measure(number, max, 900)) * max)
  return size >= min ? size : 0
}

/** The name on one line if it can, else its short word, else the name on `most` lines; undefined when none fits whole. */
function nameIn(part: Part, width: number, most: number, { max, min, long }: Look['name']): Fitted | undefined {
  if (width <= 0) return undefined
  const tries: readonly (readonly [text: string, lines: number])[] = [[part.name, 1], ...(part.short ? [[part.short, 1] as const] : []), ...(most > 1 ? [[part.name, most] as const] : [])]
  return tries
    .map(([text, lines]) => ({ text, ...fitted({ text, weight: 700, width, lines, max, min: part.long ? long : min }) }))
    .find(({ text, lines, size }) => lines.join(' ') === text && lines.every((line) => measure(line, size, 700) <= width))
}

/**
 * The part's share and name as large as its room allows; null when they do not fit. Where an edge of the centre square runs through a
 * part that is too narrow on both sides of it, they stand at the part's right end: a crop may cut the name there, never the number.
 */
function labelOf(part: Part, from: number, to: number, unit: string, look: Look): Label | null {
  const [left, end] = [from + look.left, to - CLEAR]
  const { x, width } = roomFor(left, end, ROOM)
  const [number, name] = [numberIn(written(part, unit), width, look.number), nameIn(part, width, 2, look.name)]
  if (number && name) return { x, number, name }
  const [least, whole] = [numberIn(written(part, unit), clearBefore(left, end), look.number), nameIn(part, end - left, 1, look.name)]
  return least && whole ? { x: end, right: true, number: least, name: whole } : null
}

/**
 * What the bar shows: every part as wide as its share, and by name only those that hold their own words; one that cannot goes into
 * the rest, and all after it. The named are rounded each by itself, and the rest is what is left of 100. Null when too little is
 * left to name: such a whole has no main part, and a bar would say nothing. `unit` follows each number: none where the words above say it.
 */
export function barOf({ named, rest }: Whole, { most = NAMED, unit = '%', look = BAR }: { readonly most?: number; readonly unit?: string; readonly look?: Look } = {}): Bar | null {
  const parts: Drawn[] = []
  let x = 0
  for (const part of named.slice(0, most)) {
    const width = (part.share / 100) * CARD_WIDTH
    const label = parts.length === 2 && part.share < look.third ? null : labelOf(part, x, x + width, unit, look)
    if (!label) break
    // The largest part is the lightest.
    parts.push({ ...part, fill: MONEY_STEPS[parts.length]!, x, width, label })
    x += width
  }
  const said = parts.reduce((sum, { share }) => sum + share, 0)
  if (said < LEAST) return null
  const shares = parts.map(({ share }) => Math.round(share))
  const left = 100 - shares.reduce((sum, share) => sum + share, 0)
  // No rest at all: what rounding leaves over is the largest part's.
  const none = said > 99.5 || left < 0
  return { look, unit, parts: parts.map((part, index) => ({ ...part, share: shares[index]! + (none && index === 0 ? left : 0) })), rest: { ...rest, share: none ? 0 : left, x } }
}

/** The bar's shapes, from edge to edge of the card, the rest as dark as the ground's foot. */
export function BarShapes({ bar: { look, parts, rest } }: { readonly bar: Bar }): ReactElement {
  const block = (x: number, width: number) => `M${px(x)} ${py(look.top)}H${px(x + width)}V${py(FOOT)}H${px(x)}Z`
  return (
    <g>
      {parts.map(({ x, width, name, fill }) => (
        <path key={name} fill={fill} d={block(x, width)} />
      ))}
      {rest.share > 0 ? <path fill={GROUNDS.money.to} d={block(rest.x, CARD_WIDTH - rest.x)} /> : null}
    </g>
  )
}

/** Where letters are seen within a line of type of size 1: a capital's top, its foot, and the foot of the line's tails. */
const CAP = 0.187
const TAIL = 1.12
/**
 * The bar's words, in the middle of its height: each share as large as its part allows, all on one line, and the names in one size. The
 * rest is the largest share and says the least: at the right margin, always in the same place, smaller and softer.
 */
export function BarWords({ bar: { look, unit, parts, rest } }: { readonly bar: Bar }): ReactElement {
  const lines = Math.max(...parts.map(({ label }) => label.name.lines.length))
  const number = Math.min(lines > 1 ? look.number.low : look.number.max, Math.max(...parts.map(({ label }) => label.number)))
  // One size for all names, but for a long word that needs a smaller one: it stands on the same line.
  const size = Math.min(look.name.max, ...parts.map(({ label }) => Math.max(look.name.min, label.name.size)))
  const lead = 1.04
  // From the number's top to the last name's tail; the names begin a sixth of a number under its foot.
  const under = number * 1.03
  const tall = under + size * (lead * (lines - 1) + TAIL) - number * CAP
  const top = (look.top + FOOT - tall) / 2 - number * CAP
  const left = Math.min(look.rest, number)
  const wide = Math.max(measure(written(rest, unit), left, 900), measure(rest.name, size, 700))
  return (
    <>
      {parts.map((part) => {
        const own = Math.min(number, part.label.number)
        return (
          <Line key={`${part.name} share`} x={part.label.x - (part.label.right ? 0 : own * 0.03)} y={top + (number - own) * BASE} size={own} weight={900} right={part.label.right}>
            {written(part, unit)}
          </Line>
        )
      })}
      {parts.map((part) => {
        const own = Math.min(size, part.label.name.size)
        return <Lines key={part.name} x={part.label.x} y={top + under + (size - own) * BASE} text={{ ...part.label.name, size: own }} lead={lead} right={part.label.right} />
      })}
      {rest.share > 0 && RIGHT - wide >= rest.x + look.left ? (
        <>
          <Line x={RIGHT} y={top + (number - left) * BASE} size={left} weight={900} right soft>
            {written(rest, unit)}
          </Line>
          <Line x={RIGHT} y={top + under} size={size} right soft>
            {rest.name}
          </Line>
        </>
      ) : null}
    </>
  )
}
