import { expect, it } from 'vitest'
import type { AwardMark } from './award-rows'
import { placedMarks, shortRanking } from './mark-list'

const mark = (id: string, amount: number | null, day: string | null = '2025-05-14'): AwardMark => ({ id, amount, day, kind: 'ordinary', title: id })

it('ranks the marks a chart can place, and no other', () => {
  expect(placedMarks([mark('small', 5), mark('none', null), mark('large', 50), mark('undated', 90, null), mark('zero', 0)]).map(({ place, mark: { id } }) => [place, id])).toEqual([[1, 'large'], [2, 'small']])
})

it('lists the first few, then the page’s own contract with its place', () => {
  const marks = Array.from({ length: 9 }, (_, i) => mark(`r${i + 1}`, 100 - i))
  expect(shortRanking(marks, 'r7', 3).map(({ place, gap }) => [place, gap])).toEqual([[1, false], [2, false], [3, false], [7, true]])
  expect(shortRanking(marks, 'r4', 3).map(({ place, gap }) => [place, gap])).toEqual([[1, false], [2, false], [3, false], [4, false]])
  expect(shortRanking(marks, 'r2', 3)).toHaveLength(3)
})
