import { readFileSync } from 'node:fs'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { createRequire } from 'node:module'

// Satori's own font parser (a dependency of satori, untyped): measures the shipped font independently of the template.
const opentype = createRequire(import.meta.url)('@shuding/opentype.js') as {
  parse(buffer: ArrayBuffer): { getAdvanceWidth(text: string, fontSize: number): number }
}
import { describe, expect, it } from 'vitest'
import { checkedTree } from '../render'
import { clipToLines, Figures, Headline, ShareCanvas, SQUARE_SAFE_WIDTH, Title, type Figure } from './parts'
import { SHARE_THEMES } from './theme'

const LOGO = 'data:image/png;base64,AA=='
const theme = SHARE_THEMES.split

type Styled = { readonly style?: Readonly<Record<string, unknown>>; readonly children?: ReactNode }

/** Every text run in the resolved tree with the font size it inherits. */
function textRuns(node: ReactNode, inherited = 16): { readonly text: string; readonly fontSize: number }[] {
  if (node == null || typeof node === 'boolean') return []
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim() ? [{ text: String(node), fontSize: inherited }] : []
  if (Array.isArray(node)) return node.flatMap((child) => textRuns(child, inherited))
  if (!isValidElement<Styled>(node)) return []
  const size = node.props.style?.fontSize
  return textRuns(node.props.children, typeof size === 'number' ? size : inherited)
}

const resolved = (element: ReactElement) => checkedTree(element)
type Sample = { readonly title: string; readonly subtitle?: string; readonly headline: Figure; readonly figures: readonly Figure[] }
const BASE: Sample = {
  title: 'OMV Petrom SA',
  subtitle: 'Societate pe acțiuni · Sectorul 1, București',
  headline: { value: '30,83\u00a0mld.\u00a0lei', label: 'cifra de afaceri în 2025' },
  figures: [
    { label: 'Profit net', value: '3,07\u00a0mld.\u00a0lei' },
    { label: 'Salariați', value: '6.701' },
  ],
}
const CHROME = { theme, logo: LOGO, section: 'Firme', period: '2025', source: 'ANAF' }
/** A card of the parts that the law's and the statistics' cards still use. */
const Card = ({ title, subtitle, headline, figures }: Sample): ReactElement => (
  <ShareCanvas chrome={CHROME}>
    <Title theme={theme} title={title} subtitle={subtitle} />
    <Headline theme={theme} width={SQUARE_SAFE_WIDTH} size={124} figure={headline} />
    <Figures theme={theme} figures={figures} />
  </ShareCanvas>
)

const runs = (sample: Sample) => textRuns(resolved(<Card {...sample} />))

describe('share image parts: characterisation of rules the design already follows', () => {
  it('sets no readable text below 21px', () => {
    const smallest = Math.min(...runs(BASE).map((run) => run.fontSize))
    expect(smallest).toBeGreaterThanOrEqual(21)
  })

  it('keeps the headline figure inside the centred square crop', () => {
    const headline = runs({ ...BASE, headline: { value: '1.234.567.890\u00a0lei', label: 'x' } }).find((run) => run.text.startsWith('1.234.567.890'))
    expect(headline).toBeDefined()
    expect(headline!.fontSize * headline!.text.length * 0.56).toBeLessThanOrEqual(SQUARE_SAFE_WIDTH)
  })
})

