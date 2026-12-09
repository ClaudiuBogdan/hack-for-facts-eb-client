import { describe, expect, it } from 'vitest'
import { BAND_FIRST_YEAR, actsCount, actsOutside, bandWindow, fullestYear, periodPresets, periodText, yearBars } from './analytics-years-band'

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
    expect(actsOutside(served, 2022, 2024)).toBe(4)
    expect(actsOutside(served, 1950, 2024)).toBe(0)
  })

  it('finds the fullest year, the later of two equal ones, and none in an empty selection', () => {
    expect(fullestYear(yearBars(served, 2022, 2024))).toEqual({ year: 2024, acts: 20 })
    expect(fullestYear([{ year: 2020, acts: 5 }, { year: 2021, acts: 5 }])).toEqual({ year: 2021, acts: 5 })
    expect(fullestYear(yearBars([], 2022, 2024))).toBeNull()
  })
})

describe('actsCount', () => {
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
