import { beforeAll, describe, expect, it } from 'vitest'
import { dynamicActivate } from '@/lib/i18n'
import { insSetCardOf, insSetRead, type InsSetRead, type InsSetReadId } from '../templates/ins-set-reads.fixture'
import type { InsShareView } from '@/features/statistics/lib/ins-share-view'
import type { InsObservation } from '@/schemas/ins'
import { insSetCard } from './ins-set-card'
import { comparableFrom } from './ins-set-changes'
import { titleOf } from '../templates/ins-dataset'
import { measure, MEASURE } from '../templates/kit/kit'
import { INS_SET_TITLES, insSetTitle } from './ins-set-titles'

const card = (id: InsSetReadId, changes: (read: InsSetRead) => Partial<InsSetRead> = () => ({}), locale: 'ro' | 'en' = 'ro') => {
  const read = insSetRead(id)
  // Without the space that keeps „21,8 mil." on one line.
  return JSON.parse(JSON.stringify(insSetCardOf({ ...read, ...changes(read) }, locale)).replace(/\u00a0/gu, ' ')) as ReturnType<typeof insSetCardOf>
}
/** An invented set, by its texts and its figures alone. */
const withDataset = (changes: Record<string, unknown>) => (read: InsSetRead) => ({ dataset: { ...read.dataset, ...changes } as InsSetRead['dataset'] })
const withUnit = (name_ro: string) => (read: InsSetRead) => ({ row: { ...read.row, unit: { ...read.row.unit!, name_ro } } })
const withPoints = (...points: InsSetRead['points']) => () => ({ points })
/** The card of a set by its own rules alone, whatever its cadence: the page's view with these points, the newest first. */
const cardOf = (id: InsSetReadId, points: readonly (readonly [period: string, value: number])[], changes: Record<string, unknown> = {}, search = {}, locale: 'ro' | 'en' = 'ro') => {
  const { dataset, row } = insSetRead(id)
  const [[period, value]] = points as [readonly [string, number]]
  const view = { code: dataset.code, place: 'România', state: { kind: 'series', latest: { period, value, status: null }, points: [...points].reverse().map(([at, amount]) => ({ period: at, value: amount })) } } as unknown as InsShareView
  return insSetCard({ view, dataset: { ...dataset, ...changes } as InsSetRead['dataset'], sample: row as unknown as InsObservation, search, locale })
}

beforeAll(async () => dynamicActivate('ro'))

