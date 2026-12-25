import { describe, expect, it } from 'vitest'
import { at, AXIS, CARD_HEIGHT, CARD_WIDTH, fitted, Frame, GROUNDS, Line, measure, MONEY_STEPS, px, py, roomFor, SOFT } from './kit'
import { layOut, type LaidOut } from '../../render'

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
    expect(lines('Casa de Asigurari si Pensii', 400)).toEqual(['Casa de Asigurari', 'si Pensii'])
    expect(lines('Companies of the state and of town halls')).toEqual(['Companies of the state', 'and of town halls'])
    // A text that breaks nowhere else still breaks.
    expect(lines('Seturile din România', 200)).toEqual(['Seturile din', 'România'])
  })

  const channels = (hex: string) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
  const contrast = (one: readonly number[], other: readonly number[]) => {
    const [light, dark] = [one, other]
      .map((colour) => colour.map((part) => part / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)))
      .map((parts) => parts.reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0))
      .sort((a, b) => b - a)
    return (light! + 0.05) / (dark! + 0.05)
  }

  it.each(Object.entries(GROUNDS))('sets words on the %s ground at 4.5:1 or more, from its top to its foot', (_, { from, to, ink }) => {
    for (const ground of [from, to]) expect(contrast(channels(ground), channels(ink)), ground).toBeGreaterThanOrEqual(4.5)
  })

  it('sets the words of a drawing with values where they can be read: large ones at 3:1, soft ones at 4.5:1', () => {
    for (const step of MONEY_STEPS) expect(contrast(channels(step), channels('#ffffff')), step).toBeGreaterThanOrEqual(3)
    for (const ground of [GROUNDS.money.from, GROUNDS.money.to]) {
      const soft = channels(ground).map((part) => part * (1 - SOFT) + 255 * SOFT)
      expect(contrast(channels(ground), soft), ground).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('gives words a room wholly inside the centre square or wholly outside it', () => {
    expect(roomFor(20, 228, 160)).toEqual({ x: 20, width: 208 })
    expect(roomFor(264, 465, 160)).toEqual({ x: 288, width: 177 })
    expect(roomFor(743, 945, 160)).toEqual({ x: 743, width: 169 })
    expect(roomFor(823, 1188, 160)).toEqual({ x: 918, width: 270 })
    // None is wide enough: the widest.
    expect(roomFor(200, 400, 160)).toEqual({ x: 288, width: 112 })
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
