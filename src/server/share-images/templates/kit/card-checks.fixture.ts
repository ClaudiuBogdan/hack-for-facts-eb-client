import { readFileSync } from 'node:fs'
import { createElement, type ReactElement } from 'react'
import { expect } from 'vitest'
import { layOut, type LaidOut } from '../../render'
import type { DrawingAssets } from '../../types'
import { AXIS, CARD_HEIGHT, CARD_WIDTH, FOOT, savedIn } from './kit'
import { KIT_FONT } from './metrics'
import { readPlaces, type PlacesFile } from './places'

/** What a drawing process has at hand: the logo and the shapes of the places. */
export const ASSETS: DrawingAssets = {
  logo: `data:image/png;base64,${readFileSync('public/logo.png').toString('base64')}`,
  places: readPlaces(JSON.parse(readFileSync('public/assets/share/places.json', 'utf8')) as PlacesFile),
}

/** How far a character's ink reaches over and under the line it stands on, as shares of the type size, from the outline the renderer draws. */
const glyphs = new Map<string, Promise<{ readonly over: number; readonly under: number }>>()
function glyph(character: string, weight: number) {
  const key = `${weight} ${character}`
  const known = glyphs.get(key)
  if (known) return known
  const size = 400
  const style = { position: 'absolute', left: 100, top: 100, display: 'flex', fontFamily: KIT_FONT, fontSize: size, fontWeight: weight, lineHeight: 1.1 } as const
  const read = layOut(createElement('div', { style: { display: 'flex', position: 'relative', width: CARD_WIDTH, height: CARD_HEIGHT } }, createElement('div', { style }, character))).then((svg) => {
    const line = 100 + LINE * size
    const ys = [...svg.matchAll(/ d="([^"]+)"/gu)].flatMap(([, d]) => [...d!.matchAll(/[-\d.]+[ ,]([-\d.]+)/gu)].map(([, y]) => Number(y)))
    // A space has no ink.
    return ys.length > 0 ? { over: (line - Math.min(...ys)) / size, under: (Math.max(...ys) - line) / size } : { over: 0, under: 0 }
  })
  glyphs.set(key, read)
  return read
}
/** Where letters stand in their box, as a share of the type size. */
const LINE = 0.914

/** A box of words, and where its letters are seen: from the top of the tallest to the end of the longest tail. */
export type WordBox = LaidOut & { readonly size: number; readonly line: number; readonly ink: { readonly top: number; readonly bottom: number } }

/** The boxes that hold words, as the renderer laid them out. */
export async function wordBoxes(element: ReactElement): Promise<WordBox[]> {
  const boxes: LaidOut[] = []
  await layOut(element, (box) => {
    const last = boxes[boxes.length - 1]
    // A line may be drawn in parts: it is one box of words.
    if (last?.textContent && box.type === 'span' && last.type === 'span' && last.top === box.top && last.height === box.height) boxes[boxes.length - 1] = { ...last, width: box.left + box.width - last.left, textContent: `${last.textContent} ${box.textContent}` }
    else boxes.push(box)
  })
  return Promise.all(
    boxes.filter((box) => box.textContent).map(async (box) => {
      const size = box.height / 1.1
      const line = box.top + LINE * size
      const reach = await Promise.all([...new Set(box.textContent)].map((character) => glyph(character, box.props.style?.fontWeight ?? 800)))
      return { ...box, size, line, ink: { top: line - size * Math.max(...reach.map(({ over }) => over)), bottom: line + size * Math.max(...reach.map(({ under }) => under)) } }
    }),
  )
}
export const wordsOf = async (element: ReactElement) => (await wordBoxes(element)).map((box) => box.textContent!.replace(/\u00a0/g, ' '))

/** Where a box's letters are seen: „7." and „.1" are drawn closer than they are laid out. */
const seen = ({ left, width, ink, textContent, size }: WordBox) => ({ x0: left, x1: left + width - savedIn(textContent!, size), y0: ink.top, y1: ink.bottom })
/** The least air between a large figure, the tail of its comma included, and the letters under it. */
const AIR = 10
const isFigure = ({ size, textContent }: WordBox) => size >= 40 && /^[−\d.,]+$/u.test(textContent!)

/** Words are 28 px at least; the source, which names who publishes the figure, is smaller on every card. */
export function expectReadable(boxes: readonly LaidOut[], card: string, least = 28) {
  for (const box of boxes) if (!/^(Sursa|Surse|Sources?): /u.test(box.textContent!)) expect(box.height / 1.1, `${card}: ${box.textContent}`).toBeGreaterThanOrEqual(least - 0.5)
}

/** Words that lie wholly inside the card and off one another, a large figure well off the line under it, no number of a drawing cut by a square crop. */
export function expectClean(boxes: readonly WordBox[], card: string) {
  for (const box of boxes) {
    // The centre square some apps crop to never cuts a drawing's words: „16%" would read „6%".
    const inDrawing = box.top < FOOT && /[%\d]|restul|the rest/u.test(box.textContent!) && box.left !== AXIS
    for (const edge of [285, 915]) expect(inDrawing && box.left < edge && box.left + box.width > edge, `${card}: ${box.textContent} at ${edge}`).toBe(false)
    expect(box.left, `${card}: ${box.textContent}`).toBeGreaterThanOrEqual(0)
    expect(box.left + box.width, `${card}: ${box.textContent}`).toBeLessThanOrEqual(CARD_WIDTH)
    expect(box.top, `${card}: ${box.textContent}`).toBeGreaterThanOrEqual(20)
    expect(box.top + box.height, `${card}: ${box.textContent}`).toBeLessThanOrEqual(CARD_HEIGHT - 20)
    for (const other of boxes) {
      const [a, b] = [seen(box), seen(other)]
      const over = box !== other && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
      expect(over, `${card}: „${box.textContent}" on „${other.textContent}"`).toBe(false)
      if (isFigure(box) && a.x0 < b.x1 && b.x0 < a.x1 && other.line > box.line + 1) expect(b.y0 - a.y1, `${card}: the air under „${box.textContent}", over „${other.textContent}"`).toBeGreaterThanOrEqual(AIR)
    }
  }
}
