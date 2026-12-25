import { describe, expect, it } from 'vitest'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { companyShareModel } from '../adapters/company'
import { drawCard } from '../render'
import type { ShareImageLocale } from '../types'
import READS from './company-reads.fixture.json'
import { renderCompanyShare, type CompanyShareModel } from './company'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, CARD_WIDTH, FOOT, MEASURE } from './kit/kit'

/**
 * The card on real companies, read once from dev on 24 December 2026 (`company-reads.fixture.json`, only the last six years): a growing
 * one, one whose turnover fell from billions to millions, one with a long name and a loss, one whose place is not known, and a town's
 * small firm with one filed year and a loss.
 */
type ReadId = keyof typeof READS
const IDS = Object.keys(READS) as ReadId[]
const modelOf = (id: ReadId, locale: ShareImageLocale = 'ro') => companyShareModel({ profile: READS[id] as unknown as PrivateCompanyProfile, locale })!
const card = (data: CompanyShareModel, locale: ShareImageLocale = 'ro') => renderCompanyShare({ data, locale, assets: ASSETS })
/** An invented firm in its first year. */
const FIRST: CompanyShareModel = { source: 'ANAF', who: 'Firmă din Exemplu, județul Exemplu', name: 'Atelierul Exemplu SRL', figure: '184.320', unit: 'lei', line: 'vânzări (cifra de afaceri) în 2025', columns: [] }

