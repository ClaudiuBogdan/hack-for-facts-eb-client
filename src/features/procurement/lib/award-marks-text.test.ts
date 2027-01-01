import { describe, expect, it, vi } from 'vitest'
import { drawableMarks, type AwardMarks } from './award-marks'
import { marksCaption, profileMarksCaption } from './award-marks-text'
import type { ProfileSide } from './notice-groups'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/** `valued` contracts with an amount in lei, then `unvalued` the analysis counts none for, as the read lists them, out of `total`. */
const marksOf = (valued: number, unvalued: number, total: number): AwardMarks => ({
  total,
  rows: Array.from({ length: valued + unvalued }, (_, index) => ({ id: `c${index}`, day: '2025-03-04', title: null, amount: index < valued ? 1000 : null })),
})
const said = (marks: AwardMarks, side: ProfileSide, words = '2025') => profileMarksCaption(marks, drawableMarks(marks.rows).length, side, words)

describe('the caption of a profile’s drawing of contracts', () => {
  it('says the period’s contracts when every one is drawn', () => {
    expect(said(marksOf(12, 0, 12), 'institution')).toBe('Contractele din 2025, după dată și valoare')
    expect(said(marksOf(12, 0, 12), 'firm')).toBe('Contractele din 2025, după dată și valoare')
  })

  it('says how many of the period’s the largest are, and on a firm’s page that a joint win is not among them, however large', () => {
    expect(said(marksOf(50, 0, 247), 'firm', 'ultimele 12 luni')).toBe('Cele mai mari 50 din cele 247 de contracte din ultimele 12 luni, fără cele câștigate în asociere')
    // An institution's own joint awards are drawn: no such words.
    expect(said(marksOf(50, 0, 119), 'institution')).toBe('Cele mai mari 50 din cele 119 contracte din 2025')
  })

  it('says what is left out where some are not drawn: joint wins on a firm’s page alone', () => {
    expect(said(marksOf(31, 3, 34), 'firm', 'ultimele 12 luni')).toBe('31 din cele 34 de contracte din ultimele 12 luni, fără cele în verificare, în asociere sau fără valoare')
    expect(said(marksOf(45, 2, 47), 'institution')).toBe('45 din cele 47 de contracte din 2025, fără cele în verificare sau fără valoare')
    // More than a page of them, and every one with an amount drawn: not „the largest".
    expect(said(marksOf(45, 5, 60), 'institution')).toBe('45 din cele 60 de contracte din 2025, fără cele în verificare sau fără valoare')
  })

  it('keeps the home page’s own words', () => {
    expect(marksCaption(marksOf(50, 0, 1234), 50, '2025')).toBe('Cele mai mari din 2025, după dată și valoare: 50 de contracte din 1.234')
    expect(marksCaption(marksOf(12, 0, 12), 12, '2025')).toBe('Contractele din 2025, după dată și valoare')
    expect(marksCaption(marksOf(12, 1, 13), 12, '2025')).toBe('12 contracte din 2025 cu valoare în lei, după dată și valoare')
  })
})
