import type { ReactElement, ReactNode } from 'react'
import type { ShareImageLocale } from '../../types'
import { CHARS, KIT_FONT, WIDTHS } from './metrics'

/**
 * The share card kit (the owner's choice of 23 December 2026: „bold, clean, understood at once"). A card is one strong
 * flat ground, a few bold words on one left axis and one large simple drawing, with the brand at its foot.
 *
 * - The ground says the domain: `GROUNDS`, one per family. Drawings are its lighter `tone`; white is for the words and
 *   for a real place.
 * - The words start at `AXIS` and end by `AXIS + MEASURE`, inside the centre square some apps crop a preview to. They are
 *   measured before they are drawn (`fitted`), so nothing relies on `overflow: hidden`, which no card may use: a shape far
 *   outside such a box aborts the rasteriser, and with it the process.
 * - A drawing with values stands on `FOOT`, over a strip that holds the brand and, right of it, the source.
 * - Every coordinate of a drawing goes through `px`, `py` or `at`.
 */

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630
/** The left edge of every word. */
export const AXIS = 300
/** The widest a line of words may be. */
export const MEASURE = 612
/** The centre square some apps crop a preview to. */
const SQUARE = { from: (CARD_WIDTH - CARD_HEIGHT) / 2, to: (CARD_WIDTH + CARD_HEIGHT) / 2 } as const
/** Where a drawing with values stands, over the strip that holds the brand and the source. */
export const FOOT = 554

type Ground = {
  /** Top and foot of the card: one colour that falls calmly into a deeper one. */
  readonly from: string
  readonly to: string
  /** The one lighter tone of a flat drawing on it. */
  readonly tone: string
  /** The words. */
  readonly ink: string
}
const WHITE = '#ffffff'

/** One ground per family, all from the range of the logo's facets: sky, blue, violet, purple, magenta. */
export const GROUNDS = {
  money: { from: '#2a42e2', to: '#1624a0', tone: '#5872f5', ink: WHITE },
  statistics: { from: '#22b4ee', to: '#8fe2fc', tone: '#d8f5ff', ink: '#0b0f3d' },
  parliament: { from: '#5b2be6', to: '#35129e', tone: '#8a6cff', ink: WHITE },
  law: { from: '#7a22b8', to: '#4a0f86', tone: '#a75fe0', ink: WHITE },
  elections: { from: '#b3208f', to: '#6d0f63', tone: '#dc62bd', ink: WHITE },
  justice: { from: '#3b41a6', to: '#191c5e', tone: '#808af0', ink: WHITE },
  companies: { from: '#0a78c2', to: '#064a86', tone: '#4aaae6', ink: WHITE },
  ngos: { from: '#d12f74', to: '#8c1650', tone: '#f27fae', ink: WHITE },
  enterprises: { from: '#0c7f96', to: '#07495f', tone: '#45b3c8', ink: WHITE },
  map: { from: '#1a2bb8', to: '#0d1470', tone: '#4a62f0', ink: WHITE },
} as const satisfies Record<string, Ground>
export type GroundName = keyof typeof GROUNDS
/** Three steps of blue for a drawing with values, the one the card is about first. White words of 24 px and more stand on each. */
export const MONEY_STEPS = ['#6a83fd', '#4a63f0', '#3147d6'] as const

const EDGE = 60
const clamp = (value: number, size: number) => Math.min(size + EDGE, Math.max(-EDGE, Number.isNaN(value) ? 0 : value))
/** Every coordinate of a drawing passes through these: nothing can stand more than 60 px outside the card. */
export const px = (x: number): number => Math.round(clamp(x, CARD_WIDTH) * 10) / 10
export const py = (y: number): number => Math.round(clamp(y, CARD_HEIGHT) * 10) / 10
export const at = (x: number, y: number): string => `${px(x)} ${py(y)}`

/**
 * The card: its ground, then the drawing (`picture`: SVG shapes in card coordinates), then the words. The ground is
 * painted in the same SVG; every row of it is one colour, which adds next to nothing to the PNG.
 */
