import { describe, expect, it } from 'vitest'
import { curseNotes, unrankedText } from './curse-notes'

describe('curseNotes, by year', () => {
  it('names the other ballot days only for 2024, and the runoffs only for 2004’s second round', () => {
    expect(curseNotes(2024).facts.join(' ')).toMatch(/23 iunie/u)
    expect(curseNotes(2012).facts.join(' ')).not.toMatch(/23 iunie/u)
    expect(curseNotes('2004b').facts.join(' ')).toMatch(/doar localitățile cu tur al doilea/u)
  })

  it('says a year without a ranking is missing, never a race decided', () => {
    expect(curseNotes(2020).alerts.join(' ')).toMatch(/Sursa nu clasifică încă toate cursele din 2020/u)
    expect(curseNotes(2020).alerts.join(' ')).toMatch(/nu arătăm/u)
  })

  it('says why in plain words, with no internal ticket', () => {
    expect(unrankedText(2016)).toBe('Sursa nu clasifică încă toate cursele din 2016, așa că nu arătăm primul, diferența și numărul de candidați din niciuna.')
  })
})