describe('insSetCard: one figure that needs no explanation', () => {
  it('says the place, the set\'s name, the newest figure and what it was a year before', () => {
    expect(card('births')).toMatchObject({ source: 'INS, POP201E', who: 'România', title: 'Născuți vii', figure: '145.725', unit: '', when: 'în 2025', against: 'față de 157.270 în 2024', notes: ['mame cu domiciliul sau reședința în România'], first: '201.104' })
    expect(card('births', undefined, 'en')).toMatchObject({ who: 'Romania', title: 'Live births', figure: '145,725', when: 'in 2025', against: 'compared with 157,270 in 2024' })
    expect(card('county')).toMatchObject({ who: 'Județul Cluj', title: 'Căsătorii', figure: '3.582' })
  })

  it('counts in millions and billions above ten million, and with a fourth digit where three hide the change', () => {
    expect(card('domicile')).toMatchObject({ figure: '21,7', unit: 'milioane de persoane', against: 'față de 21,8 mil. în 2024' })
    expect(card('trade')).toMatchObject({ figure: '−18,4', unit: 'miliarde de euro' })
    const people = (now: string, before: string) => card('domicile', withPoints(['2025', now], ['2024', before]))
    expect(people('9999999', '9999998')).toMatchObject({ figure: '9.999.999', unit: 'de persoane' })
    expect(people('21710000', '21730000')).toMatchObject({ figure: '21,71', against: 'față de 21,73 mil. în 2024' })
    expect(people('21710000', '21711000')?.against).toBe('aproape cât în 2024')
    expect(people('21710000', '21710000')?.against).toBe('la fel ca în 2024')
  })

  it('writes „de" after the numbers that take it', () => {
    const people = (now: string) => card('domicile', withPoints(['2025', now], ['2024', '1']))?.unit
    expect(['19', '20', '101', '119', '120', '5000'].map(people)).toEqual(['persoane', 'de persoane', 'persoane', 'persoane', 'de persoane', 'de persoane'])
    // Before millions, too.
    expect(['152000000', '15200000', '119000000', '20000000000'].map(people)).toEqual(['de milioane de persoane', 'milioane de persoane', 'milioane de persoane', 'de miliarde de persoane'])
    expect(card('births', withPoints(['2025', '152000000']))?.unit).toBe('de milioane')
  })

  it('compares a month with the same month, and a set that is not published every year with the time before', () => {
    expect(card('unemployed')).toMatchObject({ figure: '1,9%', unit: '', when: 'în iulie 2026', against: 'la fel ca în iulie 2025' })
    expect(card('births', withPoints(['2025', '10'], ['2023', '12']))?.against).toBe('față de 12 în 2023')
    expect(card('births', withPoints(['2025', '10']))).toMatchObject({ against: null, first: null, columns: [] })
  })

  it('says of an amount that it is in the prices of each year, and compares none in old lei', () => {
    expect(card('pay')).toMatchObject({ figure: '8.716', unit: 'lei', notes: ['în prețurile fiecărui an'] })
    // No „de" before lei after a plain number, on no card.
    expect(card('pay', withPoints(['2025', '4959'], ['2024', '4500']))).toMatchObject({ figure: '4.959', unit: 'lei' })
    expect(card('pay', withPoints(['2004', '8183317'], ['2003', '6637868']))).toBeNull()
    expect(card('pay', withPoints(['2005', '968'], ['2004', '8183317']))).toMatchObject({ against: null, first: null })
    expect(card('pay', withPoints(['2006', '1100'], ['2005', '968']))).toMatchObject({ first: '968', against: 'față de 968 în 2005' })
    // The new leu came in July 2005: of quarters and months the first year in one leu is 2006.
    expect(cardOf('pay', [['2006-Q3', 1200], ['2006-Q2', 1100], ['2006-Q1', 1000], ['2005-Q4', 9000000]])).toMatchObject({ first: '1.000' })
    expect(cardOf('pay', [['2006-02', 1100], ['2006-01', 1000], ['2005-12', 990]])).toMatchObject({ first: '1.000' })
  })

  it('says what the figure is where its name does not: an estimate, a last year long ago, who is counted', () => {
    expect(card('internet')).toMatchObject({ against: null, notes: ['estimare dintr-o anchetă statistică'] })
    expect(card('trade')?.notes).toEqual(['numai bunuri, fără servicii', 'cel mai nou an publicat în acest set'])
    // A quarter or a month is old by the page's own measure.
    const notes = (period: string, locale: 'ro' | 'en' = 'ro') => cardOf('county', [[period, 20397]], { last_sync_at: '2026-09-06' }, {}, locale)?.notes
    expect(notes('2010-Q4')).toEqual(['cel mai nou trimestru publicat în acest set'])
    expect(notes('2010-Q4', 'en')).toEqual(['the latest quarter published in this set'])
    expect(notes('2020-12')).toEqual(['cea mai nouă lună publicată în acest set'])
    expect(notes('2020-12', 'en')).toEqual(['the latest month published in this set'])
    for (const period of ['2026-Q1', '2026-07', '2025']) expect(notes(period), period).toEqual([])
    // Before 2012 INS counted the mothers with their domicile in Romania alone.
    const until = (pana: string, ...points: InsSetRead['points']) => card('births', () => ({ points, search: { pana } }))?.notes
    expect(until('2012', ['2012', '201104'], ['2011', '196242'])).toEqual(['mame cu domiciliul sau reședința în România'])
    expect(until('2011', ['2011', '196242'], ['2010', '212199'])).toEqual([])
    expect(card('domicile')?.notes).toEqual(['inclusiv cei plecați din țară'])
    expect(card('domicile', undefined, 'en')?.notes).toEqual(['including those who left the country'])
  })

  it('gives a figure that is zero in every year without columns', () => {
    expect(cardOf('births', [['2024', 0], ['2023', 0], ['2022', 0]])).toMatchObject({ figure: '0', columns: [], first: null })
    expect(cardOf('births', [['2024', 0], ['2023', 4], ['2022', 0]])?.columns).toHaveLength(3)
  })

  it('says all of it, where a set needs three notes', () => {
    const changes = { code: 'TIP0821', name_ro: 'Tinta 2 - Economic - PROCENTUL DIN PIB ALOCAT PENTRU INVESTITII IN IMM-URI', data_sources_ro: 'Ancheta structurala in intreprinderi', last_sync_at: '2026-09-06' }
    expect(cardOf('births', [['2023', 2.1], ['2022', 2]], changes)?.notes).toEqual(['fără agricultură și activități financiare', 'estimare dintr-o anchetă statistică', 'cel mai nou an publicat în acest set'])
  })

  it('names the part of the set the address names, and has none for a part the page had to choose', () => {
    expect(card('women')).toMatchObject({ who: 'România · Feminin', title: 'Numărul mediu al salariaților' })
    expect(card('women', undefined, 'en')?.who).toBe('Romania · Female')
    expect(card('women', () => ({ search: {} }))).toBeNull()
  })

  it('has none for a set nobody titled, a renamed one, a unit it does not know, or a figure INS marks', () => {
    expect(card('births', withDataset({ code: 'POP999Z' }))).toBeNull()
    expect(card('births', withDataset({ name_ro: 'Nascuti in alta parte' }))).toBeNull()
    expect(card('births', withUnit('Gigacalorii'))).toBeNull()
    // Of a set with several units the address must name one.
    const units = { dimensions: insSetRead('births').dataset.dimensions!.map((axis) => (axis.type === 'UNIT_OF_MEASURE' ? { ...axis, option_count: 2 } : axis)) }
    expect(units.dimensions.some(({ option_count }) => option_count === 2)).toBe(true)
    expect(cardOf('births', [['2025', 10]], units)).toBeNull()
    expect(cardOf('births', [['2025', 10]], units, { unitate: '1' })).not.toBeNull()
    expect(card('births', withPoints(['2025', '145725', 'p'], ['2024', '157270']))).toBeNull()
    expect(card('births', withPoints(['2025', null], ['2024', '157270']))).toBeNull()
  })
})

