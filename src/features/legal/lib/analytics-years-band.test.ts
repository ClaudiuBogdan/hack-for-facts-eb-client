import { describe, expect, it, vi } from 'vitest'
import { fmt } from './analytics-format'

const { page } = vi.hoisted(() => ({ page: { locale: 'ro' } }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => page.locale }))
import { BAND_FIRST_YEAR, actsAfter, actsBefore, actsCount, bandWindow, fullestYear, incompleteYear, periodPresets, periodText, yearBars } from './analytics-years-band'

// the forms each language chooses from: the test's `plural` records them
const { forms } = vi.hoisted(() => ({ forms: [] as object[] }))
vi.mock('@lingui/core/macro', async (importOriginal) => {
  const macro = await importOriginal<typeof import('@lingui/core/macro')>()
  return {
    ...macro,
    plural: (value: number, options: Parameters<typeof macro.plural>[1]) => {
      forms.push(options)
      return macro.plural(value, options)
    },
  }
})

describe('the years band', () => {
  const served = [
    { year: 1950, acts: [3, 1] },
    { year: 2022, acts: [10, 5] },
    { year: 2024, acts: [20, 0] },
  ]

  it('draws a bar for every calendar year and counts the acts outside the window', () => {
    expect(yearBars(served, 2022, 2024)).toEqual([
      { year: 2022, acts: 15 },
      { year: 2023, acts: 0 },
      { year: 2024, acts: 20 },
    ])
    // the acts before the axis, and apart from them the acts of a stray year after it: never one count for both
    expect(actsBefore(served, 2022)).toBe(4)
    expect(actsBefore(served, 1950)).toBe(0)
    expect(actsAfter(served, 2024)).toBe(0)
    expect(actsAfter([...served, { year: 2999, acts: [2, 3] }], 2024)).toBe(5)
    expect(actsBefore([...served, { year: 2999, acts: [2, 3] }], 2022)).toBe(4)
  })

  it('finds the fullest year, the later of two equal ones, and none in an empty selection', () => {
    expect(fullestYear(yearBars(served, 2022, 2024))).toEqual({ year: 2024, acts: 20 })
    expect(fullestYear([{ year: 2020, acts: 5 }, { year: 2021, acts: 5 }])).toEqual({ year: 2021, acts: 5 })
    expect(fullestYear(yearBars([], 2022, 2024))).toBeNull()
  })
})

describe('actsCount', () => {
  it('writes the count as every other figure on the page, whatever the language picks', () => {
    // the forms are the source's (the catalogue gives each language its own); the number is the page's, by `fmt`
    for (const [locale, count] of [['en', '1,234'], ['ro', '1.234']] as const) {
      page.locale = locale
      forms.length = 0
      expect(fmt(1_234)).toBe(count)
      expect(actsCount(1_234)).toBe(`${count} de acte`)
      // every form carries the number as `fmt` writes it, never Lingui's own `#`
      for (const options of forms) {
        for (const form of Object.values(options).map(String)) {
          expect(form).not.toContain('#')
          expect(form.startsWith(count)).toBe(true)
        }
      }
      expect(forms).not.toHaveLength(0)
    }
  })

  it('counts acts as Romanian says them', () => {
    expect(actsCount(1)).toBe('1 act')
    expect(actsCount(2)).toBe('2 acte')
    expect(actsCount(19)).toBe('19 acte')
    expect(actsCount(20)).toBe('20 de acte')
    expect(actsCount(100)).toBe('100 de acte')
    // a number ending in 01–19 takes no „de"
    expect(actsCount(227_202)).toBe('227.202 acte')
  })
})

describe('incompleteYear', () => {
  it('is the year of the corpus the layer was computed on, until a corpus of the next year', () => {
    expect(incompleteYear(2026, '2026-11-21T17:19:17Z')).toBe(2026)
    // a corpus of the morning of 31 December misses the rest of that day
    expect(incompleteYear(2026, '2026-12-31T07:00:00Z')).toBe(2026)
    expect(incompleteYear(2026, '2027-01-02T09:00:00Z')).toBeNull()
    expect(incompleteYear(2027, '2027-01-12T09:00:00Z')).toBe(2027)
    // an act dated past the corpus does not make its year the incomplete one
    expect(incompleteYear(2031, '2026-11-21T17:19:17Z')).toBe(2026)
    expect(incompleteYear(null, '2026-11-21T17:19:17Z')).toBeNull()
  })
})

describe('bandWindow', () => {
  const from1926 = [
    { year: 1926, acts: [1] },
    { year: 2010, acts: [4] },
  ]
  const from2007 = [
    { year: 2007, acts: [2] },
    { year: 2024, acts: [3] },
  ]

  it('opens on 1990 when no period is chosen, though older acts are served', () => {
    expect(bandWindow({ served: from1926, period: null, every: false, lastYear: 2026 })).toEqual({ from: BAND_FIRST_YEAR, to: 2026 })
  })

  it('opens earlier on a period that starts earlier', () => {
    expect(bandWindow({ served: from1926, period: { from: 1950, to: 1960 }, every: false, lastYear: 2026 })).toEqual({ from: 1950, to: 2026 })
  })

  it('never opens before the selection\'s first act, nor after 1990', () => {
    expect(bandWindow({ served: from2007, period: { from: 1950, to: 1950 }, every: false, lastYear: 2026 })).toEqual({ from: 1990, to: 2026 })
  })

  it('opens on the first act served when the reader asks for every year', () => {
    expect(bandWindow({ served: from1926, period: null, every: true, lastYear: 2026 })).toEqual({ from: 1926, to: 2026 })
    expect(bandWindow({ served: from2007, period: null, every: true, lastYear: 2026 })).toEqual({ from: 1990, to: 2026 })
  })

  it('runs to the last year served when the layer\'s last year is not known or earlier', () => {
    expect(bandWindow({ served: from2007, period: null, every: false, lastYear: null })).toEqual({ from: 1990, to: 2024 })
    expect(bandWindow({ served: from2007, period: null, every: false, lastYear: 2020 })).toEqual({ from: 1990, to: 2024 })
  })

  it('still draws an axis for an empty selection', () => {
    expect(bandWindow({ served: [], period: null, every: false, lastYear: 2026 })).toEqual({ from: 1990, to: 2026 })
    expect(bandWindow({ served: [], period: { from: 1950, to: 1960 }, every: false, lastYear: 2026 })).toEqual({ from: 1950, to: 2026 })
    expect(bandWindow({ served: [], period: null, every: true, lastYear: null })).toEqual({ from: 1990, to: 1990 })
  })

  it('never stretches over a year outside the ones the API answers', () => {
    const stray = [...from2007, { year: 2999, acts: [1] }, { year: 1066, acts: [1] }]
    expect(bandWindow({ served: stray, period: null, every: true, lastYear: 2026 })).toEqual({ from: 1990, to: 2026 })
  })
})

describe('the period menu', () => {
  it('offers ready periods ending on the layer\'s last year', () => {
    expect(periodPresets(2026)).toEqual([
      { label: 'Toți anii', an: null },
      { label: 'Ultimii 5 ani', an: { from: 2022, to: 2026 } },
      { label: 'Ultimii 10 ani', an: { from: 2017, to: 2026 } },
      { label: 'Din 1990', an: { from: 1990, to: 2026 } },
    ])
  })

  it('says the period in its trigger', () => {
    expect(periodText(null)).toBe('toți anii')
    expect(periodText({ from: 2020, to: 2020 })).toBe('2020')
    expect(periodText({ from: 2015, to: 2024 })).toBe('2015–2024')
  })
})
