import { describe, expect, it } from 'vitest'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import type { ReportedMonth } from '@/lib/api/entities-redesign'
import { entityShareModel, parseEntityShareFilterContext } from '../adapters/entity'
import { drawCard } from '../render'
import type { ShareImageLocale } from '../types'
import { renderEntityShare, type EntityShareModel } from './entity'
import READS from './entity-reads.fixture.json'
import { ASSETS, expectClean, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, CARD_WIDTH, FOOT, MEASURE } from './kit/kit'
import type { Part } from './kit/share-bar'

/**
 * The card on real institutions, read once from dev on 24 December 2026 (`entity-reads.fixture.json`): a county capital, communes, a
 * sector, the capital, a county council, a ministry, a hospital, a school, a fund with a name the source cut, a village sports club,
 * and institutions with two years, with none since 2024 and with none at all.
 */
type ReadId = keyof typeof READS
const IDS = Object.keys(READS) as ReadId[]
function modelOf(id: ReadId, locale: ShareImageLocale = 'ro'): EntityShareModel {
  const { query, entity, chapters, months } = READS[id]
  return entityShareModel({
    entity: entity as unknown as EntityShareSnapshotData, chapters, locale, months: months as readonly ReportedMonth[],
    context: parseEntityShareFilterContext(new URLSearchParams(query)), now: new Date('2026-12-24T08:00:00Z'),
  })!
}
const card = (data: EntityShareModel, locale: ShareImageLocale = 'ro') => renderEntityShare({ data, locale, assets: ASSETS })

const PLAIN: EntityShareModel = { complete: true, source: 'Ministerul Finanțelor', who: 'Exemplu, județul Exemplu', name: 'Instituția Exemplu', figure: '1', unit: 'milion de lei', line: 'cheltuiți în 2025', bar: null, columns: [] }
const TOWN: EntityShareModel = { ...PLAIN, who: 'Primăria comunei · județul Exemplu', name: 'Exemplu', place: { level: 'locality', code: '104270' } }

describe('the card of a real institution', () => {
  it.each(IDS.flatMap((id) => (['ro', 'en'] as const).map((locale) => ({ id, locale }))))('$id, $locale: its words are whole, inside the card and off one another; under 120 kB', async ({ id, locale }) => {
    const model = modelOf(id, locale)
    const element = card(model, locale)
    const boxes = await wordBoxes(element)
    expectClean(boxes, id)
    const drawn = boxes.map((box) => box.textContent).join(' ')
    for (const word of [...model.name.split(' '), ...(boxes.some((box) => box.textContent === model.line) ? model.line : (model.shortLine ?? model.line)).split(' '), model.figure ?? '', 'Transparenta.eu']) expect(drawn).toContain(word)
    // What identifies the page stands on the axis, inside the centre square some apps crop to.
    for (const box of boxes.filter(({ top, textContent }) => top < 380 && (model.name.includes(textContent!) || textContent === model.figure || textContent === model.unit))) {
      expect(box.left, box.textContent).toBeGreaterThanOrEqual(AXIS - 8)
      expect(box.left + box.width, box.textContent).toBeLessThanOrEqual(AXIS + MEASURE + 3)
    }
    expect((await drawCard(element)).png.byteLength).toBeLessThan(120_000)
  })

  it('a county capital: whose money, how much, when, what on, by whom', async () => {
    expect(await wordsOf(card(modelOf('cluj-2026')))).toEqual(['Primăria municipiului', 'Cluj-Napoca', '2,29', 'miliarde de lei', 'cheltuiți în ianuarie–noiembrie 2026', '28%', '19%', 'transport', 'educație', '53%', 'restul', 'Transparenta.eu', 'Sursa: Ministerul Finanțelor'])
    expect(await wordsOf(card(modelOf('cluj-2026', 'en'), 'en'))).toEqual(['City hall', 'Cluj-Napoca', '2.29', 'billion RON', 'spent in January–November 2026', '28%', '19%', 'transport', 'education', '53%', 'the rest', 'Transparenta.eu', 'Source: Ministry of Finance'])
  })

  it('a hospital: where it is, and its years as columns, the currency said once', async () => {
    expect((await wordsOf(card(modelOf('spital-cluj-2026')))).slice(0, -2)).toEqual([
      'Cluj-Napoca', 'Spitalul Clinic Judetean', 'de Urgenta Cluj', '832', 'de milioane de lei', 'cheltuiți în ianuarie–noiembrie 2026',
      '2022', '2023', '2024', '2025', 'ian.–nov. 2026', '570 mil. lei', '634 mil.', '781 mil.', '916 mil.', '832 mil.',
    ])
  })

  it('a kindergarten that closed: its last year, not that it has no data', async () => {
    const words = await wordsOf(card(modelOf('gradinita-inchisa-2026')))
    expect(words.slice(0, 6)).toEqual(['Valu lui Traian, județul Constanța', 'Gradinita cu Orar', 'Normal Nr 2', '2,6', 'milioane de lei', 'cheltuiți în 2024, ultimul an cu date'])
    expect(words.join(' ')).not.toMatch(/fără date/iu)
  })

  it('real prices: the period, and under it, smaller, the prices', async () => {
    const boxes = await wordBoxes(card(modelOf('cluj-preturi-2023')))
    const [line, note] = ['cheltuiți în 2023', 'la prețurile din 2025'].map((words) => boxes.find(({ textContent }) => textContent === words)!)
    expect(note!.top).toBeGreaterThan(line!.top + line!.height * 0.8)
    expect(note!.height).toBeLessThan(line!.height)
  })

  it('names no source where there is no figure', async () => {
    expect(await wordsOf(card(modelOf('economat-2026')))).toEqual(['București, sectorul 5', 'Economat', 'Sector 5 S.R.L.', 'Fără date despre cheltuieli', 'Transparenta.eu'])
    expect(await wordsOf(card(modelOf('cluj-dec-2026')))).not.toContain('Sursa: Ministerul Finanțelor')
  })
})

