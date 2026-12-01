import { describe, expect, it } from 'vitest'
import { day, event } from '@/features/elections/test/catalog-fixtures'
import { analyticsSearch, dayName, electionsHrefOf, latestDays } from './front-door'

describe('latestDays', () => {
  const runoff = event({ eventKey: 'ro:presidential:2025', family: 'presidential', year: 2025, occurrences: [day('2025-05-04'), day('2025-05-18')] })
  const locals = event({ eventKey: 'ro:local:2025:2025-12-07', family: 'local', year: 2025, occurrences: [day('2025-12-07')] })
  const referendum = event({ eventKey: 'ro:referendum:2026:2026-06-14', family: 'referendum', year: 2026, occurrences: [day('2026-06-14')] })
  const european = event({ eventKey: 'ro:european:2024', family: 'european', year: 2024, occurrences: [day('2024-06-09')] })

  it('takes each election’s last day, newest first, naming the president’s round by its number', () => {
    const rows = latestDays([european, runoff, locals, referendum], 3)
    expect(rows.map((row) => [row.event.eventKey, row.occurrence.ballotDate, row.round])).toEqual([
      ['ro:referendum:2026:2026-06-14', '2026-06-14', null],
      ['ro:local:2025:2025-12-07', '2025-12-07', null],
      ['ro:presidential:2025', '2025-05-18', 2],
    ])
    expect(dayName('presidential', 2025, 2)).toBe('Prezidențiale 2025, turul 2')
    expect(dayName('local', 2025, null)).toBe('Locale 2025')
  })

  it('leaves out an election with no day', () => {
    expect(latestDays([event({ occurrences: [] })], 4)).toEqual([])
  })
})

describe('analyticsSearch', () => {
  it('writes every key the analytics page reads, keeping only the reader’s language', () => {
    expect(analyticsSearch('prezenta', 'judete')({ lang: 'en', pagina: 2 })).toEqual({ lang: 'en', tip: 'prezenta', dupa: 'judete', judet: undefined, alegere: undefined, partid: undefined, candidat: undefined, referendum: undefined, an: undefined })
    expect(analyticsSearch()({})).toEqual({ tip: undefined, dupa: undefined, judet: undefined, alegere: undefined, partid: undefined, candidat: undefined, referendum: undefined })
  })
})

describe('electionsHrefOf', () => {
  const hit = (countyName: string | null, href = '', isUat = true) => ({ isUat, countyName, href, isExternal: false })

  it('opens a place’s own page through its city hall’s CUI', () => {
    expect(electionsHrefOf(hit('Cluj', '/entities/4305857'))).toBe('/alegeri/loc?cui=4305857')
  })

  it('without a readable CUI, opens the place’s county on Hartă, whatever the index’s spelling of the county', () => {
    expect(electionsHrefOf(hit('Cluj'))).toBe('/alegeri/analize?tip=harta&judet=CJ')
    expect(electionsHrefOf(hit('JUDETUL BISTRITA-NASAUD'))).toBe('/alegeri/analize?tip=harta&judet=BN')
    expect(electionsHrefOf(hit('Municipiul București', 'https://elsewhere.example/1'))).toBe('/alegeri/analize?tip=harta&judet=B')
  })

  it('opens a place whose county is left out or unreadable on the country’s Hartă, never a profile', () => {
    expect(electionsHrefOf(hit(null))).toBe('/alegeri/analize?tip=harta')
    expect(electionsHrefOf(hit('Necunoscut'))).toBe('/alegeri/analize?tip=harta')
    expect(electionsHrefOf(hit('Cluj', '/entities/4305857', false))).toBeNull()
  })
})