describe('the company card: how large is the firm, and does it grow', () => {
  it.each(IDS.flatMap((id) => (['ro', 'en'] as const).map((locale) => ({ id, locale }))))('$id, $locale: its words are whole, inside the card and off one another; under 120 kB', async ({ id, locale }) => {
    const model = modelOf(id, locale)
    const element = card(model, locale)
    const boxes = await wordBoxes(element)
    expectClean(boxes, id)
    expectReadable(boxes, id)
    const drawn = boxes.map((box) => box.textContent).join(' ')
    for (const word of [...model.name.split(' '), ...model.line.split(' '), model.figure!, model.source]) expect(drawn).toContain(word)
    expect(drawn).not.toContain('…')
    for (const box of boxes.filter(({ top, textContent }) => top < 380 && (model.name.includes(textContent!) || textContent === model.figure || textContent === model.unit))) {
      expect(box.left, box.textContent).toBeGreaterThanOrEqual(AXIS - 8)
      expect(box.left + box.width, box.textContent).toBeLessThanOrEqual(AXIS + MEASURE + 3)
    }
    expect((await drawCard(element)).png.byteLength).toBeLessThan(120_000)
  })

  it('a firm that grows', async () => {
    expect(await wordsOf(card(modelOf('dedeman')))).toEqual([
      'Firmă din Bacău', 'Dedeman SRL', '13,2', 'miliarde de lei', 'vânzări (cifra de afaceri) în 2025',
      '2021', '2022', '2023', '2024', '2025', '10,0 mld. lei', '11,0 mld.', '11,5 mld.', '12,3 mld.', '13,2 mld.', 'Transparenta.eu', 'Sursa: ANAF',
    ])
  })

  it('a firm with a loss: the same words as any other', async () => {
    const words = await wordsOf(card(modelOf('petrotel')))
    expect(words.slice(0, 5)).toEqual(['Firmă din Ploiești, județul Prahova', 'Petrotel - Lukoil SA', '902', 'milioane de lei', 'vânzări (cifra de afaceri) în 2025'])
    // One unit in the row: „902 mil." would look larger than „3,85 mld.".
    expect(words.slice(10, 15)).toEqual(['1,08 mld. lei', '0,98 mld.', '1,89 mld.', '3,85 mld.', '0,90 mld.'])
    expect(words.join(' ')).not.toMatch(/pierdere|profit/iu)
  })

  it('a year without data is quieter than a zero, and has no line of zero under it', async () => {
    const columns = [{ label: '2022', value: 900_000, amount: '900.000 lei' }, { label: '2023', value: null, amount: 'fără date' }, { label: '2024', value: 0, amount: '0' }, { label: '2025', value: 184_320, amount: '184.320' }]
    const element = card({ ...FIRST, columns })
    const boxes = await wordBoxes(element)
    expectClean(boxes, 'gap')
    expectReadable(boxes, 'gap')
    const [none, zero] = ['fără date', '0'].map((words) => boxes.find(({ textContent }) => textContent === words)!)
    expect(none!.height).toBeLessThan(zero!.height)
    const { pixels } = await drawCard(element)
    const onLine = (x: number) => pixels.slice(((FOOT + 1) * CARD_WIDTH + x) * 4, ((FOOT + 1) * CARD_WIDTH + x) * 4 + 3).join() === '255,255,255'
    expect([150, 450, 750, 1050].map(onLine)).toEqual([true, false, true, true])
  })

  it('a small firm with one filed year and a loss: whole and plain', async () => {
    expect(await wordsOf(card(modelOf('balcesti')))).toEqual(['Firmă din Bălcești, județul Vâlcea', 'Bălcești Servicii', 'Publice S.R.L.', '185.649', 'lei', 'vânzări (cifra de afaceri) în 2024', 'Transparenta.eu', 'Sursa: ANAF'])
  })

  it('leaves out „Firmă din" where the place has a long name, and never cuts it', async () => {
    const place = 'Prundu Bârgăului, județul Bistrița-Năsăud'
    const boxes = await wordBoxes(card({ ...FIRST, who: `Firmă din ${place}`, shortWho: place }))
    expect(boxes[0]!.textContent).toBe(place)
    expectReadable(boxes, place)
  })

  it('a first year has the sign of the companies in place of columns, and one that cannot be compared', async () => {
    const boxes = await wordBoxes(card(FIRST))
    expectClean(boxes, 'first')
    expect(boxes.map(({ textContent }) => textContent)).toEqual(['Firmă din Exemplu, județul Exemplu', 'Atelierul Exemplu SRL', '184.320', 'lei', 'vânzări (cifra de afaceri) în 2025', 'Transparenta.eu', 'Sursa: ANAF'])
  })

  it('names two publishers whole, in the plural, clear of the brand', async () => {
    for (const [locale, other, foot] of [['ro', 'Ministerul Finanțelor', 'Surse: ANAF, Ministerul Finanțelor'], ['en', 'Ministry of Finance', 'Sources: ANAF, Ministry of Finance']] as const) {
      const boxes = await wordBoxes(card({ ...FIRST, source: 'ANAF', otherSource: other }, locale))
      expectClean(boxes, foot)
      const [brand, sources] = ['Transparenta.eu', foot].map((words) => boxes.find(({ textContent }) => textContent === words)!)
      expect(sources!.left - (brand!.left + brand!.width)).toBeGreaterThan(40)
    }
  })

  it('keeps its words clean for names of any length and columns of any shape, the tallest in any place', async () => {
    const names = ['A SRL', 'Societatea Exemplu pentru Producție și Comerț SRL', 'Compania Exemplu de Transport, Depozitare, Distribuție și Comerț cu Ridicata al Produselor Alimentare SA', 'Dezinstituționalizarea'.repeat(6)]
    const amounts = [23.6, 9.99, 984, 1.08, 902]
    for (const name of names) {
      for (let count = 2; count <= 5; count += 1) {
        for (let tallest = 0; tallest < count; tallest += 1) {
          const columns = Array.from({ length: count }, (_, index) => ({ label: String(2026 - count + index), value: index === tallest ? 100 : 8 + index * 9, amount: `${amounts[index]} mil.${index === 0 ? ' lei' : ''}` }))
          expectClean(await wordBoxes(card({ ...FIRST, name, source: 'ANAF', otherSource: 'Ministerul Finanțelor', columns })), `${name.slice(0, 12)} ${count} ${tallest}`)
        }
      }
    }
  })
})
