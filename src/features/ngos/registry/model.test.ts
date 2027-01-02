import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@lingui/core'
import { NGO_REGISTRY_SUMMARY } from '@/features/ngos/hub/registry-summary'
import {
  changeOnto,
  countyOf,
  distinctRows,
  drilled,
  EMPTY_QUERY,
  filterOf,
  groupAxes,
  headline,
  notesOf,
  numberYear,
  queryOf,
  questions,
  searchOf,
  suggestionsOf,
  type RegistryQuery,
  registryNumberOf,
} from './model'
import { read, row, snapshot } from './test/fixtures'

vi.mock('@/features/statistics/lib/format', () => ({ activeNumberLocale: () => 'ro-RO' }))

i18n.load('ro', {})
i18n.activate('ro')

const counties = NGO_REGISTRY_SUMMARY.counties
const summary = NGO_REGISTRY_SUMMARY

describe('the address', () => {
  it("reads the route's own keys and writes them back", () => {
    const { query, unread } = queryOf(
      { status: 'Radiat', county: 'cluj', category: 'foundation', publicUtility: 'yes', q: ' kirali ', registryNumber: '1174 / b / 1997' },
      counties,
    )
    expect(unread).toEqual([])
    expect(query).toEqual<RegistryQuery>({
      status: 'deregistered',
      county: 'CLUJ',
      category: 'foundation',
      publicUtility: true,
      q: 'kirali',
      registryNumber: '1174/B/1997',
    })
    expect(searchOf(query)).toEqual({
      q: 'kirali',
      county: 'CLUJ',
      category: 'foundation',
      status: 'Radiat',
      registryNumber: '1174/B/1997',
      publicUtility: 'yes',
    })
    expect(queryOf(searchOf(query), counties).query).toEqual(query)
  })

  it('says what it could not use and answers without it', () => {
    const { query, unread } = queryOf({ status: 'activ', category: 'ong', publicUtility: 'maybe', registryNumber: 'abc' }, counties)
    expect(unread.map((item) => item.param)).toEqual(['status', 'category', 'publicUtility', 'registryNumber'])
    expect(query).toEqual(EMPTY_QUERY)
  })

  it('writes nothing for the empty query', () => {
    expect(searchOf(EMPTY_QUERY)).toEqual({})
    expect(filterOf(EMPTY_QUERY)).toEqual({})
  })

  it("compiles to the API's filter with the registry's own values", () => {
    expect(filterOf({ ...EMPTY_QUERY, status: 'inLiquidation', county: 'DÂMBOVITA', publicUtility: false })).toEqual({
      county: { eq: 'DÂMBOVITA' },
      status: { eq: 'In Lichidare' },
      publicUtility: { eq: false },
    })
  })
})

describe('two changes from one screen', () => {
  const shown = { ...EMPTY_QUERY, county: 'CLUJ' }

  it('keeps the tap when the words typed before it are applied after it', () => {
    const tapped = changeOnto(shown, shown, { ...shown, category: 'foundation' })
    expect(changeOnto(tapped, shown, { ...shown, q: 'sport' })).toEqual({ ...shown, category: 'foundation', q: 'sport' })
  })

  it('takes out what the change took out, and compares lists by what is in them', () => {
    expect(changeOnto(shown, shown, EMPTY_QUERY)).toEqual(EMPTY_QUERY)
    const levels = { activity: ['active'], county: 'CLUJ' as string | null }
    expect(changeOnto({ activity: [], county: 'IASI' }, levels, { activity: ['active'], county: null })).toEqual({ activity: [], county: null })
  })
})

describe('a county as typed', () => {
  it("finds the registry's spelling from a code, a name or the spelling itself", () => {
    expect(countyOf('CJ', counties)).toBe('CLUJ')
    expect(countyOf('Dâmbovița', counties)).toBe('DÂMBOVITA')
    expect(countyOf('dambovita', counties)).toBe('DÂMBOVITA')
    expect(countyOf('bucuresti', counties)).toBe('BUCURESTI')
    expect(countyOf('B', counties)).toBe('BUCURESTI')
  })
  it('reads a hyphen as a space, and knows no county the registry does not spell', () => {
    expect(countyOf('Satu-Mare', counties)).toBe('SATU MARE')
    expect(countyOf('Bistrita Nasaud', counties)).toBe('BISTRITA NASAUD')
    expect(countyOf('nedeterminat', counties)).toBeNull()
    expect(countyOf('  ', counties)).toBeNull()
  })
  it('reports a county it cannot read as unread, and filters on none', () => {
    const { query, unread } = queryOf({ county: 'Atlantida' }, counties)
    expect(query.county).toBeNull()
    expect(unread).toEqual([{ param: 'county', value: 'Atlantida' }])
  })
})