describe('share image parts: measured fits (review of Task 1, #7)', () => {
  // Inter ExtraBold/Bold with the template's tracking averages about 0.58 em per character on real renders.
  it('fits a long headline in the square crop at a real advance', () => {
    const headline = runs({ ...BASE, headline: { value: '888.888\u00a0USD', label: 'x' } }).find((run) => run.text.startsWith('888.888'))
    expect(headline!.fontSize * headline!.text.length * 0.6).toBeLessThanOrEqual(SQUARE_SAFE_WIDTH)
  })

  it('shrinks a long figure value to its column', () => {
    const value = '888.888.888\u00a0EUR'
    const run = runs({ ...BASE, figures: [{ label: 'A', value }, { label: 'B', value }, { label: 'C', value }] }).find((entry) => entry.text === value)
    // Three columns share 838px, each with 24px of gutter.
    expect(run!.fontSize * value.length * 0.6).toBeLessThanOrEqual(838 / 3 - 24)
    expect(run!.fontSize).toBeGreaterThanOrEqual(28)
  })

  it('cuts an unbroken name to what three 38px lines hold, measured with Inter ExtraBold itself (review of Task 3, #8)', () => {
    const buffer = readFileSync('public/fonts/Inter/static/Inter_18pt-ExtraBold.ttf')
    const font = opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer)
    for (const glyph of ['X', 'W', 'Ș', 'a']) {
      const shown = runs({ ...BASE, title: glyph.repeat(120) }).find((run) => run.text.startsWith(glyph.repeat(4)))
      const width = font.getAdvanceWidth(shown!.text, shown!.fontSize) + shown!.text.length * -0.6
      // Three full lines of the 838px panel: an unbroken token wraps anywhere, so its lines fill.
      expect(width, glyph).toBeLessThanOrEqual(3 * 838)
    }
  })

  it('cuts a 120-character unbroken name to what three 38px lines hold at a real advance', () => {
    const shown = runs({ ...BASE, title: 'X'.repeat(120) }).find((run) => run.text.startsWith('XXXX'))
    expect(shown!.text.length).toBeLessThanOrEqual(3 * Math.floor(838 / (38 * 0.62)))
  })
})

describe('share image parts: where lines really break (review of Task 4, #4 and #8)', () => {
  const buffer = readFileSync('public/fonts/Inter/static/Inter_18pt-ExtraBold.ttf')
  const font = opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer)
  /** Greedy word wrap with the font's own advances: how many lines a text takes in `width` (long tokens break anywhere). */
  function linesOf(text: string, size: number, letterSpacing: number, width: number): number {
    const measure = (part: string) => font.getAdvanceWidth(part, size) + part.length * letterSpacing
    let lines = 1
    let line = ''
    // Satori breaks lines at spaces and after hyphens.
    for (const word of text.split(/ |(?<=[-‐–])/u)) {
      const next = line ? `${line}${/[-‐–]$/u.test(line) ? '' : ' '}${word}` : word
      if (measure(next) <= width) {
        line = next
        continue
      }
      if (line) lines += 1
      line = ''
      for (const char of word) {
        if (line && measure(line + char) > width) {
          lines += 1
          line = ''
        }
        line += char
      }
    }
    return lines
  }
  /** The title's run: the first text run in the panel at a title size. */
  const titleRun = (title: string) => runs({ ...BASE, title }).find((run) => run.fontSize >= 38 && run.text !== CHROME.section && run.text !== CHROME.period)!

  it('cuts a title of long words where its lines really end, with an ellipsis', () => {
    const title = Array.from({ length: 4 }, () => 'M'.repeat(14)).join(' ')
    const shown = titleRun(title)
    expect(shown.text.endsWith('…')).toBe(true)
    expect(linesOf(shown.text, shown.fontSize, -0.6, 838)).toBeLessThanOrEqual(3)
  })

  it('cuts a hyphenated title where the renderer breaks it, after its hyphens (final review, #8)', () => {
    const shown = titleRun(Array.from({ length: 4 }, () => 'M'.repeat(14)).join('-'))
    expect(shown.text.endsWith('…')).toBe(true)
    // 59 characters: the three-line layout (38px, −0.6 tracking).
    expect(linesOf(shown.text, shown.fontSize, -0.6, 838)).toBeLessThanOrEqual(3)
  })

  it('breaks after a Unicode hyphen and an en dash too (post-final review, #5)', () => {
    for (const dash of ['‐', '–']) {
      const shown = titleRun(Array.from({ length: 4 }, () => 'M'.repeat(14)).join(dash))
      expect(shown.text.endsWith('…'), dash).toBe(true)
      expect(linesOf(shown.text, shown.fontSize, -0.6, 838), dash).toBeLessThanOrEqual(3)
    }
  })

  it('counts a glyph missing from the advance table as wide', () => {
    const shown = titleRun('Ŵ'.repeat(120))
    expect(linesOf(shown.text, shown.fontSize, -0.6, 838)).toBeLessThanOrEqual(3)
  })

  it('keeps a real long company name whole when it fits its lines', () => {
    const name = 'Societatea Națională de Transport Feroviar de Călători CFR Călători SA'
    expect(titleRun(name).text).toBe(name)
  })

  it('cuts a wrapped label that needs more than two lines with a visible ellipsis, never silently (review of Task 5, #5)', () => {
    const label = 'Valori din contracte, achiziții directe, plăți PNRR, subcontracte PNRR și plăți din buget'
    const texts = runs({ ...BASE, figures: [{ label: 'Profit net', value: '1' }, { label: 'Salariați', value: '2' }, { label, value: '3', wrap: true }] }).map((run) => run.text)
    const shown = texts.find((text) => text.startsWith('Valori din'))!
    expect(shown.endsWith('…')).toBe(true)
    // Two lines of a third of the 838px row, at 23px (about 0.48 em a character).
    expect(shown.length).toBeLessThanOrEqual(2 * Math.floor((838 / 3 - 24) / (23 * 0.48)))
    // A label that fits two lines, wrapped at its words, stays whole in either language (release pass, 3 Dec).
    for (const whole of ['Valori din contracte și achiziții directe', 'Values from contracts and direct purchases']) {
      expect(runs({ ...BASE, figures: [{ label: 'A', value: '1' }, { label: 'B', value: '2' }, { label: whole, value: '3', wrap: true }] }).map((run) => run.text)).toContain(whole)
    }
    // Measured by the font, not by characters: a second line wider than its column is cut (post-final review, #5).
    const three = 'Values from contracts and PNRR subcontracts'
    const shownThree = runs({ ...BASE, figures: [{ label: 'A', value: '1' }, { label: 'B', value: '2' }, { label: three, value: '3', wrap: true }] }).map((run) => run.text).find((text) => text.startsWith('Values from'))!
    expect(shownThree.endsWith('…')).toBe(true)
  })

  it('never cuts a figure note: it may take two lines', () => {
    const note = '+15% față de aceleași luni din 2025'
    const texts = runs({ ...BASE, figures: [{ label: 'Venituri', value: '1', note }, { label: 'Dobânzi', value: '2' }, { label: 'Deficit', value: '3' }] }).map((run) => run.text)
    expect(texts).toContain(note)
  })
})

