import { render, screen } from '@/test/test-utils'
import { describe, expect, it } from 'vitest'
import type { ShownVersion } from '../lib/legal-versions'
import { legalActDetailV2Fixture } from '../mocks/fixtures/legal-act-detail'
import { ActDefaultNotices } from './act-default-notices'

/**
 * The date in the notices about the default text is the page's one date for a version (`shownVersionDate`): the
 * Portal's for a consolidation, else its own, else its listed version's. The same date the box, the bar and the
 * versions' order use.
 */
const listed = legalActDetailV2Fixture.documents[0]
if (listed === undefined) throw new Error('the legal_v2 fixture lost its versions')

const shown = (over: Partial<ShownVersion>): ShownVersion => ({
  documentId: 'f1',
  versionKind: 'consolidare',
  versionDate: null,
  caveat: null,
  portalLabelRaw: null,
  portalLabelDate: null,
  sourceUrl: null,
  ...over,
})
/** An act that lists the shown version `f1` with the given dates. */
const actListing = (dates: { readonly versionDate: string | null; readonly firstPublicationDate: string | null }) => ({
  ...legalActDetailV2Fixture,
  documents: [{ ...listed, documentId: 'f1', versionKind: 'consolidare', portalLabelDate: null, ...dates }],
})
const undated = actListing({ versionDate: null, firstPublicationDate: null })

describe('ActDefaultNotices: the shown version\'s date', () => {
  it('names a consolidation by the Portal\'s date', () => {
    render(<ActDefaultNotices act={undated} shown={shown({ portalLabelDate: '2023-11-30', versionDate: '2025-02-01' })} notCurrentDefault />)
    const sentence = screen.getByText(/Afișăm versiunea din/)
    expect(sentence).toHaveTextContent(/2023/)
    expect(sentence).not.toHaveTextContent(/2025/)
  })

  it('falls back to the version\'s own date when the Portal gives none, instead of dropping the date', () => {
    render(<ActDefaultNotices act={undated} shown={shown({ versionDate: '2025-02-01' })} notCurrentDefault />)
    expect(screen.getByText(/Afișăm versiunea din/)).toHaveTextContent(/2025/)
  })

  it('names no date only when there is none at all', () => {
    render(<ActDefaultNotices act={undated} shown={shown({})} notCurrentDefault />)
    expect(screen.queryByText(/Afișăm versiunea din/)).not.toBeInTheDocument()
    expect(screen.getByText(/Afișăm cea mai recentă versiune cu text/)).toBeInTheDocument()
  })

  it('does not call a version undated when the Portal dates it, or when its listed version has a date', () => {
    const { unmount } = render(<ActDefaultNotices act={undated} shown={shown({ portalLabelDate: '2023-11-30' })} notCurrentDefault={false} onlyReadableDefault />)
    expect(screen.queryByText(/Data acestei versiuni nu este cunoscută/)).not.toBeInTheDocument()
    expect(screen.getByText(/Nu putem stabili versiunea curentă a actului/)).toBeInTheDocument()
    unmount()
    render(
      <ActDefaultNotices
        act={actListing({ versionDate: null, firstPublicationDate: '2001-03-01' })}
        shown={shown({ versionKind: 'original' })}
        notCurrentDefault={false}
        onlyReadableDefault
      />,
    )
    expect(screen.queryByText(/Data acestei versiuni nu este cunoscută/)).not.toBeInTheDocument()
  })

  it('says the date is unknown when no date is known', () => {
    render(<ActDefaultNotices act={undated} shown={shown({ versionKind: 'original' })} notCurrentDefault={false} onlyReadableDefault />)
    expect(screen.getByText(/Data acestei versiuni nu este cunoscută/)).toBeInTheDocument()
  })
})

/**
 * The act-page warning when newer versions exist that we cannot show (contract B, legislation-prod and root,
 * 29 November 2026; owner: "public with warnings"): how many, and where to read the newest, on the Portal.
 */
