import { describe, expect, it } from 'vitest'
import { EDITORIAL_SCRIM_GUESS_BLOCK, SCRIM_INSET, editorialScrim, editorialScrimOpacity, editorialScrimSize } from './map-viewer-scrim'

/** A two-line title and its description in a 400 px block. */
const BLOCK = { width: 400, height: 104 }

describe('editorialScrimSize', () => {
  it('is the text block plus 96 px of width and 64 px of height', () => {
    expect(editorialScrimSize(BLOCK)).toEqual({ width: 496, height: 168 })
  })

  it('rounds a fractional block up, so the fade never stops short', () => {
    expect(editorialScrimSize({ width: 300.2, height: 80.5 })).toEqual({ width: 397, height: 145 })
  })

  it('is never under 360 × 120', () => {
    expect(editorialScrimSize({ width: 120, height: 24 })).toEqual({ width: 360, height: 120 })
  })

  it('guesses the old fixed size before the block is measured', () => {
    expect(editorialScrimSize(EDITORIAL_SCRIM_GUESS_BLOCK)).toEqual({ width: 480, height: 160 })
  })
})

describe('editorialScrimOpacity', () => {
  const at = (x: number, y: number) => editorialScrimOpacity({ block: BLOCK, x, y })
  const textRight = SCRIM_INSET + BLOCK.width
  const textBottom = SCRIM_INSET + BLOCK.height

  it('keeps the whole text block at least 85 % (95 %, flat), its far corner included', () => {
    for (const [x, y] of [
      [SCRIM_INSET, SCRIM_INSET],
      [textRight, SCRIM_INSET],
      [SCRIM_INSET, textBottom],
      [textRight, textBottom],
    ] as const) {
      expect(at(x, y)).toBeGreaterThanOrEqual(0.85)
    }
    expect(at(textRight, textBottom)).toBeCloseTo(0.95)
  })

  it('reaches 0 exactly at the right and the bottom edges, everywhere along them', () => {
    for (const y of [0, 40, 116, 167]) expect(at(496, y)).toBe(0)
    for (const x of [0, 200, 412, 495]) expect(at(x, 168)).toBe(0)
  })

  it('fades without a step: each 4 px across the margin changes it by less than 6 points', () => {
    let previous = at(textRight, 0)
    for (let x = textRight + 4; x <= 496; x += 4) {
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
    expect(scrim.width).toBe(496)
    expect(scrim.height).toBe(168)
    expect(scrim.maskImage).toBe(
      'linear-gradient(to right, rgb(0 0 0 / 1) 412px, rgb(0 0 0 / 0.72) 437px, rgb(0 0 0 / 0.36) 462px, rgb(0 0 0 / 0.1) 483px, rgb(0 0 0 / 0) 496px), ' +
        'linear-gradient(to bottom, rgb(0 0 0 / 1) 116px, rgb(0 0 0 / 0.72) 132px, rgb(0 0 0 / 0.36) 147px, rgb(0 0 0 / 0.1) 160px, rgb(0 0 0 / 0) 168px)',
    )
  })
})