describe('the bar', () => {
  type Named = readonly Part[]
  const barred = (named: Named) => card({ ...TOWN, bar: { named, rest: { share: 100 - named.reduce((sum, { share }) => sum + share, 0), name: 'restul' } } })
  const boxesOf = async (named: Named) => (await wordBoxes(barred(named))).slice(5, -2)
  const words = async (named: Named) => (await boxesOf(named)).map(({ textContent }) => textContent)

  it('names a third part of an eighth of the whole or so, not a smaller one', async () => {
    const two = [{ share: 28, name: 'transport' }, { share: 20, name: 'sănătate' }]
    expect(await words([...two, { share: 14, name: 'energie' }])).toEqual(['28%', '20%', '14%', 'transport', 'sănătate', 'energie', '38%', 'restul'])
    expect(await words([...two, { share: 11.8, name: 'energie' }])).toEqual(['28%', '20%', 'transport', 'sănătate', '52%', 'restul'])
  })

  it('leaves itself out when no part is large enough to say something', async () => {
    expect(await words([{ share: 9, name: 'transport' }, { share: 7, name: 'învățământ' }])).toEqual([])
    expect(await words([{ share: 19, name: 'transport' }, { share: 8, name: 'învățământ' }])).toEqual([])
  })

  it('uses the short word where the name does not fit, and else puts the part into the rest', async () => {
    const first = { share: 48, name: 'locuințe și utilități', short: 'utilități' }
    expect(await words([first, { share: 16, name: 'locuințe și utilități', short: 'utilități' }])).toEqual(['48%', '16%', 'locuințe și utilități', 'utilități', '36%', 'restul'])
    expect(await words([first, { share: 8, name: 'social' }])).toEqual(['48%', 'locuințe și utilități', '52%', 'restul'])
  })

  it('sets one long word smaller, on the same line as the others, and nothing else', async () => {
    const boxes = await boxesOf([{ share: 28, name: 'educație' }, { share: 17.4, name: 'administrație', long: true }])
    const [name, long] = ['educație', 'administrație'].map((word) => boxes.find(({ textContent }) => textContent === word)!)
    expect(long!.height).toBeLessThan(name!.height)
    expect(long!.height).toBeGreaterThanOrEqual(26 * 1.1 - 1)
    expect(Math.abs(long!.top + long!.height * 0.83 - name!.top - name!.height * 0.83)).toBeLessThan(1.5)
    expect(await words([{ share: 28, name: 'educație' }, { share: 14, name: 'administrație', long: true }])).toEqual(['28%', 'educație', '72%', 'restul'])
  })

  it('has shares that add up to 100, each of the named rounded by itself', async () => {
    for (const shares of [[26.3, 17.4], [33.3, 33.3, 33.4], [50.5, 49.5], [27.66, 18.77, 12.4], [60.4, 20.4, 19.2], [33.5, 33.5, 32.5]]) {
      const drawn = (await words(shares.map((share, index) => ({ share, name: ['sănătate', 'energie', 'economie'][index]! })))).flatMap((word) => (/^\d+%$/u.test(word!) ? [Number.parseInt(word!, 10)] : []))
      expect(drawn.reduce((sum, share) => sum + share, 0), String(shares)).toBe(100)
      if (shares.reduce((sum, share) => sum + share, 0) < 99) expect(drawn.slice(0, 2), String(shares)).toEqual(shares.slice(0, 2).map(Math.round))
    }
  })

  it('says the rest at the right margin, always in the same place, smaller and never as a cut number', async () => {
    const rights: number[] = []
    for (const share of [22, 35, 56, 70]) {
      const boxes = await boxesOf([{ share, name: 'sănătate' }])
      const rest = boxes[boxes.length - 1]!
      const number = boxes[boxes.length - 2]!
      rights.push(Math.round(rest.left + rest.width), Math.round(number.left + number.width))
      expect(number.height).toBeLessThan(boxes[0]!.height)
    }
    expect(Math.max(...rights) - Math.min(...rights)).toBeLessThanOrEqual(3)
    expect(rights[0]).toBeGreaterThan(CARD_WIDTH - 48)
    // Too narrow for its words: it is drawn, and not named.
    expect(await words([{ share: 93, name: 'sănătate' }])).toEqual(['93%', 'sănătate'])
  })

  it('leaves 16 px free at the right end of every part, sets names at 30 px or more, and keeps numbers whole in a square crop', async () => {
    const names = [['locuințe și utilități', 'utilități'], ['ordine publică', 'social'], ['transport', 'mediu']] as const
    for (let first = 20; first <= 60; first += 1) {
      for (const second of [12, 14.5, 16.4, 20]) {
        const parts = [first, second, 13].filter((share) => share <= first).map((share, index) => ({ share, name: names[index]![0], short: names[index]![1] }))
        const boxes = await wordBoxes(barred(parts))
        expectClean(boxes, `${first} ${second}`)
        let end = 0
        for (const { share } of parts) {
          end += share * (CARD_WIDTH / 100)
          const inside = boxes.filter(({ left, top }) => top > 400 && top < FOOT && left < end && left >= end - share * (CARD_WIDTH / 100) && left < 900)
          for (const box of inside) {
            expect(box.left + box.width, `${first} ${second}: ${box.textContent}`).toBeLessThanOrEqual(end - 14)
            if (!box.textContent!.endsWith('%')) expect(box.height, box.textContent).toBeGreaterThanOrEqual(33)
          }
        }
      }
    }
  })

  it('draws every part as wide as its share', async () => {
    const { pixels } = await drawCard(barred([{ share: 40, name: 'transport' }, { share: 25, name: 'învățământ' }]))
    // Along the bar's last row but one, under all words.
    const at = (x: number) => pixels.slice(((FOOT - 3) * CARD_WIDTH + x) * 4, ((FOOT - 3) * CARD_WIDTH + x) * 4 + 3).join()
    const edges = Array.from({ length: CARD_WIDTH - 1 }, (_, x) => x + 1).filter((x) => at(x) !== at(x - 1))
    expect(edges).toEqual([480, 780])
  })
})

