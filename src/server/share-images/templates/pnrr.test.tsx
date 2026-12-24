import { describe, expect, it } from 'vitest'
import { pnrrShareModel } from '../adapters/pnrr'
import { pnrrFixtureFacts } from '../adapters/pnrr-share.fixture'
import { drawCard } from '../render'
import type { ShareImageLocale } from '../types'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, CARD_WIDTH, FOOT, MEASURE } from './kit/kit'
import { renderPnrrShare, type PnrrShareModel } from './pnrr'

const modelOf = (options: Parameters<typeof pnrrFixtureFacts>[0] = {}, locale: ShareImageLocale = 'ro') => pnrrShareModel({ facts: pnrrFixtureFacts(options), locale })
const card = (data: PnrrShareModel, locale: ShareImageLocale = 'ro') => renderPnrrShare({ data, locale, assets: ASSETS })

describe('the PNRR card: how much of the plan\'s money has come', () => {
  it('the plan\'s total and what Romania has received of it, on the day of the ministry\'s totals', async () => {
    expect(await wordsOf(card(modelOf()!))).toEqual(['Planul de redresare: bani de la UE', 'PNRR', '20,1', 'miliarde de euro', 'alocate României', '13,3', 'miliarde de euro', 'primite până la 15 oct. 2026', '6,8', 'neprimite', 'Transparenta.eu', 'Sursa: mipe.gov.ro'])
    expect(await wordsOf(card(modelOf({}, 'en')!, 'en'))).toEqual(['Recovery plan: money from the EU', 'PNRR', '20.1', 'billion euros', 'allocated to Romania', '13.3', 'billion euros', 'received by 15 Oct 2026', '6.8', 'not received', 'Transparenta.eu', 'Source: mipe.gov.ro'])
  })

  it('fills the bar as far as the money has come', async () => {
    const { pixels, png } = await drawCard(card(modelOf()!))
    const at = (x: number) => pixels.slice(((FOOT - 3) * CARD_WIDTH + x) * 4, ((FOOT - 3) * CARD_WIDTH + x) * 4 + 3).join()
    const ends = Array.from({ length: CARD_WIDTH - 1 }, (_, x) => x + 1).filter((x) => at(x) !== at(x - 1))
    expect(ends[0]! / CARD_WIDTH).toBeCloseTo(13.27 / 20.11, 2)
    expect(png.byteLength).toBeLessThan(120_000)
  })

  it('names no project, no component, no beneficiary and no release', async () => {
    const words = (await wordsOf(card(modelOf()!))).join(' ')
    expect(words).not.toMatch(/proiect|C\d|Transport sustenabil|pnrr-release/u)
    expect(JSON.stringify(modelOf())).not.toContain('pnrr-release')
  })

  it('says only the day the page header prints, the project list\'s, and none when the totals carry another (review of Task 4, #5)', () => {
    const facts = pnrrFixtureFacts()
    type Days = Readonly<Record<string, string | null>>
    const lineWith = (days: Days, locale: ShareImageLocale = 'ro') => {
      const lanes = facts.release.lanes.map((entry) => (entry.lane in days ? { ...entry, asOf: days[entry.lane]! } : entry))
      return pnrrShareModel({ facts: { ...facts, release: { ...facts.release, lanes } }, locale })?.received?.line
    }
    expect(lineWith({})).toBe('primite până la 15 oct. 2026')
    // As PostgreSQL writes the same day.
    expect(lineWith({ mipe_indicators: '2026-10-15 00:00:00+00' })).toBe('primite până la 15 oct. 2026')
    const others: readonly Days[] = [{ mipe_indicators: '2026-10-01T00:00:00Z' }, { mipe_projects: '2026-11-15T00:00:00Z' }, { mipe_indicators: null }, { mipe_projects: null }]
    for (const days of others) {
      expect(lineWith(days), JSON.stringify(days)).toBe('primite până acum')
      expect(lineWith(days, 'en'), JSON.stringify(days)).toBe('received so far')
    }
  })

  it('says in numbers what is missing only where that is the difference of the two amounts shown, and else in words', () => {
    const missing = (received: number) => modelOf({ received })?.missing
    expect(missing(13_270_000_000)).toEqual({ figure: '6,8', line: 'neprimite' })
    // 20,1 less 9,87 would read 10,23, and it is 10,24.
    expect(missing(9_870_000_000)).toEqual({ figure: null, line: 'neprimite' })
    // Other units beside one another give no difference to read.
    expect(missing(850_000_000)).toEqual({ figure: null, line: 'neprimite' })
    expect(missing(20_110_000_000)).toBeNull()
  })

  it('leaves the missing part without words where it has no room for them', async () => {
    expect(await wordsOf(card(modelOf({ received: 18_000_000_000 })!))).not.toContain('neprimite')
    expect(await wordsOf(card(modelOf({ received: 14_000_000_000 })!))).toContain('neprimite')
  })

  it('stands without what was received: not known, or more than the plan', async () => {
    for (const received of [null, 0, Number.NaN, 21e9]) {
      const model = modelOf({ received })!
      expect([model.received, model.missing], String(received)).toEqual([null, null])
      const boxes = await wordBoxes(card(model))
      expectClean(boxes, String(received))
      expect(boxes.map(({ textContent }) => textContent)).toEqual(['Planul de redresare: bani de la UE', 'PNRR', '20,1', 'miliarde de euro', 'alocate României', 'Transparenta.eu', 'Sursa: mipe.gov.ro'])
    }
  })

  it('says the listed EU funding, in lei, without an official allocation, as the page\'s header does', async () => {
    expect((await wordsOf(card(modelOf({ official: null })!))).slice(2, 5)).toEqual(['108', 'miliarde de lei', 'finanțare UE în proiectele listate'])
    expect(modelOf({ official: null })?.received).toBeNull()
  })

  it('serves the ready-made card with nothing to say', () => {
    expect(modelOf({ official: null, rawTotalValue: 0 })).toBeNull()
    expect(pnrrShareModel({ facts: null, locale: 'ro' })).toBeNull()
  })

  it('keeps its words whole and its numbers inside a square crop, however much has come', async () => {
    for (const locale of ['ro', 'en'] as const) {
      for (let share = 0.005; share <= 1; share += 0.015) {
        const boxes = await wordBoxes(card(modelOf({ received: 20.11e9 * share }, locale)!, locale))
        expectClean(boxes, `${locale} ${share}`)
        expectReadable(boxes, `${locale} ${share}`)
        const missing = boxes.filter(({ left, top }) => top > 400 && top < FOOT && left > 915)
        for (const box of boxes.filter((entry) => entry.top < FOOT && !missing.includes(entry))) {
          expect(box.left, `${share}: ${box.textContent}`).toBeGreaterThanOrEqual(AXIS - 8)
          expect(box.left + box.width, `${share}: ${box.textContent}`).toBeLessThanOrEqual(AXIS + MEASURE + 3)
        }
      }
    }
  })
})
