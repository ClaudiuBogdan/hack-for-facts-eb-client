import { describe, expect, it } from 'vitest'
import type { MayoraltyEdition } from './mayoralties'
import { countedOutside } from './mayoralty-ranking'
import { partideNotes } from './partide-notes'

function edition(places: readonly (readonly [string, string | null])[]): MayoraltyEdition {
  return {
    places: new Map(places.map(([county, key], i) => [String(i), {
      winner: key ? { key, label: key.toUpperCase(), families: [key] } : null,
      name: 'Loc', county, winnerIssues: [], annulled: false, rankingWithheld: false,
    }])),
    unmatched: new Set(), county: null,
  }
}

const note = (counted: number, published: number, missing: readonly string[]) =>
  partideNotes(undefined, undefined, { counted, published: [{ line: 'psd', value: published, suspect: false }], missing, locale: 'ro' }).alerts

describe('the 2024 published-vs-counted note', () => {
  // Three CJ mayors and two București sectors with a winner; one CJ place without one.
  const places = edition([['CJ', 'psd'], ['CJ', 'pnl'], ['CJ', 'psd'], ['CJ', null], ['B', 'psd'], ['B', 'usr']])

  it('counts only the places the published centralisation covers', () => {
    expect(countedOutside({ edition: places, counties: ['B'] })).toBe(3)
    expect(countedOutside({ edition: places, counties: [] })).toBe(5)
  })

  it('compares on the published scope, names the counties left out and says what each figure is', () => {
    const [alert] = note(countedOutside({ edition: places, counties: ['B'] }), 2, ['B'])
    expect(alert).toBe('În 2024, fără București, clasamentul numără 3 primării după scrutinul decisiv, cu tot cu alegerile repetate. Centralizarea scrutinului din 9 iunie, la Mandate, dă 2. Între ele este o diferență de 1.')
  })

  it('says the same without a county left out', () => {
    const [alert] = note(countedOutside({ edition: places, counties: [] }), 4, [])
    expect(alert).toBe('În 2024, clasamentul numără 5 primării după scrutinul decisiv, cu tot cu alegerile repetate. Centralizarea scrutinului din 9 iunie, la Mandate, dă 4. Între ele este o diferență de 1.')
  })

  it('says nothing when the two agree on the same scope', () => {
    expect(note(countedOutside({ edition: places, counties: ['B'] }), 3, ['B'])).toEqual([])
    expect(note(countedOutside({ edition: places, counties: [] }), 5, [])).toEqual([])
  })
})

it('says behind the marker what „—" means in the Clasament', () => {
  const { facts } = partideNotes(undefined, undefined, { note: 'Clasament.', locale: 'ro' })
  expect(facts).toContain('„—” înseamnă că linia nu a câștigat nicio primărie în acel an. Tabelele nu spun dacă a candidat.')
  expect(partideNotes(undefined, undefined).facts.some(fact => fact.startsWith('„—”'))).toBe(false)
})