describe('share image parts: new rules', () => {
  it('cuts a 120-character name with no spaces to an ellipsis within three lines', () => {
    const title = 'X'.repeat(120)
    const shown = runs({ ...BASE, title }).find((run) => run.text.startsWith('XXXX'))
    expect(shown).toBeDefined()
    expect(shown!.text.endsWith('…')).toBe(true)
    // Three lines of 38px Inter in the 838px panel: about 39 characters each.
    expect(shown!.text.length).toBeLessThanOrEqual(117)
  })

  it('ships only the split theme', () => {
    expect(Object.keys(SHARE_THEMES)).toEqual(['split'])
  })
})

describe('clipToLines', () => {
  const texts = ['Harta cheltuielilor pe locuitor în comunele județului Cluj', 'ab '.repeat(40).trim(), 'Imbunatatiri '.repeat(9).trim(), 'x'.repeat(300), 'Ă'.repeat(90), 'un-singur-cuvânt-foarte-lung-fără-spații și apoi altele']

  it('cuts nothing that fits, and cuts the rest after a word', () => {
    expect(clipToLines(texts[0]!, 425, 6, 46)).toBe(texts[0])
    expect(clipToLines(texts[2]!, 425, 2, 46)).toBe('Imbunatatiri Imbunatatiri…')
  })

  it('takes no longer for a text of any length than for one that nearly fits', () => {
    const started = performance.now()
    const cut = clipToLines('ab '.repeat(200_000), 1050, 6, 46)
    expect(performance.now() - started).toBeLessThan(250)
    expect(cut).toMatch(/^(ab )+ab…$/u)
    // The same words as from a text that is only just too long.
    expect(cut).toBe(clipToLines('ab '.repeat(150), 1050, 6, 46))
  })
})