describe('any other content', () => {
  const columns = (values: readonly (number | null)[]) => values.map((value, index) => ({ label: String(2025 - values.length + 1 + index), value, amount: value === null ? 'fără date' : `${value} mil.`, }))

  it('stands on zero, as high as the amounts are to one another', async () => {
    const { pixels } = await drawCard(card({ ...PLAIN, columns: columns([100, 50, 0, null, 25]) }))
    const height = (index: number) => {
      const x = Math.round((index + 0.95) * 240)
      const at = (y: number) => pixels.slice((y * CARD_WIDTH + x) * 4, (y * CARD_WIDTH + x) * 4 + 3).join()
      let y = FOOT - 2
      while (at(y) === at(FOOT - 2)) y -= 1
      return FOOT - 1 - y
    }
    const [most, half, , , quarter] = [0, 1, 2, 3, 4].map(height)
    expect(half! / most!).toBeCloseTo(0.5, 1)
    expect(quarter! / most!).toBeCloseTo(0.25, 1)
  })

  it('hatches a period that is not over inside a dashed frame, and fills the others', async () => {
    const all = columns([100, 100, 100]).map((column, index) => (index === 2 ? { ...column, unfinished: `ian.–nov. ${column.label}` } : column))
    const { pixels } = await drawCard(card({ ...PLAIN, columns: all }))
    const coloursOf = (x0: number, x1: number, y: number) => new Set(Array.from({ length: x1 - x0 }, (_, x) => pixels.slice((y * CARD_WIDTH + x0 + x) * 4, (y * CARD_WIDTH + x0 + x) * 4 + 3).join()))
    // Across the middle of each column, clear of its edges.
    expect([coloursOf(20, 380, FOOT - 40).size, coloursOf(420, 780, FOOT - 40).size]).toEqual([1, 1])
    expect(coloursOf(820, 1180, FOOT - 40).size).toBeGreaterThan(3)
    // The frame: white dashes down its left edge, with gaps between them.
    const edge = Array.from({ length: 60 }, (_, y) => pixels.slice(((FOOT - 70 + y) * CARD_WIDTH + 805) * 4, ((FOOT - 70 + y) * CARD_WIDTH + 805) * 4 + 3).join())
    expect(new Set(edge.map((colour) => colour === '255,255,255')).size).toBe(2)
  })

  it('says what part of the money it is under the period, and the prices under that; two such lines take the room of the bar', async () => {
    const bar = { named: [{ share: 53, name: 'transport' }, { share: 21, name: 'cultură' }], rest: { share: 26, name: 'restul' } }
    const notes = ['doar o parte: un singur finanțator', 'la prețurile din 2025']
    for (const model of [PLAIN, { ...PLAIN, columns: columns([5, 9, 7]) }, { ...TOWN, bar }, { ...TOWN, figure: null, unit: '', line: 'Fără date despre cheltuieli pe locuitor în trimestrul 4 din 2025' }]) {
      for (const count of [1, 2]) {
        const boxes = await wordBoxes(card({ ...model, notes: notes.slice(0, count) }))
        expectClean(boxes, `${model.name} ${count}`)
        for (const note of notes.slice(0, count)) expect(boxes.find(({ textContent }) => textContent === note)?.height, note).toBeGreaterThan(30)
        if ('bar' in model && model.bar) expect(boxes.some(({ textContent }) => textContent === 'transport')).toBe(count === 1)
      }
    }
  })

  it.each([2, 3, 4, 5])('keeps the words of %i columns whole in a square crop', async (count) => {
    const all = columns([123.45, 999.99, 780.97, 916.05, 831.63].slice(-count)).map((column, index) => (index >= count - 2 ? { ...column, unfinished: `ian.–nov. ${column.label}` } : column))
    const boxes = await wordBoxes(card({ ...PLAIN, columns: all }))
    expectClean(boxes, String(count))
    for (const year of boxes.filter(({ textContent }) => /^20\d\d/u.test(textContent!))) expect(year.height, year.textContent).toBeGreaterThanOrEqual(28 * 1.1 - 1)
  })

  it('keeps the comma of a figure of any size off the lines under it, with one, two or three of them, over a bar, over columns and over nothing', async () => {
    const bar = { named: [{ share: 28, name: 'educație' }], rest: { share: 72, name: 'restul' } }
    const amounts = [['1,56', 'miliarde de lei'], ['−24,3', 'miliarde de lei pe locuitor'], ['3,07', 'mii de miliarde de lei pe locuitor și an']] as const
    const lines = ['cheltuiți în 2025', 'cheltuiți pe locuitor (până acum) în 2026']
    const notes = ['un singur finanțator, fără subordonate', 'la prețurile din 2025']
    const airs: number[] = []
    for (const model of [{ ...TOWN, bar }, { ...TOWN, bar: null }, { ...PLAIN, columns: columns([5, 9, 7]) }, { ...PLAIN, columns: [] }]) {
      for (const [figure, unit] of amounts) {
        for (const line of lines) {
          for (const count of [0, 1, 2]) {
            const boxes = await wordBoxes(card({ ...model, figure, unit, line, ...(count > 0 ? { notes: notes.slice(0, count) } : {}) }))
            expectClean(boxes, `${model.name} ${figure} ${line} ${count}`)
            const [amount, under] = [boxes.find(({ textContent }) => textContent === figure)!, boxes.find(({ textContent }) => textContent === line)!]
            airs.push(under.ink.top - amount.ink.bottom)
          }
        }
      }
    }
    expect(airs).toHaveLength(72)
    expect(Math.min(...airs)).toBeGreaterThanOrEqual(10)
    // Near it, too: the line says what the figure is.
    expect(Math.max(...airs)).toBeLessThan(20)
  })

  it('gives the roof of a capital, as in „Î", its own room under the line above', async () => {
    const bar = { named: [{ share: 53, name: 'transport' }], rest: { share: 47, name: 'restul' } }
    for (const name of ['Înexemplu', 'Întâmplarea Exemplului', 'Ăxemplu', 'Ő']) {
      for (const model of [{ ...TOWN, bar }, { ...TOWN, bar, notes: ['fără instituțiile subordonate'] }, { ...TOWN, bar: null }, { ...PLAIN, columns: columns([5, 9]) }]) {
        expectClean(await wordBoxes(card({ ...model, name, who: 'Primăria orașului · județul Exemplu' })), name)
      }
    }
    for (const name of ['Exempluterg Întâmplarea SRL', 'Inspectoratul Exemplelor Județene Învățământ Profesional Exemplu din Județul Întâmplarea']) expectClean(await wordBoxes(card({ ...PLAIN, name, columns: columns([5, 9]) })), name)
  })

  it('holds long names, long words, long amounts and none', async () => {
    const long = ['Serviciul Public Exemplu de Alimentare cu Apa si de Canalizare al Comunei Exemplu de Sus si al Localitatilor Invecinate din Judetul Exemplu, cu Sediul in Exemplu', 'Dezinstituționalizarea'.repeat(9), 'A', 'x'.repeat(5000)]
    const amounts = [{ figure: '9,99', unit: 'miliarde lei' }, { figure: '−999', unit: 'milioane EUR', notes: ['la prețurile din 2025'] }, { figure: '−999', unit: 'miliarde de lei', notes: ['un singur finanțator, fără subordonate', 'la prețurile din 2025'] }, { figure: '−999.999', unit: 'lei' }, { figure: '0', unit: 'lei' }, { figure: null, unit: '' }]
    const lines = ['cheltuiți pe locuitor în trimestrul 4 din 2025', 'Fără date despre cheltuieli pe locuitor în trimestrul 4 din 2025']
    const bar = { named: [{ share: 53, name: 'locuințe și utilități' }, { share: 21, name: 'cultură și recreere' }], rest: { share: 26, name: 'restul' } }
    for (const name of long) {
      for (const [index, amount] of amounts.entries()) {
        const line = lines[amount.figure ? 0 : 1]!
        for (const model of [{ ...PLAIN, columns: columns([999, 1, null, 999, 5]) }, PLAIN, { ...TOWN, bar }, TOWN, { ...TOWN, place: { level: 'locality', code: 'none' } } as EntityShareModel]) {
          const data = { ...model, ...amount, name, line, who: 'Primăria comunei · județul Bistrița-Năsăud' }
          expectClean(await wordBoxes(card(data)), `${name.slice(0, 20)} ${index}`)
        }
      }
    }
  })
})
