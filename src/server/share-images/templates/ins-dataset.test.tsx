import { beforeAll, describe, expect, it } from 'vitest'
import { dynamicActivate } from '@/lib/i18n'
import { drawCard } from '../render'
import { holdsWhole, renderInsDatasetShare, type InsSetCard } from './ins-dataset'
import { insSetCardOf, insSetRead, type InsSetReadId } from './ins-set-reads.fixture'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, FOOT, MEASURE } from './kit/kit'

const element = (card: InsSetCard, locale: 'ro' | 'en' = 'ro') => renderInsDatasetShare({ data: { card, current: true }, locale, assets: ASSETS })
const cardOf = (id: InsSetReadId, locale: 'ro' | 'en' = 'ro') => insSetCardOf(insSetRead(id), locale)!
const plain = (words: readonly string[]) => words.map((word) => word.replace(/\u00a0/gu, ' '))
/** An invented set with invented figures. */
const EXAMPLE: InsSetCard = { source: 'INS, EXEMPLU', who: 'Exemplu', title: 'Exemple', figure: '1', unit: 'de exemple', when: 'în 2025', against: null, notes: [], columns: [], first: null }
const years = (...values: readonly (number | null)[]) => values.map((value, index) => ({ label: String(2026 - values.length + index), value }))

beforeAll(async () => dynamicActivate('ro'))

describe('renderInsDatasetShare', () => {
  const IDS = ['births', 'domicile', 'internet', 'trade', 'pay', 'unemployed', 'women', 'county'] as const
  it.each(IDS.flatMap((id) => [[id, 'ro'], [id, 'en']] as const))('%j, %j: its words are whole, inside the card and off one another; under 120 kB', async (id, locale) => {
    await dynamicActivate(locale)
    const card = element(cardOf(id, locale), locale)
    const boxes = await wordBoxes(card)
    expectClean(boxes, id)
    expectReadable(boxes, id)
    expect((await drawCard(card)).png.length).toBeLessThan(120_000)
    await dynamicActivate('ro')
  })

  it('says one figure in full: whose, what, how much, when, and against what', async () => {
    expect(plain(await wordsOf(element(cardOf('births'))))).toEqual(['România', 'Născuți vii', '145.725', 'în 2025, față de 157.270 în 2024', 'mame cu domiciliul sau reședința în România', '2012', '201.104', '2025', 'Transparenta.eu', 'Sursa: INS, POP201E'])
    expect(plain(await wordsOf(element(cardOf('internet'))))).toEqual(['România', 'Persoane de 16-74 ani,', 'care au accesat', 'vreodată Internetul', '13,5', 'milioane', 'în 2025', 'estimare dintr-o anchetă statistică', 'Transparenta.eu', 'Sursa: INS, TIC108E'])
  })

  it('writes three notes, one under the other', async () => {
    const notes = ['o notă despre exemple', 'încă o notă despre ele', 'cea de a treia notă']
    for (const card of [{ ...EXAMPLE, notes }, { ...EXAMPLE, notes, title: 'Exemplele din toate exemplele țării', against: 'față de 2 în 2024', columns: years(3, 2, 1), first: '3' }]) {
      const boxes = await wordBoxes(element(card))
      expectClean(boxes, card.title)
      expect(boxes.filter(({ textContent }) => notes.includes(textContent!)).map(({ textContent }) => textContent)).toEqual(notes)
    }
  })

  it('writes the figure larger and in the middle where there is nothing to draw', async () => {
    const size = async (card: InsSetCard) => (await wordBoxes(element(card))).find(({ textContent }) => textContent === '1')!
    const [alone, drawn] = [await size(EXAMPLE), await size({ ...EXAMPLE, columns: years(3, 2, 1), first: '3' })]
    expect(alone.height).toBeGreaterThan(drawn.height * 1.4)
    expect(alone.top + alone.height / 2).toBeGreaterThan(200)
  })

  it('draws columns from zero under the words, below it where a value is negative, and none where a period is missing', async () => {
    for (const columns of [years(5, 4, 3, 2, 1), years(-1, -2, -3, 2, 1), years(null, 1, null, 4, 9), years(...Array.from({ length: 36 }, (_, index) => 36 - index))]) {
      const boxes = await wordBoxes(element({ ...EXAMPLE, columns, first: '5' }))
      expectClean(boxes, JSON.stringify(columns.map(({ value }) => value)))
      expect(Math.max(...boxes.filter(({ textContent }) => !/Transparenta|Sursa/u.test(textContent ?? '')).map(({ top, height }) => top + height))).toBeLessThanOrEqual(FOOT)
    }
  })

  it('never cuts a name: a set or a part of it that takes more has the section\'s card', () => {
    expect(holdsWhole(EXAMPLE)).toBe(true)
    expect(holdsWhole({ ...EXAMPLE, title: 'Exemplele foarte lungi '.repeat(12).trim() })).toBe(false)
    expect(holdsWhole({ ...EXAMPLE, who: `România · ${'Partea exemplului '.repeat(6).trim()}` })).toBe(false)
  })

  it('keeps every word of the card in a square crop, but those at its sides and its foot', async () => {
    const boxes = await wordBoxes(element({ ...EXAMPLE, title: 'Exemplele din toate exemplele țării', figure: '10,44', unit: 'milioane de metri cubi pe zi', against: 'față de 10,42 mil. în 2024', columns: years(1, 2, 3), first: '1', notes: ['o notă despre exemple'] }))
    for (const { textContent, left, width } of boxes) {
      if (/^20\d\d$|^1$|Sursa/u.test(textContent ?? '')) continue
      expect(left, textContent ?? '').toBeGreaterThanOrEqual(AXIS - 24)
      expect(left + width, textContent ?? '').toBeLessThanOrEqual(AXIS + MEASURE + 4)
    }
  })
})
