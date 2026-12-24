import { describe, expect, it } from 'vitest'
import { at, AXIS, CARD_HEIGHT, CARD_WIDTH, fitted, Frame, GROUNDS, Line, measure, px, py } from './kit'
import { layOut, type LaidOut } from './draw'

/** The boxes the renderer itself gives the words, with the real font. */
async function boxes(children: Parameters<typeof Frame>[0]['children']): Promise<LaidOut[]> {
  const found: LaidOut[] = []
  await layOut(<Frame ground="money">{children}</Frame>, (node) => found.push(node))
  return found
}

describe('the card kit', () => {
  it.each([600, 700, 800, 900] as const)('measures a line of weight %i as the renderer sets it', async (weight) => {
    for (const text of ['Întreprinderi publice', 'ce cumpără statul și de la cine, „2026” – 100%', 'Romania’s NGOs']) {
      for (const size of [30, 36, 104]) {
        const line = (await boxes(<Line x={0} y={0} size={size} weight={weight}>{text}</Line>)).find((node) => node.textContent === text)
        expect(Math.abs((line?.width ?? 0) - measure(text, size, weight)), `${text} at ${size}`).toBeLessThan(2)
      }
    }
  })

  it('sets words at the largest size that fits, in lines as even as they can be', () => {
    const set = fitted({ text: 'Achiziții publice', weight: 900, width: 612, lines: 2, max: 104, min: 60 })
    expect(set).toEqual({ size: 104, lines: ['Achiziții', 'publice'] })
    const small = fitted({ text: 'Asociații, fundații și banii sectorului', weight: 700, width: 540, lines: 1, max: 36, min: 20 })
    expect(small.lines).toHaveLength(1)
    expect(small.size).toBeLessThan(36)
    expect(measure(small.lines[0]!, small.size, 700)).toBeLessThanOrEqual(540)
  })

  it('cuts with an ellipsis what does not fit at the smallest size, also one word without a space', () => {
    for (const text of ['Dezoxiribonucleic'.repeat(40), 'Întreprinderi foarte publice '.repeat(40).trim()]) {
      const set = fitted({ text, weight: 900, width: 612, lines: 2, max: 104, min: 60 })
      expect(set.size).toBe(60)
      expect(set.lines.length).toBeLessThanOrEqual(2)
      expect(set.lines[set.lines.length - 1]).toMatch(/…$/u)
      for (const line of set.lines) expect(measure(line, set.size, 900)).toBeLessThanOrEqual(612)
    }
  })

  it('never cuts after a comma or a word that only opens what follows', () => {
    const set = fitted({ text: 'privind instituirea unor măsuri și a unor termene', weight: 700, width: 400, lines: 1, max: 36, min: 36 })
    expect(set.lines).toEqual(['privind instituirea…'])
  })

  it('leaves no small word alone at the end of a line', () => {
    const lines = (text: string, width = 540) => fitted({ text, weight: 700, width, lines: 2, max: 36, min: 32 }).lines
    expect(lines('Bani, legi, voturi și firme din România')).toEqual(['Bani, legi, voturi', 'și firme din România'])
    expect(lines('Proiecte de lege, voturi, parlamentari')).toEqual(['Proiecte de lege,', 'voturi, parlamentari'])
    expect(lines('Companies of the state and of town halls')).toEqual(['Companies of the state', 'and of town halls'])
    // A text that breaks nowhere else still breaks.
    expect(lines('Seturile din România', 200)).toEqual(['Seturile din', 'România'])
  })

  it.each(Object.entries(GROUNDS))('sets words on the %s ground at 4.5:1 or more, from its top to its foot', (_, { from, to, ink }) => {
    const luminance = (hex: string) =>
      [1, 3, 5]
        .map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
        .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
        .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0)
    for (const ground of [from, to]) {
      const [dark, light] = [luminance(ground), luminance(ink)].sort((a, b) => a - b)
      expect((light! + 0.05) / (dark! + 0.05), ground).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('holds every coordinate near the card, whatever it is given', () => {
    for (const value of [-1e9, 1e9, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(px(value)).toBeGreaterThanOrEqual(-60)
      expect(px(value)).toBeLessThanOrEqual(CARD_WIDTH + 60)
      expect(py(value)).toBeGreaterThanOrEqual(-60)
      expect(py(value)).toBeLessThanOrEqual(CARD_HEIGHT + 60)
    }
    expect(at(12.345, 1e9)).toBe('12.3 690')
    expect(AXIS).toBe(300)
  })
})
