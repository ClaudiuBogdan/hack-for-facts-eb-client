import { describe, expect, it } from 'vitest'
import { EDITORIAL_SCRIM_GUESS_BLOCK, SCRIM_FADE, SCRIM_INSET, SCRIM_OPACITY, editorialScrim, editorialScrimOpacity, editorialScrimSize } from './map-viewer-scrim'

/** A two-line title and its description in a 400 px block. */
const BLOCK = { width: 400, height: 104 }

describe('editorialScrimSize', () => {
  it('is the text block plus its 12 px inset and the fades: 40 px across, 28 px down', () => {
    expect(SCRIM_FADE).toEqual({ across: 40, down: 28 })
    expect(editorialScrimSize(BLOCK)).toEqual({ width: 452, height: 144 })
  })

  it('rounds a fractional block up, so the fade never stops short', () => {
    expect(editorialScrimSize({ width: 300.2, height: 80.5 })).toEqual({ width: 353, height: 121 })
  })

  it('has no minimum: a short title gets a small scrim', () => {
    expect(editorialScrimSize({ width: 120, height: 24 })).toEqual({ width: 172, height: 64 })
  })

  it('sizes the guess before the block is measured the same way', () => {
    expect(editorialScrimSize(EDITORIAL_SCRIM_GUESS_BLOCK)).toEqual({ width: 436, height: 136 })
  })
})

describe('editorialScrimOpacity', () => {
  const at = (x: number, y: number) => editorialScrimOpacity({ block: BLOCK, x, y })
  const textRight = SCRIM_INSET + BLOCK.width
  const textBottom = SCRIM_INSET + BLOCK.height

  it('keeps the whole text block at 75 %, flat, its far corner included', () => {
    expect(SCRIM_OPACITY).toBe(0.75)
    for (const [x, y] of [
      [SCRIM_INSET, SCRIM_INSET],
      [textRight, SCRIM_INSET],
      [SCRIM_INSET, textBottom],
      [textRight, textBottom],
    ] as const) {
      expect(at(x, y)).toBeCloseTo(0.75)
    }
  })

  it('reaches 0 exactly at the right and the bottom edges, 40 px and 28 px past the text', () => {
    expect(textRight + SCRIM_FADE.across).toBe(452)
    expect(textBottom + SCRIM_FADE.down).toBe(144)
    for (const y of [0, 40, 116, 143]) expect(at(452, y)).toBe(0)
    for (const x of [0, 200, 412, 451]) expect(at(x, 144)).toBe(0)
  })

  it('fades without a step: each 2 px across the margin changes it by less than 6 points', () => {
    let previous = at(textRight, 0)
    for (let x = textRight + 2; x <= 452; x += 2) {
      const next = at(x, 0)
      expect(previous - next).toBeLessThan(0.06)
      expect(next).toBeLessThanOrEqual(previous)
      previous = next
    }
  })
})

describe('editorialScrim', () => {
  it('gives the size and two eased masks, across from the text’s right edge and down from its bottom', () => {
    const scrim = editorialScrim(BLOCK)
    expect(scrim.width).toBe(452)
    expect(scrim.height).toBe(144)
    expect(scrim.maskImage).toBe(
      'linear-gradient(to right, rgb(0 0 0 / 1) 412px, rgb(0 0 0 / 0.72) 424px, rgb(0 0 0 / 0.36) 436px, rgb(0 0 0 / 0.1) 446px, rgb(0 0 0 / 0) 452px), ' +
        'linear-gradient(to bottom, rgb(0 0 0 / 1) 116px, rgb(0 0 0 / 0.72) 124px, rgb(0 0 0 / 0.36) 133px, rgb(0 0 0 / 0.1) 140px, rgb(0 0 0 / 0) 144px)',
    )
  })
})
