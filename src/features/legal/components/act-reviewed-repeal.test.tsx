import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { legalActDetailFixture, legalActDetailRichFixture, legalActDetailV2Fixture } from '../mocks/fixtures/legal-act-detail'
import { ActDetailHeader } from './act-detail-header'
import { ActProvenanceNotes } from './act-provenance-notes'
import { ActWarnings } from './act-warnings'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params }: { readonly children: ReactNode; readonly to: string; readonly params?: { readonly actId: string } }) => (
    <a href={params ? to.replace('$actId', params.actId) : to}>{children}</a>
  ),
}))

const noteOf = (actId: string) => {
  render(<ActDetailHeader act={{ ...legalActDetailFixture, actId, status: 'abrogat' }} />)
  return screen.queryByRole('note')
}

describe('a repeal reviewed by hand', () => {
  it.each([
    ['50717', /Certificatele de urbanism emise înainte își păstrează valabilitatea/],
    ['158578', /Documentațiile de urbanism și de amenajare a teritoriului începute înainte rămân, ca regulă/],
  ])('names the law that repealed act %s beside its status, links its page here, and says what the old law still governs', (actId, stillGoverns) => {
    const note = noteOf(actId)
    expect(note).toHaveTextContent('Abrogată prin Legea nr. 169/2026, în vigoare la 15 zile de la publicarea din August 10, 2026.')
    expect(note).toHaveTextContent(stillGoverns)
    expect(screen.getByRole('link', { name: 'Legea nr. 169/2026' })).toHaveAttribute('href', '/legislation/acts/2861289')
    // No source states the day it takes effect (the legislation session): none is printed.
    expect(note).not.toHaveTextContent(/August 2[56]/)
  })

  it('leaves nothing on the page that still speaks of the served status', () => {
    const { rerender } = render(<ActDetailHeader act={{ ...legalActDetailV2Fixture, actId: '50717', status: 'abrogat' }} />)
    expect(screen.queryByText(/^Starea, legăturile/)).not.toBeInTheDocument()
    expect(screen.getByText('Legăturile și rezumatul provin din corpusul anterior.')).toBeInTheDocument()

    rerender(<ActWarnings act={{ ...legalActDetailRichFixture, actId: '50717', status: 'abrogat' }} />)
    expect(screen.queryByText(/Sursele nu sunt de acord/)).not.toBeInTheDocument()
    rerender(<ActWarnings act={legalActDetailRichFixture} />)
    expect(screen.getByText(/Sursele nu sunt de acord/)).toBeInTheDocument()

    rerender(<ActProvenanceNotes act={{ ...legalActDetailFixture, actId: '50717', status: 'abrogat' }} />)
    fireEvent.click(screen.getByRole('button', { name: /Ce nu vă putem spune/ }))
    expect(screen.queryByText(/^Statutul afișat este dedus/)).not.toBeInTheDocument()
    expect(screen.getByText('Abrogarea este citită direct în Legea nr. 169/2026, art. 576 alin. (3) lit. b), nu dedusă din legăturile dintre acte.')).toBeInTheDocument()
  })

  it('says nothing on any other act', () => {
    expect(noteOf('103524')).toBeNull()
  })
})
