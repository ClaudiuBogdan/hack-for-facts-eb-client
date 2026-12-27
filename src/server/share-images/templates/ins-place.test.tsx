import { describe, expect, it } from 'vitest'
import { drawCard } from '../render'
import { renderInsPlaceShare, type InsPlaceCard } from './ins-place'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, FOOT, MEASURE } from './kit/kit'
import { NO_PLACES } from './kit/places'

/** What INS published on 24 December 2026. */
const of = (who: string, name: string, siruta: string, [people, employees, homes]: readonly [string, string, string], de = 'de '): InsPlaceCard => ({
  who, name, siruta, people: { figure: people, unit: `${de}locuitori`, when: 'după domiciliu, la 1 ianuarie 2026', note: 'inclusiv cei plecați din țară' },
  others: [{ figure: employees, unit: 'de salariați lucrează aici', when: 'în medie, în 2024' }, { figure: homes, unit: 'de locuințe', when: 'la sfârșitul lui 2025' }],
})
const BUCHAREST = of('Municipiu', 'București', '179132', ['2.108.049', '1.053.348', '1.080.126'])
const DROBETA = of('Municipiu · județul Mehedinți', 'Drobeta-Turnu Severin', '109773', ['96.373', '32.076', '43.841'])
const ENGLISH: InsPlaceCard = {
  who: 'Municipality', name: 'Bucharest', siruta: '179132', people: { figure: '2,108,049', unit: 'people', when: 'by permanent residence, 1 January 2026', note: 'including those who left the country' },
  others: [{ figure: '1,053,348', unit: 'employees work here', when: 'on average in 2024' }, { figure: '1,080,126', unit: 'homes', when: 'at the end of 2025' }],
}
/** Its number has „7." and „.1", which are drawn closer than they are laid out. */
const ROSIORI = of('Municipiu · județul Teleorman', 'Roșiori de Vede', '151870', ['27.158', '6.665', '13.730'])
/** An invented name and invented figures, on no map. */
const EXAMPLE = of('Comună · județul Exemplu', 'Exemplu', '0', ['1.234', '120', '1.200'])
const element = (card: InsPlaceCard, locale: 'ro' | 'en' = 'ro', assets = ASSETS) => renderInsPlaceShare({ data: { card, complete: true }, locale, assets })

describe('renderInsPlaceShare', () => {
  it.each([['the capital', BUCHAREST], ['the capital in English', ENGLISH], ['the longest name', DROBETA], ['a number drawn narrower', ROSIORI], ['an example', EXAMPLE]] as const)('%s: its words are whole, inside the card and off one another; under 120 kB', async (what, card) => {
    const boxes = await wordBoxes(element(card))
    expectClean(boxes, what)
    expectReadable(boxes, what, 24)
    expect((await drawCard(element(card))).png.length).toBeLessThan(120_000)
  })

  it('says each figure with its own time, and the source', async () => {
    expect(await wordsOf(element(DROBETA))).toEqual([
      'Municipiu · județul Mehedinți', 'Drobeta-Turnu Severin', '96.373', 'de locuitori', 'după domiciliu, la 1 ianuarie 2026', 'inclusiv cei plecați din țară',
      '32.076', '43.841', 'de salariați lucrează aici', 'în medie, în 2024', 'de locuințe', 'la sfârșitul lui 2025', 'Transparenta.eu', 'Sursa: INS',
    ])
  })

  it('draws the place by its code, and none for a code without a shape or when the shapes cannot be read', async () => {
    const drawing = (card: InsPlaceCard, assets = ASSETS) => JSON.stringify(element(card, 'ro', assets)).includes('#1a3fb0')
    expect(drawing(DROBETA)).toBe(true)
    expect(drawing({ ...DROBETA, siruta: '0' })).toBe(false)
    expect(drawing(DROBETA, { ...ASSETS, places: NO_PLACES })).toBe(false)
    expectClean(await wordBoxes(element(DROBETA, 'ro', { ...ASSETS, places: NO_PLACES })), 'without shapes')
  })

  it('sets the words under the smaller figures in one size on every card, well off the mark at the foot', async () => {
    const short = { ...EXAMPLE, others: [{ figure: '5', unit: 'salariați lucrează aici', when: 'în medie, în 2024' }, { figure: '111', unit: 'locuințe', when: 'la sfârșitul lui 2025' }] } as const satisfies InsPlaceCard
    for (const card of [BUCHAREST, ENGLISH, short]) {
      const boxes = await wordBoxes(element(card))
      const under = boxes.filter(({ textContent }) => card.others.some(({ unit, when }) => [unit, when].includes(textContent!.replace(/\u00a0/gu, ' '))))
      expect(under).toHaveLength(4)
      expect(new Set(under.map(({ height }) => height)).size).toBe(1)
      expect(Math.round(under[0]!.size)).toBe(25)
      const mark = boxes.find(({ textContent }) => textContent === 'Transparenta.eu')!
      expect(mark.ink.top - Math.max(...under.map(({ ink }) => ink.bottom)), card.name).toBeGreaterThanOrEqual(20)
    }
  })

  it('draws it right of its name and its large figure, however long they are', async () => {
    for (const card of [BUCHAREST, DROBETA]) {
      const outline = /"d":"([^"]+)","fill":"#1a3fb0"/u.exec(JSON.stringify(element(card)))![1]!
      const from = Math.min(...[...outline.matchAll(/[ML]([\d.-]+) /gu)].map(([, x]) => Number(x)))
      const reach = (await wordBoxes(element(card))).filter(({ textContent }) => [card.name, card.people.unit].includes(textContent!.replace(/\u00a0/gu, ' '))).map(({ left, width }) => left + width)
      expect(reach).toHaveLength(2)
      expect(from, card.name).toBeGreaterThan(Math.max(...reach))
    }
  })

  it('keeps the words in a square crop, and the figures above the brand', async () => {
    for (const { textContent, left, width, top, height } of [...(await wordBoxes(element(BUCHAREST))), ...(await wordBoxes(element(ENGLISH, 'en')))]) {
      if (/Sursa|Source/u.test(textContent ?? '')) continue
      expect(left, textContent ?? '').toBeGreaterThanOrEqual(AXIS - 24)
      expect(left + width, textContent ?? '').toBeLessThanOrEqual(AXIS + MEASURE + 4)
      if (!/Transparenta/u.test(textContent ?? '')) expect(top + height, textContent ?? '').toBeLessThanOrEqual(FOOT)
    }
  })
})
