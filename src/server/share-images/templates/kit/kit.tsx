import type { ReactElement, ReactNode } from 'react'
import type { ShareImageLocale } from '../../types'
import { CHARS, WIDTHS } from './metrics'

/**
 * The share card kit (the owner's choice of 23 December 2026: „bold, clean, understood at once"). A card is one strong
 * flat ground, a few bold words on one left axis and one large simple drawing, with the brand at its foot.
 *
 * - The ground says the domain: `GROUNDS`, one per family. Drawings are its lighter `tone`; white is for the words and
 *   for a real place.
 * - The words start at `AXIS` and end by `AXIS + MEASURE`, inside the centre square some apps crop a preview to. They are
 *   measured before they are drawn (`fitted`), so nothing relies on `overflow: hidden`, which no card may use: a shape far
 *   outside such a box aborts the rasteriser, and with it the process.
 * - Every coordinate of a drawing goes through `px`, `py` or `at`.
 */

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630
/** The left edge of every word. */
export const AXIS = 300
/** The widest a line of words may be. */
export const MEASURE = 612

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
    <div style={{ width: CARD_WIDTH, height: CARD_HEIGHT, display: 'flex', position: 'relative', backgroundColor: from, color: ink, fontFamily: 'Inter' }}>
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

/** The width of a line in px, from the font's own advance widths. */
export function measure(text: string, size: number, weight: Weight): number {
  const widths = WIDTHS[weight]
  return [...text].reduce((sum, char) => sum + ((widths[CHARS.indexOf(char)] ?? widths[WIDEST]!) / 1000 + track(size)) * size, 0)
}

export type Fitted = { readonly size: number; readonly lines: readonly string[] }
type Room = { readonly weight: Weight; readonly width: number; readonly lines: number }

/** Small words that only open what follows them: a line does not end with one, nor a cut text. */
const OPENERS = 'și|a|al|ai|ale|de|din|în|la|cu|pe|pentru|privind|unor|unui|unei|precum|the|of|and|to|for|in'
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

/** An ellipsis never follows a comma or a small word. */
const ended = (text: string) => `${text.replace(OPEN_TAIL, '')}…`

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

type LineProps = { readonly x: number; readonly y: number; readonly size: number; readonly weight?: Weight; readonly right?: boolean; readonly children: string }
/** One line of words: `x` is its left end, or its right end with `right`; `y` its top. */
export function Line({ x, y, size, weight = 700, right = false, children }: LineProps): ReactElement {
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
      }}
    >
      {children}
    </div>
  )
}

/** Fitted words, line under line; `lead` is the step between lines as a share of the size. */
export function Lines({ x, y, text, weight = 700, lead = 1.12 }: { readonly x: number; readonly y: number; readonly text: Fitted; readonly weight?: Weight; readonly lead?: number }): ReactElement {
  return (
    <>
      {text.lines.map((line, index) => (
        <Line key={index} x={x} y={y + index * text.size * lead} size={text.size} weight={weight}>
          {line}
        </Line>
      ))}
    </>
  )
}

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

/** Who publishes the card's figure, top right. A card without a figure names no source. */
export function Source({ locale, name }: { readonly locale: ShareImageLocale; readonly name: string }): ReactElement {
  const words = fitted({ text: `${locale === 'ro' ? 'Sursa' : 'Source'}: ${name}`, weight: 600, width: 560, lines: 1, max: 24, min: 24 })
  return (
    <Line x={CARD_WIDTH - 44} y={24} size={24} weight={600} right>
      {words.lines[0]!}
    </Line>
  )
}
