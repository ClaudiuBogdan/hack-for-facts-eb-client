import { describe, expect, it } from 'vitest'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { PublicEnterpriseProfile } from '@/schemas/public-enterprise-profile'
import { enterpriseShareModel } from '../adapters/enterprise'
import { drawCard } from '../render'
import type { ShareImageLocale } from '../types'
import READS from './enterprise-reads.fixture.json'
import { renderEnterpriseShare, type EnterpriseShareModel } from './enterprise'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, CARD_WIDTH, FOOT, MEASURE } from './kit/kit'

/**
 * The card on real enterprises, read once from dev on 24 December 2026 (their last six years): a town's, one with a loss and a long name, one
 * with the longest name, one whose file has notes beside „funcțiune".
 */
type ReadId = keyof typeof READS
const IDS = Object.keys(READS) as ReadId[]
const modelOf = (id: ReadId, locale: ShareImageLocale = 'ro') => {
  const { profile, company } = READS[id] as unknown as { readonly profile: PublicEnterpriseProfile; readonly company: PrivateCompanyProfile }
  return enterpriseShareModel({ profile, company, locale, now: new Date('2026-12-24T12:00:00Z') })!
}
const card = (data: EnterpriseShareModel, locale: ShareImageLocale = 'ro') => renderEnterpriseShare({ data, locale, assets: ASSETS })
/** An invented enterprise with invented figures, in its first year. */
const EXAMPLE: EnterpriseShareModel = { source: 'ANAF', who: 'Întreprindere publică din Exemplu', name: 'Salubritate Exemplu SRL', figure: '184.320', unit: 'lei', line: 'vânzări (cifra de afaceri) în 2025', second: 'pierdere netă: 20.500 lei', columns: [] }

describe('the card of a public enterprise', () => {
  it.each(IDS.flatMap((id) => [[id, 'ro'], [id, 'en']] as const))('%j, %j: its words are whole, inside the card and off one another; under 120 kB', async (id, locale) => {
    const element = card(modelOf(id, locale), locale)
    const boxes = await wordBoxes(element)
    expectClean(boxes, id)
    // „Întreprindere publică · Ministerul Transporturilor" fills its line at 27 px.
    expectReadable(boxes, id, 27)
    expect((await drawCard(element)).png.byteLength).toBeLessThan(120_000)
  })

  it('says whose it is, its name, its sales, what was left of them, and the years before', async () => {
    expect(await wordsOf(card(modelOf('transportPublic')))).toEqual([
      'Întreprindere publică din Bacău', 'Transport Public SA', '24,1', 'milioane de lei', 'vânzări (cifra de afaceri) în 2025', 'profit net: 361.528 lei',
      '2021', '2022', '2023', '2024', '2025', '17,1 mil. lei', '19,8 mil.', '22,4 mil.', '22,6 mil.', '24,1 mil.', 'Transparenta.eu', 'Sursa: ANAF',
    ])
  })

  it('says a profit and a loss in the size and colour of the sales\' own line', async () => {
    for (const second of ['pierdere netă: 20.500 lei', 'profit net: 20.500 lei']) {
      const element = card({ ...EXAMPLE, second })
      const boxes = await wordBoxes(element)
      const [line, result] = [EXAMPLE.line, second].map((text) => boxes.find(({ textContent }) => textContent!.replace(/\u00a0/gu, ' ') === text)!)
      expect(result!.height).toBe(line!.height)
      expect(result!.size).toBeGreaterThanOrEqual(33)
      expect([line, result].map((box) => box!.props.style?.opacity ?? 1)).toEqual([1, 1])
      expect(new Set([line, result].map((box) => box!.props.style?.color)).size).toBe(1)
    }
  })

  it('stands on its own ground, columns and all, and has the section\'s sign where there is one year only', async () => {
    const { pixels } = await drawCard(card(modelOf('transportPublic')))
    const colourAt = (x: number, y: number) => [0, 1, 2].map((channel) => pixels[(y * CARD_WIDTH + x) * 4 + channel])
    // The year before the last, and the last.
    expect([colourAt(850, FOOT - 6), colourAt(1100, FOOT - 6)]).toEqual([[26, 144, 168], [69, 179, 200]])
    expectClean(await wordBoxes(card(EXAMPLE)), 'one year')
    expect((await wordsOf(card(EXAMPLE))).join(' ')).not.toMatch(/202[0-4]/u)
  })

  it('keeps its first words, its name, its sales and its result in a square crop', async () => {
    for (const id of IDS) {
      const model = modelOf(id)
      const said = new Set([model.who, model.figure, model.unit, model.line, model.second].map((text) => text!.replace(/\u00a0/gu, ' ')))
      const kept = (await wordBoxes(card(model))).filter(({ textContent, top }) => top < FOOT && (said.has(textContent!.replace(/\u00a0/gu, ' ')) || model.name.includes(textContent!.replace('…', ''))))
      expect(kept.length).toBeGreaterThanOrEqual(6)
      for (const { left, width, textContent } of kept) {
        expect(left, textContent ?? '').toBeGreaterThanOrEqual(AXIS - 8)
        expect(left + width, textContent ?? '').toBeLessThanOrEqual(AXIS + MEASURE + 3)
      }
    }
  })
})