describe('comparableFrom: the first year of figures of one kind', () => {
  it('begins after the last change INS\'s notes tell of', () => {
    expect(card('births')?.columns[0]).toEqual({ label: '2012', value: 201104 })
    const from = (note: string) => comparableFrom([note], 2025)
    expect(from('Incepand cu anul 2012 se includ si nascutii din strainatate.')).toBe(2012)
    expect(from('Pana in anul 2011 s-au inclus numai cei cu domiciliul in tara.')).toBe(2012)
    expect(from('Pina in anul 1994 seriile de date se refera numai la bibliotecile proprietate publica.')).toBe(1995)
    expect(from('Incepand cu trimestrul II 2014 se aplica o noua definitie.')).toBe(2015)
    expect(from('Datele pentru perioada 2002-2011 sunt recalculate.')).toBe(2012)
    expect(from('Datele nu sunt comparabile cu cele din anii anteriori.')).toBeNull()
  })

  it('takes no year of a law, of a classification or of the first data for a change', () => {
    const from = (note: string | null) => comparableFrom([note], 2025)
    for (const note of ['Conform Legii nr. 76/2002 incepand cu data intrarii in vigoare.', 'Clasificarea CAEN Rev. 2 din 2008.', 'Datele sunt disponibile incepand cu anul 2005.', 'Datele pentru anul 2023 au fost revizuite.', null]) expect(from(note), String(note)).toBe(0)
  })
})

