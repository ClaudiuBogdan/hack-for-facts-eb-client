import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import type { ShownVersion } from '../lib/legal-versions'
import { ActConsolidationBanner } from './act-consolidation-banner'

const consolidation: ShownVersion = {
  documentId: 'f900012',
  versionKind: 'consolidare',
  versionDate: '2026-05-08',
  caveat: 'unofficial_consolidation',
  portalLabelRaw: 'Consolidarea din 08.05.2026',
  portalLabelDate: '2026-05-08',
  sourceUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900012',
}
const NEWER = 'Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.'

/** Form B (owner, 8 December 2026): the notice of a newer version is one sentence in the box that names the version shown. */
describe('ActConsolidationBanner: a newer version on the Portal', () => {
  it('says the sentence in full weight right after the Portal\'s note, before the box\'s own Portal link', () => {
    render(<ActConsolidationBanner version={consolidation} newer={NEWER} />)
    const sentence = screen.getByText(NEWER)
    expect(sentence.tagName).toBe('P')
    expect(sentence).toHaveClass('mt-1', 'font-medium', 'text-foreground')
    const note = sentence.closest('[role="note"]') as HTMLElement
    const paragraphs = Array.from(note.querySelectorAll(':scope > p')).map((p) => p.textContent)
    expect(paragraphs).toEqual([
      'Formă consolidată neoficială, cu caracter informativ.',
      'Portalul Legislativ indică „Consolidarea din 08.05.2026”.',
      NEWER,
      'Forma consolidată pe Portalul Legislativ',
    ])
    // Inside the box no link is added: the box has its Portal link.
    expect(within(note).getAllByRole('link')).toHaveLength(1)
    expect(sentence.closest('.hidden')).toBeNull()
  })

  it('adds nothing without a sentence', () => {
    const without = renderToString(<ActConsolidationBanner version={consolidation} />)
    expect(renderToString(<ActConsolidationBanner version={consolidation} newer={null} />)).toBe(without)
    expect(without).not.toMatch(/Portalul listează/)
  })

  it('is in the server-rendered HTML', () => {
    expect(renderToString(<ActConsolidationBanner version={consolidation} newer={NEWER} />)).toContain(NEWER)
  })
})
