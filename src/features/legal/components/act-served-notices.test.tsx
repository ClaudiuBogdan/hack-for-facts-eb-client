import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import type { LegalActNotice } from '@/schemas/legal'
import { LEGAL_ACT_NEWER_VERSION_NOTICE } from '../mocks/fixtures/legal-act-detail'
import { ActServedNotices } from './act-served-notices'

const newer = (over: Partial<LegalActNotice> = {}): LegalActNotice => ({ ...LEGAL_ACT_NEWER_VERSION_NOTICE, ...over })
const DEFAULT_SENTENCE = 'Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.'
const CHOSEN_SENTENCE = 'Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată Consolidarea din 08.08.2026.'
const LINK = 'Verifică pe Portalul Legislativ (legislatie.just.ro)'

/** Form A, B's fallback (spec 2026-12-08): a notice not said inside the consolidation box is a warning of its own. */
describe('ActServedNotices', () => {
  it('says each notice as a warning in the box\'s rule and type, the sentence in full weight, then the act\'s Portal page', () => {
    render(<ActServedNotices notices={[newer()]} chosenVersion={false} />)
    const note = screen.getByRole('note')
    expect(note).toHaveClass('border-l-2', 'border-status-partial-fg', 'pl-4', 'text-sm', 'leading-6')
    const sentence = within(note).getByText(DEFAULT_SENTENCE)
    expect(sentence).toHaveClass('font-medium', 'text-foreground')
    const link = within(note).getByRole('link', { name: LINK })
    expect(link).toHaveAttribute('href', 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('says the chosen version\'s sentence, never the count', () => {
    render(<ActServedNotices notices={[newer()]} chosenVersion />)
    expect(screen.getByRole('note')).toHaveTextContent(CHOSEN_SENTENCE)
    expect(screen.getByRole('note')).not.toHaveTextContent(/versiuni mai noi/)
  })

  it.each([
    ['another site', 'https://example.org/Public/DetaliiDocumentAfis/234679'],
    ['an API address on the Portal\'s host', 'https://legislatie.just.ro/api/acts/234679'],
    ['a JSON answer on the Portal\'s host', 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679.json'],
    ['a REST path on the Portal\'s host', 'https://legislatie.just.ro/rest/acts/234679'],
    ['none', null],
  ])('says the sentence with no link for %s', (_case, portalUrl) => {
    render(<ActServedNotices notices={[newer({ portalUrl })]} chosenVersion={false} />)
    expect(screen.getByRole('note')).toHaveTextContent(DEFAULT_SENTENCE)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows two notices of the same kind once each, in the order served', () => {
    render(<ActServedNotices notices={[newer({ newestListedLabel: 'Consolidarea din 01.07.2026' }), newer()]} chosenVersion={false} />)
    const notes = screen.getAllByRole('note')
    expect(notes).toHaveLength(2)
    expect(notes[0]).toHaveTextContent('ultima: Consolidarea din 01.07.2026.')
    expect(notes[1]).toHaveTextContent('ultima: Consolidarea din 08.08.2026.')
  })

  it('says the other kinds, and a kind it does not know, in their own words', () => {
    const plain = { portalUrl: null, pageId: null, documentId: null, newestListedDate: null, newestListedLabel: null, newerVersions: null }
    render(
      <ActServedNotices
        notices={[{ kind: 'text_may_differ', ...plain }, { kind: 'annex_not_served', ...plain }, { kind: 'a_kind_not_known_yet', ...plain }]}
        chosenVersion={false}
      />,
    )
    expect(screen.getAllByRole('note').map((note) => note.textContent)).toEqual([
      'Textul de aici poate diferi de cel de pe Portalul Legislativ.',
      'Unele anexe ale actului nu sunt afișate aici.',
      'Textul de aici poate să nu fie complet sau la zi.',
    ])
  })

  it('renders nothing without notices', () => {
    const { container } = render(<ActServedNotices notices={[]} chosenVersion={false} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('is in the server-rendered HTML, link included', () => {
    const html = renderToString(<ActServedNotices notices={[newer()]} chosenVersion={false} />)
    expect(html).toContain(DEFAULT_SENTENCE)
    expect(html).toContain('href="https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679"')
  })
})
