import { describe, expect, it } from 'vitest'
import { curseNotes, unrankedText } from './curse-notes'

describe('curseNotes, by year', () => {
  it('keeps the June 2024 caveat specific to that year', () => {
    expect(curseNotes(2024).facts.join(' ')).toMatch(/23 iunie/u)
    expect(curseNotes(2012).facts.join(' ')).not.toMatch(/23 iunie/u)
    expect(curseNotes('2004b').facts.join(' ')).toMatch(/doar localitățile cu tur al doilea/u)
  })

  it('says a year without a ranking is missing, never a race decided', () => {
    expect(curseNotes(2016).alerts.join(' ')).toMatch(/Sursa nu clasifică încă toate cursele din 2016/u)
    expect(curseNotes(2016).alerts.join(' ')).toMatch(/nu arătăm/u)
  })

  it('says why in plain words, with no internal ticket', () => {
    expect(unrankedText(2016)).toBe('Sursa nu clasifică încă toate cursele din 2016, așa că nu arătăm primul, diferența și numărul de candidați din niciuna.')
  })
})

it.each([
  ['2004a', /13 iunie 2004.*2 scrutine/u],
  ['2004b', /La 27 iunie 2004, turul al doilea a avut loc în alte 4 localități/u],
  [2012, /24 iunie 2012.*5.*Mireșu Mare/u],
  [2020, /27 septembrie 2020/u],
] as const)('states the dates covered in %s', (year, expected) => {
  expect(curseNotes(year).facts.join(' ')).toMatch(expected)
})

it('excludes the four later 2020 mayor races by date', () => {
  expect(curseNotes(2020).facts.join(' ')).toMatch(/27 septembrie 2020.*3.*11 octombrie 2020.*24 ianuarie 2021/u)
})
