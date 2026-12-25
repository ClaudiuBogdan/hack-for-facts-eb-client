import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parliamentVoteShareSchema } from '@/features/parliament/api/graphql/parliament-share-queries'
import { voteShareModel } from '../adapters/vote'
import { drawCard } from '../render'
import { ASSETS, expectClean, expectReadable, wordBoxes, wordsOf } from './kit/card-checks.fixture'
import { AXIS, CARD_WIDTH, FOOT } from './kit/kit'
import { renderVoteShare, type VotePart, type VoteShareModel } from './vote'

/** Real votes, read once from the API; those without a card of their own are in the adapter's test. */
const READS = JSON.parse(readFileSync('src/server/share-images/templates/vote-reads.fixture.json', 'utf8')) as Record<string, unknown>
const modelOf = (id: string, locale: 'ro' | 'en' = 'ro') => voteShareModel({ vote: parliamentVoteShareSchema.parse(READS[id]), locale })!
const card = (data: VoteShareModel, locale: 'ro' | 'en' = 'ro') => renderVoteShare({ data, locale, assets: ASSETS })
/** An invented vote on an invented bill, for invented counts. */
const EXAMPLE: VoteShareModel = { source: 'cdep.ro', who: 'Vot final în Camera Deputaților, 10 martie 2026', shortWho: 'Vot final în Camera Deputaților, 10 mar. 2026', subjects: ['Protecția exemplelor și a celor care le scriu'], outcome: null, parts: [{ id: 'for', count: 200, label: 'pentru' }, { id: 'against', count: 30, label: 'împotrivă' }] }
const DRAWN = ['adoptat', 'respinsPrinRaport', 'respinsLaVot', 'faraRezultat', 'multeAbtineri']

const parts = (pro: number, abstained: number, absent: number, against: number): readonly VotePart[] => [
  { id: 'for', count: pro, label: 'pentru respingere' },
  ...(abstained ? [{ id: 'abstained' as const, count: abstained, label: 'abțineri' }] : []),
  ...(absent ? [{ id: 'absent' as const, count: absent, label: 'fără vot' }] : []),
  { id: 'against', count: against, label: 'împotrivă' },
]
/** Inside the centre square some apps crop to. */
const inSquare = ({ left, width }: { readonly left: number; readonly width: number }) => left >= 285 && left + width <= 915