describe('the titles written by hand', () => {
  it('are INS\'s own names up to their breakdowns, with the letters INS leaves out', () => {
    expect(insSetTitle('POP201E', 'Nascuti vii dupa locul nasterii si asistenta acordata la nastere', 'ro')).toEqual({ title: 'Născuți vii', note: 'mame cu domiciliul sau reședința în România', since: 2012 })
    expect(insSetTitle('AMG110M', 'AMIGO - Populatia ocupata pe activitati ale economiei nationale', 'en')?.title).toBe('People in employment')
    expect(insSetTitle('toString', 'x', 'ro')).toBeNull()
  })

  it('have a note where a stranger would read more than INS counts', () => {
    const notes = Object.fromEntries(Object.entries(INS_SET_TITLES).flatMap(([code, [, , note]]) => (note ? [[code, note.ro]] : [])))
    expect(notes).toMatchObject({
      TGA0526: 'aflate în evidența asistenței sociale', TJW0922: 'cu morți sau răniți', EXP101J: 'numai bunuri, fără servicii', ZDJ1211: 'numai bunuri, fără servicii',
      POP112A: 'după domiciliu', ACC102A: 'cu cel puțin 3 zile de incapacitate, sau decedați',
      // The yearly survey asks units from five places on, the monthly one from ten.
      TUR104E: 'în unități cu cel puțin 5 locuri', TUR104H: 'în unități cu cel puțin 10 locuri',
    })
    // Since 2014/2015 INS counts of higher education only those with a diploma: no one sentence is true of all.
    expect(notes).not.toHaveProperty('SCL109D')
  })

  it('have a note that stands in one line of the card, inside the centre square', () => {
    for (const [code, [, , note]] of Object.entries(INS_SET_TITLES)) for (const words of note ? [note.ro, note.en] : []) expect(measure(words, 28, 600), `${code}: ${words}`).toBeLessThanOrEqual(MEASURE)
  })

  it('say from which year the note holds, where INS counted otherwise before', () => {
    const since = Object.fromEntries(Object.entries(INS_SET_TITLES).flatMap(([code, [, , note]]) => (note?.since ? [[code, note.since]] : [])))
    expect(since).toEqual({ GOS110C: 2000, GOS117A: 2000, POP201D: 2012, POP201E: 2012, POP202A: 1992, POP215A: 1992, POP310B: 2012, POP310E: 2012 })
  })

  it('leave out a word of INS\'s name that is untrue of the country, and still follow a change of that name', () => {
    const [name, renamed] = ['Produsul intern brut (PIB) regional pe locuitor - preturi curente', 'Produsul intern brut (PIB) pe locuitor - preturi curente']
    expect(insSetTitle('CON103H', name, 'ro')?.title).toBe('PIB pe locuitor')
    expect(insSetTitle('CON103H', name, 'en')?.title).toBe('GDP per person')
    expect(insSetTitle('CON103H', renamed, 'ro')).toBeNull()
    expect(insSetTitle('SCL112B', 'PC-uri/echipamente IT pe niveluri de educatie, judete si localitati', 'ro')?.title).toBe('PC-uri și echipamente IT')
  })

  it('stand by their codes, each whole on the card, without a short word alone on the last line or a number parted from its years', () => {
    const codes = Object.keys(INS_SET_TITLES)
    expect([...codes].sort()).toEqual(codes)
    for (const [code, [ro, en]] of Object.entries(INS_SET_TITLES)) {
      for (const title of [ro, en]) {
        const { lines } = titleOf(title)
        expect(lines.join(' '), code).toBe(title)
        if (lines.length > 1) expect(lines[lines.length - 1]!.length, `${code}: ${lines.join(' / ')}`).toBeGreaterThan(6)
        expect(lines.join(' / '), code).not.toMatch(/\d \/ ani\b/u)
      }
    }
  })
})
