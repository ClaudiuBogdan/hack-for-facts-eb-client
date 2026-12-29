import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { LegalActDetail } from '@/schemas/legal'
import { legalActDetailFixture, legalActDetailRichFixture, legalActDetailV2Fixture } from '../mocks/fixtures/legal-act-detail'
import { ActDetailHeader } from './act-detail-header'
import { ActProvenanceNotes } from './act-provenance-notes'
import { ActWarnings } from './act-warnings'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, className }: { readonly children: ReactNode; readonly to: string; readonly params?: { readonly actId: string }; readonly className?: string }) => (
    <a href={params ? to.replace('$actId', params.actId) : to} className={className}>
      {children}
    </a>
  ),
}))

const CODE = { from: '2026-08-25', by: { actId: '2861289', name: 'Legea nr. 169/2026' } }
const repealed = (actId: string, repeal: LegalActDetail['repeal'] = CODE) => ({ actId, status: 'abrogat' as const, repeal })
const noteOf = (over: Partial<LegalActDetail>) => {
  render(<ActDetailHeader act={{ ...legalActDetailFixture, ...over }} />)
  return screen.queryByRole('note')
}

describe('the repeal at the head of the act’s page', () => {
  it.each([
    ['50717', /Certificatele de urbanism emise înainte își păstrează valabilitatea/],
    ['158578', /Documentațiile de urbanism și de amenajare a teritoriului începute înainte rămân, ca regulă/],
  ])('says since when and by which law act %s is repealed, links the law here, and says what the old law still governs', (actId, stillGoverns) => {
    const note = noteOf(repealed(actId))
    expect(note).toHaveTextContent('Din August 25, 2026, prin Legea nr. 169/2026.')
    expect(note).toHaveTextContent(stillGoverns)
    const law = screen.getByRole('link', { name: 'Legea nr. 169/2026' })
    expect(law).toHaveAttribute('href', '/legislation/acts/2861289')
    expect(law).toHaveClass('whitespace-nowrap')
  })

  it('says it for any act whose repeal a text states, with nothing more', () => {
    expect(noteOf(repealed('95251', { from: '2024-12-31', by: { actId: '157567', name: 'OUG nr. 155/2024' } }))?.textContent).toBe('Din December 31, 2024, prin OUG nr. 155/2024.')
  })

  it('gives the day alone when the repealing act is not public', () => {
    expect(noteOf(repealed('95251', { from: '2024-12-31', by: null }))?.textContent).toBe('Din December 31, 2024.')
  })

  it('says a repeal still ahead beside the status the act keeps until then', () => {
    expect(noteOf({ actId: '43107', status: 'modificat', repeal: { from: '2999-12-31', by: { actId: '149144', name: 'Legea nr. 100/2024' } } })?.textContent).toBe('Se abrogă din December 31, 2999, prin Legea nr. 100/2024.')
    expect(screen.getByText('Modificat')).toBeInTheDocument()
  })

  it('says of an ordinance that Parliament rejected it, by which law, and never that it was repealed', () => {
    const note = noteOf({ actId: '97858', status: 'iesit-din-vigoare', repeal: null, rejectedBy: { actId: '144315', name: 'Legea nr. 117/2001' } })
    expect(note?.textContent).toBe('Respinsă prin Legea nr. 117/2001.')
    expect(screen.getByRole('link', { name: 'Legea nr. 117/2001' })).toHaveAttribute('href', '/legislation/acts/144315')
    expect(screen.getByText('Ieșit din vigoare')).toBeInTheDocument()
    expect(screen.queryByText(/abrogat/i)).not.toBeInTheDocument()
  })

  it('says nothing when no text states a repeal', () => {
    expect(noteOf({ actId: '147778', status: 'abrogat', repeal: null })).toBeNull()
    expect(noteOf({ actId: '147778', status: 'abrogat' })).toBeNull()
  })

  it('leaves nothing on the page that calls a stated status a derived one', () => {
    const { rerender } = render(<ActDetailHeader act={{ ...legalActDetailV2Fixture, bridgedFields: ['links', 'summary'] }} />)
    expect(screen.queryByText(/^Starea, legăturile/)).not.toBeInTheDocument()
    expect(screen.getByText('Legăturile și rezumatul provin din corpusul anterior.')).toBeInTheDocument()

    rerender(<ActWarnings act={{ ...legalActDetailRichFixture, ...repealed('50717') }} />)
    expect(screen.queryByText(/Sursele nu sunt de acord/)).not.toBeInTheDocument()
    rerender(<ActWarnings act={legalActDetailRichFixture} />)
    expect(screen.getByText(/Sursele nu sunt de acord/)).toBeInTheDocument()

    rerender(<ActProvenanceNotes act={{ ...legalActDetailFixture, ...repealed('50717') }} />)
    fireEvent.click(screen.getByRole('button', { name: /Ce nu vă putem spune/ }))
    expect(screen.queryByText(/^Statutul afișat este dedus/)).not.toBeInTheDocument()
    expect(screen.getByText('Abrogarea este citită direct în Legea nr. 169/2026, art. 576 alin. (3) lit. b), nu dedusă din legăturile dintre acte.')).toBeInTheDocument()
    rerender(<ActProvenanceNotes act={{ ...legalActDetailFixture, ...repealed('95251', { from: '2024-12-31', by: null }) }} />)
    expect(screen.getByText('Abrogarea este citită direct în textul care o dispune, nu dedusă din legăturile dintre acte.')).toBeInTheDocument()
  })
})
