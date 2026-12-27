import { describe, expect, it } from 'vitest'
import { hundredOf } from '@/features/national-budget/home/hooks/use-person-data'
import { REVENUE_PARTS, SPENDING_PARTS, TOTAL_ITEMS, type YearView } from '@/features/national-budget/home/lib/home-data'
import { nationalBudgetShareData, type NationalBudgetShareFacts } from '../adapters/national-budget'
import { drawCard } from '../render'
import type { ShareImageLocale } from '../types'
import READS from './national-budget-reads.fixture.json'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, CARD_WIDTH, FOOT, MEASURE } from './kit/kit'
import { renderNationalBudgetShare, type NationalBudgetShareData } from './national-budget'

/**
 * The card on the bulletins of five years, read once from dev on 24 December 2026 (`national-budget-reads.fixture.json`): the last whole
 * year, the year in progress to October, the year before, 2010 with three large lines, and 2006, when goods and services were the second.
 */
type Year = keyof typeof READS
const YEARS = Object.keys(READS) as Year[]
const factsOf = (year: Year) => READS[year] as unknown as NationalBudgetShareFacts
const modelOf = (year: Year, locale: ShareImageLocale = 'ro') => nationalBudgetShareData({ facts: factsOf(year), locale })!
const card = (data: NationalBudgetShareData, locale: ShareImageLocale = 'ro') => renderNationalBudgetShare({ data, locale, assets: ASSETS })
const without = (keys: readonly string[], year: Year = '2025') => ({ ...factsOf(year), now: { ...factsOf(year).now, ...Object.fromEntries(keys.map((key) => [key, null])) } })

describe('the national budget card: of 100 lei, how many go on what', () => {
  it.each(YEARS.flatMap((year) => (['ro', 'en'] as const).map((locale) => ({ year, locale }))))('$year, $locale: its words are whole, inside the card and off one another; under 120 kB', async ({ year, locale }) => {
    const element = card(modelOf(year, locale), locale)
    const boxes = await wordBoxes(element)
    expectClean(boxes, `${year} ${locale}`)
    expectReadable(boxes, `${year} ${locale}`)
    expect(boxes.map((box) => box.textContent).join(' ')).not.toContain('…')
    // What names the page stands on the axis, inside the centre square some apps crop to.
    for (const box of boxes.filter(({ top }) => top < 240)) {
      expect(box.left, box.textContent).toBeGreaterThanOrEqual(AXIS - 8)
      expect(box.left + box.width, box.textContent).toBeLessThanOrEqual(AXIS + MEASURE + 3)
    }
    expect((await drawCard(element)).png.byteLength).toBeLessThan(120_000)
  })

  it('a whole year', async () => {
    expect(await wordsOf(card(modelOf('2025')))).toEqual(['Toate bugetele publice', 'Bugetul național', 'Din 100 de lei cheltuiți în 2025', '31', '21', '12', 'pensii și alocații', 'salarii', 'bunuri,', 'servicii', '36', 'restul', 'Transparenta.eu', 'Sursa: Ministerul Finanțelor'])
    expect(await wordsOf(card(modelOf('2025', 'en'), 'en'))).toEqual(['All public budgets', 'National budget', 'Of every 100 lei spent in 2025', '31', '21', '12', 'pensions, benefits', 'wages', 'goods,', 'services', '36', 'the rest', 'Transparenta.eu', 'Source: Ministry of Finance'])
  })

  it('a year in progress, by its months', async () => {
    expect((await wordsOf(card(modelOf('2026')))).slice(0, 6)).toEqual(['Toate bugetele publice', 'Bugetul național', 'Din 100 de lei cheltuiți', 'în ianuarie–octombrie 2026', '31', '20'])
    expect((await wordsOf(card(modelOf('2026', 'en'), 'en'))).slice(2, 4).join(' ')).toBe('Of every 100 lei spent in January–October 2026')
  })

  it('a third line when it is a large one, in the order of their size', async () => {
    expect((await wordsOf(card(modelOf('2006')))).slice(3, -2)).toEqual(['28', '20', '19', 'pensii și alocații', 'bunuri, servicii', 'salarii', '33', 'restul'])
  })

  it('names a third line from 10 lei on, where its words fit at 28 px, else puts it into the rest', async () => {
    const data = modelOf('2025')
    const third = async (share: number, name: string) => (await wordsOf(card({ ...data, hundred: { ...data.hundred!, whole: { named: [{ share: 31, name: 'pensii' }, { share: 21, name: 'salarii' }, { share, name }], rest: { share: 48 - share, name: 'restul' } } } }))).includes(String(share))
    expect(await Promise.all([third(9, 'apă'), third(10, 'apă'), third(10, 'bunuri, servicii'), third(11, 'bunuri, servicii')])).toEqual([false, true, false, true])
  })

  it.each(YEARS)('%s: the lei are those of the page (`hundredOf`), and add up to 100', (year) => {
    const { now } = factsOf(year)
    const printed = SPENDING_PARTS.flatMap((key) => (now[key] ? [{ key, label: key, hint: null, exact: now[key]!, before: null, change: null }] : []))
    const page = hundredOf(now[TOTAL_ITEMS.spending]!, printed, { label: 'rest', hint: '' })
    const { named, rest } = modelOf(year).hundred!.whole
    expect(named.map(({ share }) => share)).toEqual(page.slice(0, named.length).map(({ lei }) => lei))
    expect(named.reduce((sum, { share }) => sum + share, rest.share)).toBe(100)
  })

  it('draws every part as wide as its lei', async () => {
    const { pixels } = await drawCard(card(modelOf('2025')))
    const at = (x: number) => pixels.slice(((FOOT - 3) * CARD_WIDTH + x) * 4, ((FOOT - 3) * CARD_WIDTH + x) * 4 + 3).join()
    expect(Array.from({ length: CARD_WIDTH - 1 }, (_, x) => x + 1).filter((x) => at(x) !== at(x - 1))).toEqual([31 * 12, 52 * 12, 64 * 12])
  })
})