export function Frame({ ground, picture, children }: { readonly ground: GroundName; readonly picture?: ReactNode; readonly children?: ReactNode }): ReactElement {
  const { from, to, ink } = GROUNDS[ground]
  return (
    <div style={{ width: CARD_WIDTH, height: CARD_HEIGHT, display: 'flex', position: 'relative', backgroundColor: from, color: ink, fontFamily: KIT_FONT }}>
      <svg width={CARD_WIDTH} height={CARD_HEIGHT} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        <defs>
          <linearGradient id="ground" x1="0" x2="0" y1="0" y2={CARD_HEIGHT} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <path d={`M0 0H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} fill="url(#ground)" />
        {picture}
      </svg>
      {children}
    </div>
  )
}

export type Weight = keyof typeof WIDTHS
/** Letter spacing as a share of the size: large words want to stand closer. */
const track = (size: number) => (size >= 60 ? -0.03 : size >= 36 ? -0.018 : 0)
const WIDEST = CHARS.indexOf('W')

/** A 1 that stands alone („1 Decembrie", „la 1 ianuarie") and the letter after it are two strokes side by side: they need this much more air, as a share of the size. */
const AFTER_ONE = 0.1
const LONE_ONE = /(?<!\S)1(?=\s\S)/gu

/** The width of a line in px, from the font's own advance widths. */
export function measure(text: string, size: number, weight: Weight): number {
  const widths = WIDTHS[weight]
  return (text.match(LONE_ONE)?.length ?? 0) * AFTER_ONE * size + [...text].reduce((sum, char) => sum + ((widths[CHARS.indexOf(char)] ?? widths[WIDEST]!) / 1000 + track(size)) * size, 0)
}

export type Fitted = { readonly size: number; readonly lines: readonly string[] }
type Room = { readonly weight: Weight; readonly width: number; readonly lines: number }

/** Small words that only open what follows them: a line does not end with one, nor a cut text. Budget reports write „si". */
const OPENERS = 'și|si|a|al|ai|ale|de|din|în|la|cu|pe|pentru|privind|unor|unui|unei|precum|the|of|and|to|for|in'
const ENDS_OPEN = new RegExp(`(^|\\s)(${OPENERS})$`, 'u')
const OPEN_TAIL = new RegExp(`([\\s,;:–-]+(${OPENERS}))*[\\s,;:–-]*$`, 'u')

/** The words, each small one with the word it opens, unless the two together are wider than a line. */
function pieces(text: string, size: number, { weight, width }: Pick<Room, 'weight' | 'width'>): string[] {
  const joined = text.split(' ').reduce<string[]>((set, word) => {
    const last = set[set.length - 1]
    return last !== undefined && ENDS_OPEN.test(last) ? [...set.slice(0, -1), `${last} ${word}`] : [...set, word]
  }, [])
  return joined.flatMap((piece) => (measure(piece, size, weight) > width ? piece.split(' ') : [piece]))
}

function wrap(text: string, size: number, room: Pick<Room, 'weight' | 'width'>): string[] {
  return pieces(text, size, room).reduce<string[]>((lines, piece) => {
    const last = lines[lines.length - 1]
    if (last !== undefined && measure(`${last} ${piece}`, size, room.weight) <= room.width) return [...lines.slice(0, -1), `${last} ${piece}`]
    return [...lines, piece]
  }, [])
}

/** The same number of lines, as even as they can be, so that no word is left alone. */
function even(text: string, size: number, room: Room): string[] {
  let best = wrap(text, size, room)
  for (let width = room.width - 10; width > room.width / 3; width -= 10) {
    const next = wrap(text, size, { ...room, width })
    if (next.length > best.length || next.some((line) => measure(line, size, room.weight) > width || ENDS_OPEN.test(line))) break
    best = next
  }
  return best
}

/** A text cut at a word: the ellipsis never follows a comma or a small word. */
export const ended = (text: string) => `${text.replace(OPEN_TAIL, '')}…`

/** The longest text that is measured: past it no card has room, and a text of thousands of letters costs time. */
const LONGEST = 400

/**
 * `text` at the largest size, from `max` down to `min`, at which it takes at most `lines` lines of `width`. What does not fit
 * at `min` is cut at a word with an ellipsis, and a single word too long for a line at a letter.
 */
export function fitted({ text, max, min, ...room }: Room & { readonly text: string; readonly max: number; readonly min: number }): Fitted {
  const fits = (words: string, size: number) => {
    const set = wrap(words, size, room)
    return set.length <= room.lines && set.every((line) => measure(line, size, room.weight) <= room.width)
  }
  if (text.length <= LONGEST) {
    for (let size = max; size >= min; size -= 1) if (fits(text, size)) return { size, lines: even(text, size, room) }
  }
  const words = text.slice(0, LONGEST).split(' ')
  for (let kept = words.length; kept > 0; kept -= 1) {
    const short = ended(words.slice(0, kept).join(' '))
    if (fits(short, min)) return { size: min, lines: even(short, min, room) }
  }
  const letters = [...words[0]!]
  while (letters.length > 1 && measure(`${letters.join('')}…`, min, room.weight) > room.width) letters.pop()
  return { size: min, lines: [`${letters.join('')}…`] }
}

/** On the money ground still 4.5:1. */
export const SOFT = 0.82

type LineProps = { readonly x: number; readonly y: number; readonly size: number; readonly weight?: Weight; readonly right?: boolean; readonly soft?: boolean; readonly children: string }
/**
 * „7." and „.1", with a comma as well: the renderer draws the two closer than it lays them out, by this share of the size, and what that saves
 * would stand as a gap after the word. The next word is moved up by it.
 */
const SAVED = 0.09
export const savedIn = (word: string, size: number) => SAVED * size * ((word.match(/7[.,]/gu)?.length ?? 0) + (word.match(/[.,]1/gu)?.length ?? 0))
const OWN_SPACE = /(?<=(?:7[.,]|[.,]1)\S*|(?<!\S)1)\s(?=\S)/u
/** The space before each part, by the word it follows. */
const spacesOf = (parts: readonly string[], size: number, weight: Weight) =>
  parts.map((_, index) => {
    if (index === 0) return 0
    const word = parts[index - 1]!.split(/\s/u).pop()!
    return measure(' ', size, weight) + (word === '1' ? AFTER_ONE * size : -savedIn(word, size))
  })
/** One line of words: `x` is its left end, or its right end with `right`; `y` its top; `soft` for words that stand back. */
export function Line({ x, y, size, weight = 700, right = false, soft = false, children }: LineProps): ReactElement {
  const parts = children.split(OWN_SPACE)
  const spaces = spacesOf(parts, size, weight)
  return (
    <div
      style={{
        position: 'absolute',
        ...(right ? { right: CARD_WIDTH - px(x) } : { left: px(x) }),
        top: py(y),
        display: 'flex',
        whiteSpace: 'nowrap',
        fontSize: size,
        fontWeight: weight,
        lineHeight: 1.1,
        letterSpacing: track(size) * size,
        ...(soft ? { opacity: SOFT } : {}),
      }}
    >
      {parts.length === 1 ? children : parts.map((part, index) => <span key={index} style={{ marginLeft: spaces[index] }}>{part}</span>)}
    </div>
  )
}

/**
 * The room for a drawing's words between `from` and `to`: wholly inside the centre square or wholly outside, so that a crop
 * never cuts a number into another one („16%" into „6%"). The first such room of `wanted` px, else the widest.
 */
export function roomFor(from: number, to: number, wanted: number): { readonly x: number; readonly width: number } {
  const rooms = [[from, Math.min(to, SQUARE.from)], [Math.max(from, SQUARE.from + 3), Math.min(to, SQUARE.to - 3)], [Math.max(from, SQUARE.to + 3), to]] as const
  const wide = rooms.map(([x, end]) => ({ x, width: Math.max(0, end - x) }))
  return wide.find(({ width }) => width >= wanted) ?? wide.reduce((most, room) => (room.width > most.width ? room : most))
}

/** How many px before `end` lie clear of the centre square's edges, back to `from` at most. */
export function clearBefore(from: number, end: number): number {
  const edge = [SQUARE.to, SQUARE.from].find((at) => at < end)
  return end - Math.max(from, edge === undefined ? from : edge + 3)
}

/** A capital with a roof („Î") rises over the others, into the line above it. */
export const hasRoof = (text: string): boolean => /[ĂÁÂÉÍÎÓÖŐÚÜŰ]/u.test(text)

/** Fitted words, line under line; `lead` is the step between lines as a share of the size; with `right`, `x` is their right end. */
export function Lines({ x, y, text, weight = 700, lead = 1.12, right = false }: { readonly x: number; readonly y: number; readonly text: Fitted; readonly weight?: Weight; readonly lead?: number; readonly right?: boolean }): ReactElement {
  // Under another line, a roof takes a little more.
  const roofs = (index: number) => text.lines.slice(1, index + 1).filter(hasRoof).length * text.size * 0.07
  return (
    <>
      {text.lines.map((line, index) => (
        <Line key={index} x={x} y={y + index * text.size * lead + roofs(index)} size={text.size} weight={weight} right={right}>
          {line}
        </Line>
      ))}
    </>
  )
}

/** The right end of the source's line, and of what else stands at the right margin. */
export const RIGHT = CARD_WIDTH - 44

/** The logo and the site's name: in the middle of the foot, or at `x` when a card opens with it. */
export function Brand({ logo, x, y = 562, size = 30 }: { readonly logo: string; readonly x?: number; readonly y?: number; readonly size?: number }): ReactElement {
  const gem = Math.round(size * 1.4)
  return (
    <div
      style={{
        position: 'absolute',
        left: x ?? 0,
        top: y,
        ...(x === undefined ? { width: CARD_WIDTH, justifyContent: 'center' } : {}),
        display: 'flex',
        alignItems: 'center',
        fontSize: size,
        fontWeight: 800,
        letterSpacing: -size * 0.02,
      }}
    >
      <img src={logo} width={gem} height={Math.round((gem * 395) / 415)} style={{ marginRight: Math.round(size * 0.4) }} />
      <div style={{ display: 'flex' }}>Transparenta.eu</div>
    </div>
  )
}

/**
 * Who publishes the card's figure, at the right of the brand's line. A card without a figure names no source. `other`: a second one, for other
 * words or years; the two together stay out of the centre square where their names are short enough.
 */
export function Source({ locale, name, other }: { readonly locale: ShareImageLocale; readonly name: string; readonly other?: string }): ReactElement {
  const [one, several] = locale === 'ro' ? ['Sursa', 'Surse'] : ['Source', 'Sources']
  const text = other ? `${several}: ${name}, ${other}` : `${one}: ${name}`
  const within = (width: number) => fitted({ text, weight: 600, width, lines: 1, max: 24, min: 20 })
  const beside = within(RIGHT - 915)
  const words = other && beside.lines[0] === text ? beside : within(370)
  return (
    <Line x={RIGHT} y={571} size={words.size} weight={600} right>
      {words.lines[0]!}
    </Line>
  )
}

/** Where letters stand in a line's box, how far the tallest rise over it, and how far a figure's comma hangs under it: shares of the type size. */
export const BASE = 0.914
const TALLEST = 0.765
const COMMA = 0.175
/** The air between a figure, the tail of its comma included, and the tallest letters of the line under it. */
const AIR = 12
/** From the top of a figure to the top of the line under it, by their sizes. */
export const underFigure = (figure: number, line: number): number => figure * (BASE + COMMA) + AIR - line * (BASE - TALLEST)

const UNIT = { size: 0.36, gap: 0.11 } as const
/** The size, at most `max`, at which a figure and its unit take `width` or less, and the width they take. */
export function figureSet({ figure, unit, max, width = MEASURE }: { readonly figure: string; readonly unit: string; readonly max: number; readonly width?: number }): { readonly size: number; readonly wide: number } {
  const wide = (size: number) => measure(figure, size, 900) + (unit ? UNIT.gap * size + measure(unit, size * UNIT.size, 800) : 0)
  // Small letters stand wider apart: what fits by proportion may be a little too wide.
  let size = Math.min(max, Math.floor((max * width) / wide(max)))
  while (size > 1 && wide(size) > width) size -= 1
  return { size, wide: wide(size) }
}

/** The large figure, its unit smaller on the same line: `y` is the top of the figure. */
export function Figure({ x, y, figure, unit, size }: { readonly x: number; readonly y: number; readonly figure: string; readonly unit: string; readonly size: number }): ReactElement {
  // Digits of this size begin a little inside their box: moved left, they stand on the axis of the words.
  const left = x - size * 0.035
  return (
    <>
      <Line x={left} y={y} size={size} weight={900}>
        {figure}
      </Line>
      {/* Both stand on one line. */}
      <Line x={left + measure(figure, size, 900) - savedIn(figure, size) + UNIT.gap * size} y={y + BASE * size * (1 - UNIT.size)} size={size * UNIT.size} weight={800}>
        {unit}
      </Line>
    </>
  )
}
