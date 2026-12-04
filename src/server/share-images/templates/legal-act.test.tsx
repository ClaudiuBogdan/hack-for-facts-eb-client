import { describe, expect, it } from 'vitest'
import { citationFit, LEGAL_ACT_DEFAULT_LAYOUT } from './legal-act'
import { contentWidth, extraBoldWidth } from './parts'

/** The citation is the card's title: never shrunk past reading on a phone (legislation-plan.md §4.2). */
describe('citationFit', () => {
  it('keeps a numbered citation whole on one line at the size asked', () => {
    expect(citationFit('Legea nr. 286/2009', 68)).toEqual({ text: 'Legea nr. 286/2009', size: 68, lines: 1 })
  })

  it('sets a long citation on two lines no smaller than 44px, cut at a word when it runs past them', () => {
    const long = 'REGULAMENT privind organizarea și funcționarea Consiliului Național pentru Combaterea Discriminării și a comisiilor sale'
    const fit = citationFit(long, 68)
    expect(fit.lines).toBe(2)
    expect(fit.size).toBeGreaterThanOrEqual(44)
    expect(fit.text.endsWith('…')).toBe(true)
    expect(long.startsWith(fit.text.slice(0, -1).replace(/[,;:]$/u, ''))).toBe(true)
  })

  it('never lets a single-line citation run past the panel', () => {
    for (const text of ['Ordonanța de urgență nr. 1234/2026', 'Doc nr. 251408', 'Hotărârea nr. 1705/2006']) {
      const fit = citationFit(text, 68)
      if (fit.lines === 1) expect(extraBoldWidth(fit.text, fit.size, -1.4)).toBeLessThanOrEqual(contentWidth())
    }
  })
})

/** The owner's choice (4 Dec 2026, from the contact sheet): layout A, the act's own subject; with no subject, the AI summary. */
describe('the layout the image draws', () => {
  it('is A, the subject', () => {
    expect(LEGAL_ACT_DEFAULT_LAYOUT).toBe('subject')
  })
})

