import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parliamentBillShareSchema } from '@/features/parliament/api/graphql/parliament-share-queries'
import { billShareModel } from '../adapters/bill'
import { drawCard } from '../render'
import { renderBillShare, type BillShareModel, type BillStep } from './bill'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { CARD_WIDTH } from './kit/kit'

/** Real bills, read once from the API; those without a card of their own are in the adapter's test. */
const READS = JSON.parse(readFileSync('src/server/share-images/templates/bill-reads.fixture.json', 'utf8')) as Record<string, unknown>
const modelOf = (id: string, locale: 'ro' | 'en' = 'ro') => billShareModel({ bill: parliamentBillShareSchema.parse(READS[id]), locale, now: new Date('2026-12-24T10:00:00Z') })!
const card = (data: BillShareModel, locale: 'ro' | 'en' = 'ro') => renderBillShare({ data, locale, assets: ASSETS })
const DRAWN = ['laCamera', 'lege', 'respinsDefinitiv', 'retras', 'incetat', 'respinsApoiAdoptat', 'faraMiscare', 'legeFaraPas', 'tacit', 'ordonantaRespinsa', 'abrogaUnArticol', 'ordonantaCareModifica']
/** An invented bill for invented words. */
const EXAMPLE = { ...modelOf('lege'), who: 'Proiect de lege, PL-x 1/2026', subjects: ['Protecția exemplelor'] }

describe('renderBillShare', () => {
  it.each(DRAWN.flatMap((id) => [[id, 'ro'], [id, 'en']] as const))('%j, %j: its words are whole, inside the card and off one another; under 120 kB', async (id, locale) => {
    const element = card(modelOf(id, locale), locale)
    const boxes = await wordBoxes(element)
    expectClean(boxes, id)
    expectReadable(boxes, id)
    expect((await drawCard(element)).png.length).toBeLessThan(120_000)
  })

  it('says what the bill is about, where it is and the way there', async () => {
    expect(await wordsOf(card(modelOf('laCamera')))).toEqual([
      'Proiect de lege, PL-x 104/2026', 'Completarea OUG 155/2001', 'privind aprobarea', 'programului de gestionare', 'a câinilor fără stăpân', 'La Camera Deputaților', 'în comisii',
      'Senat', 'tacit, feb. 2026', 'Camera', 'acum aici', 'Lege', 'încă nu', 'Transparenta.eu', 'Sursa: cdep.ro, senat.ro',
    ])
  })

  it('frames the step the bill is at, and no other', async () => {
    // White dashes along the top of a step, clear of its words.
    const framed = async (id: string) => {
      const { pixels } = await drawCard(card(modelOf(id)))
      const white = (x: number) => pixels[(434 * CARD_WIDTH + x) * 4]! > 240
      return [0, 1, 2].map((index) => Array.from({ length: 300 }, (_, x) => index * 400 + 50 + x).filter(white).length > 100)
    }
    expect(await framed('laCamera')).toEqual([false, true, false])
    expect(await framed('retras')).toEqual([true, false, false])
    // Of a bill that was sent on, nobody says that it is still there.
    expect(await framed('incetat')).toEqual([false, false, false])
    expect(await framed('lege')).toEqual([false, false, false])
    expect(await framed('respinsDefinitiv')).toEqual([false, false, false])
  })

  it('keeps every step, whatever its words, clear of the next one and of a square crop', async () => {
    const step = (name: string, state: BillStep['state'], words: string | null): BillStep => ({ name, state, words })
    for (const words of ['respins, sept. 2025', 'adoptat, sept. 2025', 'rejected, Sept 2025', 'aici din sept. 2019', 'since Sep 2019', 'tacit, sept. 2025', 'tacitly, Sep 2025', 'adoptat altfel, tacit', 'differently, tacitly', 'până în sept. 2025', 'withdrawn', null]) {
      for (const [first, second] of [['Camera', 'Senat'], ['Senat', 'Camera'], ['Chamber', 'Senate']] as const) {
        const boxes = await wordBoxes(card({ ...EXAMPLE, path: [step(first, 'done', words), step(second, 'refused', words), step('Lege', 'done', '1204/2026')] }))
        expectClean(boxes, `${first} ${words}`)
        if (words) expect(boxes.filter(({ textContent }) => textContent === words), `${first} ${words}`).toHaveLength(2)
      }
    }
  })

  it('holds long subjects and the longest status', async () => {
    for (const subjects of [['Modificarea și completarea unor acte normative în domeniul exemplelor foarte lungi și al celor nesfârșit de lungi, precum și pentru stabilirea unor măsuri'], ['Dezinstituționalizarea'.repeat(9)], ['A'], ['x'.repeat(3000)]]) {
      for (const [status, line] of [['La Camera Deputaților', 'pe ordinea de zi din 25 sept. 2021'], ['Awaiting promulgation', null], ['Sent to the Senate', '20 Sept 2026']] as const) {
        const boxes = await wordBoxes(card({ ...EXAMPLE, subjects, status, line }))
        expectClean(boxes, `${subjects[0]!.slice(0, 20)} ${status}`)
        expect(boxes.some(({ textContent }) => textContent === status), status).toBe(true)
      }
    }
  })
})