describe('the headline', () => {
  it('names the whole registry with nothing set', () => {
    expect(headline(EMPTY_QUERY, counties)).toBe('Toate ONG-urile din registru')
    expect(headline({ ...EMPTY_QUERY, category: 'foundation' }, counties)).toBe('Toate fundațiile din registru')
  })
  it('agrees the status with the subject and orders the phrases', () => {
    expect(headline({ ...EMPTY_QUERY, status: 'deregistered', category: 'foundation', county: 'CLUJ', q: 'kirali' }, counties)).toBe(
      'Fundațiile radiate din județul Cluj cu „kirali” în nume',
    )
    expect(headline({ ...EMPTY_QUERY, status: 'registered', publicUtility: true, county: 'BUCURESTI' }, counties)).toBe(
      'ONG-urile înregistrate de utilitate publică din București',
    )
    expect(headline({ ...EMPTY_QUERY, registryNumber: '1471/A/2012' }, counties)).toBe('ONG-urile cu numărul 1471/A/2012')
  })
})

describe('the axes', () => {
  it('offers the axes the filters leave open', () => {
    expect(groupAxes(EMPTY_QUERY)).toEqual(['judet', 'forma', 'stare', 'an'])
    expect(groupAxes({ ...EMPTY_QUERY, status: 'registered', county: 'CLUJ', category: 'foundation' })).toEqual(['localitate', 'an'])
  })
  it('narrows where the address can say it', () => {
    expect(drilled(EMPTY_QUERY, 'judet', 'CLUJ')).toEqual({ ...EMPTY_QUERY, county: 'CLUJ' })
    expect(drilled(EMPTY_QUERY, 'stare', 'Radiat')).toEqual({ ...EMPTY_QUERY, status: 'deregistered' })
    expect(drilled(EMPTY_QUERY, 'forma', 'foundation')).toEqual({ ...EMPTY_QUERY, category: 'foundation' })
    expect(drilled(EMPTY_QUERY, 'an', '2020')).toBeNull()
    expect(drilled(EMPTY_QUERY, 'localitate', 'DEJ')).toBeNull()
  })
})

describe('rows and numbers', () => {
  it('drops a row repeated in every key field, keeps a row that differs', () => {
    const { rows, repeated } = distinctRows([
      row({ id: 'a', sourceRowNumber: 1 }),
      row({ id: 'b', sourceRowNumber: 2 }),
      row({ id: 'c', sourceRowNumber: 3, locality: 'CLUJ-NAPOCA' }),
    ])
    expect(rows.map((item) => item.id)).toEqual(['a', 'c'])
    expect(repeated).toBe(1)
  })
  it('reads the year from a registry number', () => {
    expect(numberYear('3446/A/2026', 2026)).toBe(2026)
    expect(numberYear('12/B/2006 ', 2026)).toBe(2006)
    expect(numberYear('fara numar', 2026)).toBeNull()
  })
  it('takes a year before 1990 or after the export for no year, its meaning unknown', () => {
    expect(numberYear('88/A/1990', 2026)).toBe(1990)
    expect(numberYear('5/A/1005', 2026)).toBeNull()
    expect(numberYear('5/A/2034', 2026)).toBeNull()
  })
})

describe('the notes', () => {
  it('alerts on an unread address, a late export and a capped count; states the facts', () => {
    const notes = notesOf({
      query: EMPTY_QUERY,
      unread: [{ param: 'status', value: 'activ' }],
      snapshot,
      summary,
      summaryMatches: true,
      read: read([row()], { complete: false, capped: true }),
      countsGap: null,
      trap: null,
    })
    expect(notes.alerts).toHaveLength(3)
    expect(notes.alerts[0]).toContain('status=activ')
    expect(notes.facts[0]).toContain('nu că mai funcționează')
  })
  it('is an „i" when nothing is off', () => {
    const notes = notesOf({
      query: { ...EMPTY_QUERY, county: 'CLUJ' },
      unread: [],
      snapshot: { ...snapshot, refreshOverdue: false },
      summary,
      summaryMatches: true,
      read: read([row()]),
      countsGap: null,
      trap: null,
    })
    expect(notes.alerts).toEqual([])
    expect(notes.facts.some((fact) => fact.includes('fără județ'))).toBe(false)
  })
  it('names the fields a repeat is judged by, and the ones it is not', () => {
    const notes = notesOf({
      query: EMPTY_QUERY,
      unread: [],
      snapshot: { ...snapshot, refreshOverdue: false },
      summary,
      summaryMatches: true,
      read: read([row()]),
      countsGap: null,
      trap: null,
    })
    const repeat = notes.facts.find((fact) => fact.includes('rânduri repetă'))
    expect(repeat).toContain('în toate cele 14 câmpuri comparate: număr, nume, nume ascuns, formă, formă juridică, instanță, stare, dată, județ, localitate, CIF declarat, CIF legat, filială și utilitate publică')
    expect(repeat).toContain('Scopul și numărul din registrul special nu sunt comparate.')
    expect(notes.facts.join(' ')).not.toContain('câmp cu câmp')
  })
})

