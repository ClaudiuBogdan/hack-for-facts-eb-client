import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHARE_CARDS, type ShareCardId } from '@/lib/share-cards'
import { GeneralCard } from './general-card'
import { CARD_HEIGHT, CARD_WIDTH } from './kit/kit'
import { drawCard, layOut, type LaidOut } from './kit/draw'
import { SectionCard } from './section-card'

const LOGO = `data:image/png;base64,${readFileSync('public/logo.png').toString('base64')}`
const IDS = Object.keys(SHARE_CARDS) as ShareCardId[]
const CARDS = IDS.flatMap((id) => (['ro', 'en'] as const).map((locale) => ({ id, locale })))

function card(id: ShareCardId, locale: 'ro' | 'en', words?: readonly string[]) {
  return id === 'general' ? <GeneralCard locale={locale} logo={LOGO} words={words} /> : <SectionCard section={id} locale={locale} logo={LOGO} words={words} />
}

/** The boxes that hold words, as the renderer laid them out. */
async function wordBoxes(element: ReturnType<typeof card>): Promise<LaidOut[]> {
  const boxes: LaidOut[] = []
  await layOut(element, (box) => boxes.push(box))
  return boxes.filter((box) => box.textContent)
}

const LONG = {
  'long words': ['Dezinstituționalizarea neconstituționalității', 'Contrarevoluționarii electroencefalografiei internaționale și interinstituționale'],
  'one word without a space': ['Pneumonoultramicroscopicsilicovolcanoconioza'.repeat(6), 'x'.repeat(5000)],
  'a very long text': ['Întreprinderi publice '.repeat(200), 'Ce cumpără statul și de la cine, '.repeat(200)],
} as const

describe('the share cards', () => {
  it.each(CARDS)('$id, $locale: its own words are drawn whole', async ({ id, locale }) => {
    const [name, line] = SHARE_CARDS[id][locale]
    const drawn = (await wordBoxes(card(id, locale))).map((box) => box.textContent).join(' ')
    for (const word of [...name.split(' '), ...line.split(' ')]) expect(drawn).toContain(word)
    expect(drawn).not.toContain('…')
  })

  it.each([...Object.entries(LONG)])('%s stay inside the card, the centre square and off one another', async (_, words) => {
    for (const id of IDS) {
      const boxes = (await wordBoxes(card(id, 'ro', words))).sort((a, b) => a.top - b.top)
      expect(boxes.length, id).toBeGreaterThanOrEqual(3)
      boxes.forEach((box, index) => {
        expect(box.left, id).toBeGreaterThanOrEqual(290)
        expect(box.left + box.width, id).toBeLessThanOrEqual(915)
        expect(box.top, id).toBeGreaterThanOrEqual(40)
        expect(box.top + box.height, id).toBeLessThanOrEqual(CARD_HEIGHT - 20)
        const next = boxes[index + 1]
        // Lines of one text stand closer than their boxes (accents and tails have room): a fifth of a line at most.
        if (next) expect(next.top, `${id}: ${next.textContent}`).toBeGreaterThanOrEqual(box.top + box.height * 0.8)
      })
    }
  })

  it.each(CARDS)('$id, $locale: the drawing is whole and keeps clear of the words', async ({ id, locale }) => {
    const { pixels } = await drawCard(card(id, locale))
    const colour = (x: number, y: number) => pixels.slice((y * CARD_WIDTH + x) * 4, (y * CARD_WIDTH + x) * 4 + 3).join()
    // Every row of the ground is one colour, the one at its left end: a strip that differs from it holds something.
    const empty = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (colour(x, y) !== colour(0, y)) return `${x},${y}`
      return 'empty'
    }
    // The hat of a large Î hangs a little left of its letter.
    expect(empty(1, 0, 284, CARD_HEIGHT)).toBe('empty')
    expect(empty(1, 0, CARD_WIDTH, 40)).toBe('empty')
    expect(empty(1, CARD_HEIGHT - 16, CARD_WIDTH, CARD_HEIGHT)).toBe('empty')
    expect(empty(CARD_WIDTH - 14, 0, CARD_WIDTH, CARD_HEIGHT)).toBe('empty')
    const words = (await wordBoxes(card(id, locale))).filter((box) => box.textContent !== 'Transparenta.eu' && box.top + box.height > 280)
    for (const box of words) {
      const right = Math.ceil(box.left + box.width)
      // From under the tails of the line above.
      expect(empty(right + 2, Math.round(box.top + box.height * 0.25), right + 14, Math.round(box.top + box.height)), box.textContent).toBe('empty')
    }
  })
})

describe('the ready-made files (`yarn share:cards`)', () => {
  const file = (id: ShareCardId, locale: 'ro' | 'en') => readFileSync(`public/assets/images/share/${id}-${locale}.png`)

  it.each(CARDS)('$id, $locale: a PNG of 1200 × 630, at most 120 kB', ({ id, locale }) => {
    const png = file(id, locale)
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect(png.byteLength).toBeLessThanOrEqual(120_000)
  })

  it.each(CARDS)('$id, $locale: shows the card as it is drawn now', async ({ id, locale }) => {
    const { Resvg } = await import('@resvg/resvg-js')
    const href = `data:image/png;base64,${file(id, locale).toString('base64')}`
    const kept = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><image href="${href}" width="1200" height="630"/></svg>`).render().pixels
    const { pixels } = await drawCard(card(id, locale))
    // By eye, not by byte: another processor may round the edge of a letter otherwise.
    let different = 0
    for (let index = 0; index < pixels.length; index += 1) if (Math.abs(pixels[index]! - kept[index]!) > 24) different += 1
    expect(different, 'run `yarn share:cards` and raise SHARE_IMAGE_VERSIONS.card').toBeLessThan(200)
  })

  it('keeps the old address of the general picture, in many saved links, on the new general card', () => {
    expect(readFileSync('public/assets/images/share-image.png').equals(file('general', 'ro'))).toBe(true)
  })
})
