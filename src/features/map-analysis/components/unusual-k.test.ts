import { describe, expect, it } from 'vitest'
import { parseUnusualK, resolveUnusualK, unusualPresetOf } from './unusual-k'

describe('resolveUnusualK', () => {
  it('takes the reader’s k, else the author’s, else 3', () => {
    expect(resolveUnusualK(1.5, 2)).toBe(1.5)
    expect(resolveUnusualK(undefined, 2)).toBe(2)
    expect(resolveUnusualK(undefined, undefined)).toBe(3)
    expect(resolveUnusualK(Number.NaN, 2)).toBe(2)
    expect(resolveUnusualK(Number.POSITIVE_INFINITY, undefined)).toBe(3)
  })

  it('keeps k within 1–6 and at the nearest half', () => {
    expect(resolveUnusualK(2.3, undefined)).toBe(2.5)
    expect(resolveUnusualK(undefined, 2.2)).toBe(2)
    expect(resolveUnusualK(9, undefined)).toBe(6)
    expect(resolveUnusualK(0.2, undefined)).toBe(1)
    expect(resolveUnusualK(-4, undefined)).toBe(1)
  })
})

describe('parseUnusualK', () => {
  it('reads a number from 1 to 6 in steps of a half, with a comma or a point', () => {
    expect(parseUnusualK('2,5')).toBe(2.5)
    expect(parseUnusualK(' 2.5 ')).toBe(2.5)
    expect(parseUnusualK('1')).toBe(1)
    expect(parseUnusualK('6')).toBe(6)
    expect(parseUnusualK('4,0')).toBe(4)
  })

  it('rejects what is not such a number', () => {
    for (const text of ['9', '0,5', '6,5', '2,3', '', 'abc', '-2', '1e0', '2,5,5', 'Infinity']) expect(parseUnusualK(text)).toBeUndefined()
  })
})

describe('unusualPresetOf', () => {
  it('names the preset a k is, and none for another k', () => {
    expect([1.5, 2, 3, 2.5].map(unusualPresetOf)).toEqual(['wide', 'moderate', 'extreme', undefined])
  })
})