describe('the notes when the counts or the summary are of another export', () => {
  it('say the counts did not answer, and state no figure of the other export', () => {
    const notes = notesOf({
      query: EMPTY_QUERY,
      unread: [],
      snapshot: { ...snapshot, refreshOverdue: false },
      summary,
      summaryMatches: false,
      read: read([row()]),
      countsGap: 'otherExport',
      trap: null,
    })
    expect(notes.alerts.some((alert) => alert.includes('altui export'))).toBe(true)
    expect(notes.facts.some((fact) => fact.includes('104'))).toBe(false)
    expect(notes.facts).toContain(
      'Rândurile care repetă un alt rând în toate cele 14 câmpuri comparate: număr, nume, nume ascuns, formă, formă juridică, instanță, stare, dată, județ, localitate, CIF declarat, CIF legat, filială și utilitate publică sunt numărate o dată. Scopul și numărul din registrul special nu sunt comparate.',
    )
  })
  it('bound a read past the cap by its distinct rows', () => {
    const notes = notesOf({
      query: { ...EMPTY_QUERY, q: 'club' },
      unread: [],
      snapshot: { ...snapshot, refreshOverdue: false },
      summary,
      summaryMatches: true,
      read: read([row()], { complete: false, capped: true }),
      countsGap: null,
      trap: null,
    })
    expect(notes.alerts).toEqual(['Selecția are cel puțin 1 de înregistrări: cifrele ei nu se calculează. Restrânge-o pentru un răspuns exact.'])
  })
})

describe('the questions and the omnibox', () => {
  it('every ready question round-trips through the address', () => {
    for (const question of questions()) expect(queryOf(searchOf(question.query), counties).query).toEqual(question.query)
  })
  it('suggests a county, a form, a status, public utility, a name and a number', () => {
    expect(suggestionsOf('cl', EMPTY_QUERY, counties).map((item) => item.group)).toEqual(['county', 'county'])
    expect(suggestionsOf('fund', EMPTY_QUERY, counties).map((item) => item.group)).toEqual(['form', 'name'])
    expect(suggestionsOf('radiate', EMPTY_QUERY, counties).map((item) => item.group)).toEqual(['status', 'name'])
    expect(suggestionsOf('utilitate', EMPTY_QUERY, counties).map((item) => item.group)).toEqual(['utility', 'name'])
    expect(suggestionsOf('1471/A/2012', EMPTY_QUERY, counties).map((item) => item.group)).toEqual(['number'])
    const named = suggestionsOf('banca pentru alimente', EMPTY_QUERY, counties)
    expect(named[named.length - 1]?.query.q).toBe('banca pentru alimente')
  })
})

describe('a registry number for the filter', () => {
  it('normalises the usual form and keeps an irregular literal the registry holds, rejecting what is no number', () => {
    expect(registryNumberOf(' 3446 / a / 2026 ')).toBe('3446/A/2026')
    expect(registryNumberOf('1/A/122')).toBe('1/A/122')
    expect(registryNumberOf('12 / b / 7')).toBe('12/B/7')
    expect(registryNumberOf('salvati copiii')).toBeNull()
    // Not three parts: no number the registry writes.
    for (const text of ['12/2020', '1/A', '3446/A', '1//2', '1/A/2/3']) expect(registryNumberOf(text)).toBeNull()
    expect(registryNumberOf('A/1/2020')).toBeNull()
    expect(registryNumberOf(`1/${'A'.repeat(60)}`)).toBeNull()
  })
})

describe('the page’s search box', () => {
  it('offers an irregular registry number as a number, not as words in a name (QA NG-001)', () => {
    const found = suggestionsOf('1/A/122', EMPTY_QUERY, NGO_REGISTRY_SUMMARY.counties)
    expect(found.find((item) => item.group === 'number')?.query.registryNumber).toBe('1/A/122')
    expect(found.some((item) => item.group === 'name')).toBe(false)
    expect(suggestionsOf('12/2020', EMPTY_QUERY, NGO_REGISTRY_SUMMARY.counties).some((item) => item.group === 'number')).toBe(false)
  })
})
