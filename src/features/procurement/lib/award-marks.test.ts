import { describe, expect, it } from 'vitest'
import { placedMarks, placeInSpan, powersOf, readerShown, shortRanking, spanMonths, type AwardMark } from './award-marks'

const mark = (id: string, amount: number | null, day: string | null = '2025-05-14'): AwardMark => ({ id, amount, day, title: id })

describe('award marks', () => {
  it('ranks the ones a chart can place, and no other', () => {
    expect(
      placedMarks([mark('small', 5), mark('none', null), mark('large', 50), mark('undated', 90, null), mark('zero', 0)]).map(({ place, mark: { id } }) => [place, id]),
    ).toEqual([
      [1, 'large'],
      [2, 'small'],
    ])
  })

  it('lists the first few, then the page’s own contract with its place', () => {
    const marks = Array.from({ length: 9 }, (_, i) => mark(`r${i + 1}`, 100 - i))
    expect(shortRanking(marks, 'r7', 3).map(({ place, gap }) => [place, gap])).toEqual([
      [1, false],
      [2, false],
      [3, false],
      [7, true],
    ])
    expect(shortRanking(marks, 'r4', 3).map(({ place, gap }) => [place, gap])).toEqual([
      [1, false],
      [2, false],
      [3, false],
      [4, false],
    ])
    expect(shortRanking(marks, 'r2', 3)).toHaveLength(3)
  })

  it('gives equal amounts one place, and keeps the page’s own contract listed when its place is above its row', () => {
    const marks = [mark('a', 9), mark('b', 7), mark('c', 7), mark('d', 7), mark('e', 1)]
    expect(placedMarks(marks).map(({ place, mark: { id } }) => [place, id])).toEqual([
      [1, 'a'],
      [2, 'b'],
      [2, 'c'],
      [2, 'd'],
      [5, 'e'],
    ])
    expect(shortRanking(marks, 'd', 2).map(({ place, mark: { id }, gap }) => [place, id, gap])).toEqual([
      [1, 'a', false],
      [2, 'b', false],
      [2, 'd', true],
    ])
  })

  it('never starts the scale below 100 lei, whatever a contract of a few bani asks', () => {
    expect(powersOf([0.01, 12_000, 6_600_000])).toEqual({ from: 2, to: 7 })
    expect(powersOf([0.01])).toEqual({ from: 2, to: 4 })
  })

  it('spans whole powers of ten, two steps at least', () => {
    expect(powersOf([12_000, 6_600_000_000])).toEqual({ from: 4, to: 10 })
    expect(powersOf([5_000])).toEqual({ from: 3, to: 5 })
    expect(powersOf([])).toEqual({ from: 3, to: 5 })
  })

  it('places a day in twelve months, whichever month they start in', () => {
    expect(placeInSpan('2025-01-01', '2025-01')).toBe(0)
    expect(placeInSpan('2025-07-02', '2025-01')).toBeCloseTo(0.5, 2)
    expect(placeInSpan('2026-01-01', '2025-11')).toBeCloseTo(61 / 365, 3)
    expect(spanMonths('2025-11').slice(0, 3)).toEqual(['2025-11', '2025-12', '2026-01'])
  })

  it('sets a company’s name in reading case, and leaves a masked or foreign name as served', () => {
    expect(readerShown({ kind: 'company', name: 'CONSTRUCT EXEMPLU SRL', code: '1234567' }).name).toBe('Construct Exemplu SRL')
    expect(readerShown({ kind: 'masked', name: 'I*** P***', code: null }).name).toBe('I*** P***')
    expect(readerShown({ kind: 'foreign', name: 'EXAMPLE A.S.', country: 'TR' }).name).toBe('EXAMPLE A.S.')
  })
})