describe('ActDefaultNotices: newer versions we cannot show', () => {
  const PORTAL_NEWEST = 'https://legislatie.just.ro/Public/DetaliiDocument/300000'
  const PORTAL_SHOWN = 'https://legislatie.just.ro/Public/DetaliiDocument/100000'
  const withNewer = (over: Record<string, unknown> = {}) => ({
    ...legalActDetailV2Fixture,
    defaultBasis: 'latest_not_available',
    newerNotAvailable: 3,
    latestDocumentId: 'f9',
    documents: [
      { ...listed, documentId: 'f1', versionKind: 'consolidare', sourceUrl: PORTAL_SHOWN },
      { ...listed, documentId: 'f9', versionKind: 'consolidare', readable: false, sourceUrl: PORTAL_NEWEST },
    ],
    ...over,
  })

  it('says how many versions of the same date or newer have no text here', () => {
    render(<ActDefaultNotices act={withNewer()} shown={shown({ versionDate: '2025-02-01' })} notCurrentDefault />)
    expect(screen.getByRole('note')).toHaveTextContent('3 versiuni de la aceeași dată sau mai noi nu au încă text aici.')
  })

  it.each([
    [19, '19 versiuni de la aceeași dată sau mai noi nu au încă text aici.'],
    [20, '20 de versiuni de la aceeași dată sau mai noi nu au încă text aici.'],
  ])('says %i in its Romanian form', (count, sentence) => {
    render(<ActDefaultNotices act={withNewer({ newerNotAvailable: count })} shown={shown({ versionDate: '2025-02-01' })} notCurrentDefault />)
    expect(screen.getByRole('note')).toHaveTextContent(sentence)
  })

  it('links the newest version on the Portal, the place to read it', () => {
    render(<ActDefaultNotices act={withNewer()} shown={shown({ versionDate: '2025-02-01', sourceUrl: PORTAL_SHOWN })} notCurrentDefault />)
    const link = screen.getByRole('link', { name: /Versiunea cea mai nouă pe Portalul Legislativ/ })
    expect(link).toHaveAttribute('href', PORTAL_NEWEST)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it("falls back to the shown version's Portal page when the newest has none, without calling it shown", () => {
    const act = withNewer({ documents: [{ ...listed, documentId: 'f1', versionKind: 'consolidare', sourceUrl: PORTAL_SHOWN }] })
    render(<ActDefaultNotices act={act} shown={shown({ versionDate: '2025-02-01', sourceUrl: PORTAL_SHOWN })} notCurrentDefault />)
    // Neutral: the shown version's render may have failed (Codex, warnings round 1).
    expect(screen.getByRole('link', { name: /^Pe Portalul Legislativ/ })).toHaveAttribute('href', PORTAL_SHOWN)
  })

  it('never links our own page or another host as the place to verify (Codex, warnings round 1)', () => {
    const act = withNewer({ documents: [{ ...listed, documentId: 'f9', readable: false, sourceUrl: 'https://transparenta.eu/legislation/acts/42' }] })
    render(<ActDefaultNotices act={act} shown={shown({ versionDate: '2025-02-01', sourceUrl: '/legislation/acts/42' })} notCurrentDefault />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('links an inferred newest form when it is the only one (Codex, warnings round 2)', () => {
    const act = withNewer({ latestDocumentId: null })
    render(<ActDefaultNotices act={act} shown={shown({ versionDate: '2025-02-01', sourceUrl: PORTAL_SHOWN })} notCurrentDefault />)
    expect(screen.getByRole('link', { name: /Versiunea cea mai nouă/ })).toHaveAttribute('href', PORTAL_NEWEST)
  })

  it('names and links no newest form on a same-day tie, and says the sentence without it (Codex, warnings round 2)', () => {
    const tie = { ...listed, versionKind: 'consolidare', readable: false, versionDate: '2026-01-01', portalLabelDate: '2026-01-01', firstPublicationDate: null }
    const act = withNewer({
      latestDocumentId: null,
      documents: [
        { ...listed, documentId: 'f1', versionKind: 'consolidare', sourceUrl: PORTAL_SHOWN },
        { ...tie, documentId: 'f8', sourceUrl: 'https://legislatie.just.ro/Public/DetaliiDocument/300008' },
        { ...tie, documentId: 'f9', sourceUrl: PORTAL_NEWEST },
      ],
    })
    render(<ActDefaultNotices act={act} shown={shown({ versionDate: '2025-02-01', sourceUrl: PORTAL_SHOWN })} notCurrentDefault />)
    expect(screen.queryByRole('link', { name: /Versiunea cea mai nouă/ })).not.toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(/^Cea mai recentă versiune a actului nu are încă text disponibil\./)
  })

  it('links nothing that is not a whole web address', () => {
    const act = withNewer({ documents: [{ ...listed, documentId: 'f9', readable: false, sourceUrl: 'javascript:alert(1)' }] })
    render(<ActDefaultNotices act={act} shown={shown({ versionDate: '2025-02-01' })} notCurrentDefault />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('says one version in the singular', () => {
    render(<ActDefaultNotices act={withNewer({ newerNotAvailable: 1 })} shown={shown({ versionDate: '2025-02-01' })} notCurrentDefault />)
    expect(screen.getByRole('note')).toHaveTextContent('O versiune de la aceeași dată sau mai nouă nu are încă text aici.')
  })
})