describe('what the card leaves out, or does without', () => {
  it('names no line it has no plain word for, nor any after it', () => {
    const { now } = factsOf('2025')
    const grown = { ...factsOf('2025'), now: { ...now, 'mfin.bgc.expenditure.interest': '200000000000' } }
    expect(nationalBudgetShareData({ facts: grown, locale: 'ro' })?.hundred?.whole.named.map(({ name }) => name)).toEqual(['pensii și alocații'])
  })

  it('says the total of the year without the lines, and where the page shows no 100 lei: without its revenue lines (review of Task 3, #1)', async () => {
    for (const facts of [without(SPENDING_PARTS), without(REVENUE_PARTS)]) {
      const data = nationalBudgetShareData({ facts, locale: 'ro' })!
      expect(data.hundred).toBeNull()
      const boxes = await wordBoxes(card(data))
      expectClean(boxes, 'total')
      expect(await wordsOf(card(data))).toEqual(['Toate bugetele publice', 'Bugetul național', '809', 'miliarde de lei', 'cheltuiți în 2025', 'Transparenta.eu', 'Sursa: Ministerul Finanțelor'])
    }
  })

  it('serves the ready-made card without either total, as the page withholds its figures (review of Task 4, #6)', () => {
    expect(nationalBudgetShareData({ facts: without([TOTAL_ITEMS.spending]), locale: 'ro' })).toBeNull()
    expect(nationalBudgetShareData({ facts: without([TOTAL_ITEMS.revenue]), locale: 'ro' })).toBeNull()
  })

  it('says January alone as one month', () => {
    const view: YearView = { ...factsOf('2026').view, month: '2026-01', label: '2026-01' }
    expect(nationalBudgetShareData({ facts: { ...factsOf('2026'), view }, locale: 'ro' })?.hundred?.line).toBe('Din 100 de lei cheltuiți în ianuarie 2026')
  })
})
