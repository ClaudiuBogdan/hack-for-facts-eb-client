import { describe, expect, it, vi } from 'vitest'
import { actsAfterOffChart, actsBeforeOffChart, actsHidden, actsOfOtherYearsOffChart, actsWithoutYearOffChart } from './analytics-counts'

// a Romanian page: its numbers as Romanian writes them (the test Lingui's own locale is "en")
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/**
 * The sentences that count acts left off a chart or a list: each a whole plural, so the verb agrees with one act as
 * with many (and the English catalogue can say "1 act … is" and "2 acts … are").
 */
describe('the counts of acts left off', () => {
  it('agree with one act, a few and many', () => {
    expect([1, 2, 20].map(actsWithoutYearOffChart)).toEqual([
      '1 act fără număr sau an nu e pe grafic.',
      '2 acte fără număr sau an nu sunt pe grafic.',
      '20 de acte fără număr sau an nu sunt pe grafic.',
    ])
    expect([1, 2, 300].map((n) => actsBeforeOffChart(n, 1990))).toEqual([
      '1 act dinainte de 1990 nu e pe grafic.',
      '2 acte dinainte de 1990 nu sunt pe grafic.',
      '300 de acte dinainte de 1990 nu sunt pe grafic.',
    ])
    expect([1, 5, 20].map((n) => actsAfterOffChart(n, 2026))).toEqual([
      '1 act datat după 2026 nu e pe grafic.',
      '5 acte datate după 2026 nu sunt pe grafic.',
      '20 de acte datate după 2026 nu sunt pe grafic.',
    ])
    expect([1, 2, 1_000].map(actsOfOtherYearsOffChart)).toEqual([
      '1 act din alți ani nu e pe grafic.',
      '2 acte din alți ani nu sunt pe grafic.',
      '1.000 de acte din alți ani nu sunt pe grafic.',
    ])
    expect([1, 3, 27].map(actsHidden)).toEqual([
      '1 act al selecției nu poate fi afișat (restricționat după calcul).',
      '3 acte ale selecției nu pot fi afișate (restricționate după calcul).',
      '27 de acte ale selecției nu pot fi afișate (restricționate după calcul).',
    ])
  })
})