describe('renderVoteShare', () => {
  it.each(DRAWN.flatMap((id) => [[id, 'ro'], [id, 'en']] as const))('%j, %j: its words are whole, inside the card and off one another; under 120 kB', async (id, locale) => {
    const element = card(modelOf(id, locale), locale)
    const boxes = await wordBoxes(element)
    expectClean(boxes, id)
    expectReadable(boxes, id)
    expect((await drawCard(element)).png.length).toBeLessThan(120_000)
  })

  it('says how the hall voted in one place, the larger count first, and an outcome only where the page states it', async () => {
    expect(await wordsOf(card(modelOf('faraRezultat')))).toEqual([
      'Vot final în Camera Deputaților, 28 oct. 2026',
      'Modificarea Legii privind prelucrarea', 'datelor cu caracter personal', 'și protecția vieții private în sectorul', 'comunicațiilor electronice',
      '205', 'pentru', '29 împotrivă, 1 abținere', 'Transparenta.eu', 'Sursa: cdep.ro',
    ])
    const rejected = await wordsOf(card(modelOf('respinsLaVot')))
    expect(rejected).toEqual(expect.arrayContaining(['Respins', '72', 'împotrivă', '45 pentru, 1 abținere']))
    expect(await wordsOf(card(modelOf('adoptat')))).toEqual(expect.arrayContaining(['Adoptat', '209', 'pentru', '84 abțineri, 1 fără vot']))
    expect((await wordsOf(card(modelOf('faraRezultat')))).join(' ')).not.toMatch(/adoptat|respins/iu)
  })

  it.each([['ro', 'Surse: senat.ro, cdep.ro'], ['en', 'Sources: senat.ro, cdep.ro']] as const)('names two sources in the plural (%s), clear of the brand and of the centre square', async (locale, foot) => {
    const boxes = await wordBoxes(card({ ...EXAMPLE, outcome: 'Adoptat', source: 'senat.ro', otherSource: 'cdep.ro' }, locale))
    expectClean(boxes, foot)
    expectReadable(boxes, foot)
    const [brand, sources] = ['Transparenta.eu', foot].map((words) => boxes.find(({ textContent }) => textContent === words)!)
    expect(sources!.left).toBeGreaterThanOrEqual(915)
    expect(sources!.left - (brand!.left + brand!.width)).toBeGreaterThan(60)
  })

  it('keeps the four lines of a long subject under an outcome, smaller, before it takes a shorter wording', async () => {
    const [long, short] = ['Aprobarea OUG 9/2018 privind abrogarea unor prevederi din Legea 222/2017 pentru realizarea unor exemple de capabilități', 'Aprobarea OUG 9/2018']
    const said = async (outcome: string | null, ...subjects: string[]) => (await wordsOf(card({ ...EXAMPLE, outcome, subjects }))).join(' ')
    for (const outcome of [null, 'Adoptat', 'Respins']) expect(await said(outcome, long, short)).toContain(long)
    expect(await said('Adoptat', `${long} și de alte exemple lungi, care nu mai încap în patru rânduri`, short)).not.toContain(long)
    const boxes = await wordBoxes(card({ ...EXAMPLE, outcome: 'Adoptat', subjects: [long] }))
    expectClean(boxes, long)
    expectReadable(boxes, long)
  })

  it('leaves out a count of zero, unless there is no other', async () => {
    const said = async (...hall: Parameters<typeof parts>) => (await wordsOf(card({ ...EXAMPLE, parts: parts(...hall) }))).filter((words) => /împotrivă|abțineri|fără vot/u.test(words))
    expect(await wordsOf(card(modelOf('adoptat')))).toEqual(expect.arrayContaining(['209', 'pentru', '84 abțineri, 1 fără vot']))
    expect(await said(87, 0, 0, 0)).toEqual(['0 împotrivă'])
    expect(await said(286, 0, 1, 0)).toEqual(['1 fără vot'])
    expect(await said(200, 0, 0, 3)).toEqual(['3 împotrivă'])
    expect((await wordsOf(card({ ...EXAMPLE, parts: parts(0, 5, 0, 60) }))).join(' ')).not.toMatch(/\b0\b/u)
  })

  it('draws each part as wide as its share of the hall, those for at the left and those against at the right', async () => {
    const { pixels } = await drawCard(card({ ...EXAMPLE, parts: parts(150, 60, 30, 60) }))
    // Along the bar's last row but one, under all words. Who abstained and who did not vote stand together.
    const at = (x: number) => pixels.slice(((FOOT - 3) * CARD_WIDTH + x) * 4, ((FOOT - 3) * CARD_WIDTH + x) * 4 + 3).join()
    expect(Array.from({ length: CARD_WIDTH - 1 }, (_, x) => x + 1).filter((x) => at(x) !== at(x - 1))).toEqual([600, 960])
  })

  it('says how many were for and against whatever the hall did, each count whole in a square crop', async () => {
    for (const [pro, abstained, absent, against] of [[209, 0, 0, 0], [331, 0, 0, 1], [160, 3, 2, 60], [166, 80, 85, 0], [12, 1, 0, 118], [45, 1, 0, 72], [48, 12, 9, 62], [40, 30, 20, 41], [73, 27, 0, 4], [36, 6, 3, 8], [5, 50, 3, 55], [3, 0, 60, 62], [1, 0, 0, 0], [70, 0, 0, 69]] as const) {
      for (const outcome of [null, 'Respins']) {
        const boxes = await wordBoxes(card({ ...EXAMPLE, outcome, parts: parts(pro, abstained, absent, against) }))
        const name = `${pro} ${abstained} ${absent} ${against} ${outcome}`
        expectClean(boxes, name)
        expectReadable(boxes, name)
        // Whatever the hall did, those for and those against are both said, a side of nobody only where nobody else is left.
        const all = boxes.map(({ textContent }) => textContent).join(' ')
        for (const count of [pro, against].filter((count) => count > 0 || abstained + absent === 0)) expect(all, name).toMatch(new RegExp(`(^|\\s)${count}(\\s|$)`, 'u'))
        // Above the thinner bar, they are clear of it.
        const lines = boxes.filter(({ top, textContent }) => top > 400 && top < 492 && /\d\s(?:pentru|împotrivă|abțineri|fără)/u.test(textContent!))
        if (!boxes.some(({ top, height }) => top > 414 && top + height > 500 && top < 554)) for (const { top, height } of lines) expect(top + height, name).toBeLessThanOrEqual(490)
        const said = boxes.find(({ textContent }) => /^\d+\s.*(?:pentru|împotrivă)/u.test(textContent!))
        if (said) {
          expect(boxes.filter(({ textContent }) => textContent === String(Math.max(pro, against))).every((box) => inSquare(box) || box.left >= 915), name).toBe(true)
          for (const count of [abstained, absent]) if (count) expect(all, name).toContain(String(count))
        }
      }
    }
  })

  it('takes the fullest form of the subject that fits, and cuts only the last', async () => {
    const long = 'Modificarea și completarea unor acte normative în domeniul exemplelor foarte lungi și al celor nesfârșit de lungi, precum și pentru stabilirea unor măsuri care nu încap niciodată pe patru rânduri de card'
    const subject = async (subjects: readonly string[]) => (await wordBoxes(card({ ...EXAMPLE, subjects }))).filter(({ left, top, height }) => left === AXIS && top > 60 && height < 60 && top < 320).map(({ textContent }) => textContent).join(' ')
    expect(await subject([long, 'Modificarea unor acte normative', 'Acte'])).toBe('Modificarea unor acte normative')
    expect(await subject([long, long])).toMatch(/^Modificarea și completarea unor acte normative .*…$/u)
    for (const text of [long, 'Dezinstituționalizarea'.repeat(9), 'A', 'x'.repeat(3000)]) expectClean(await wordBoxes(card({ ...EXAMPLE, outcome: 'Respins', subjects: [text] })), text.slice(0, 20))
  })
})
