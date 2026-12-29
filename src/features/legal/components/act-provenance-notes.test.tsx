import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { LegalActDetail } from '@/schemas/legal'
import { legalActDetailFixture, legalActDetailV2Fixture } from '../mocks/fixtures/legal-act-detail'
import { ActProvenanceNotes } from './act-provenance-notes'

// The note about demonstration data leads the list in mock mode.
vi.mock('../lib/mock-mode', () => ({ isLegalMockEnabled: () => false }))

const evidence = (signal: string | null) => ({ modifiedByCount: 0, contradictedAbrogations: 0, abrogatedByCount: 0, futureEventCount: 0, signal })
const REPEAL = { from: '2024-12-31', by: { actId: '157567', name: 'OUG nr. 155/2024' } }
const AHEAD = { from: '2999-12-31', by: { actId: '149144', name: 'Legea nr. 100/2024' } }

/** The first note of the open row: where the act's status comes from. */
const sourceNote = (over: Partial<LegalActDetail>): string => {
  render(<ActProvenanceNotes act={{ ...legalActDetailFixture, statusEvidence: evidence(null), repeal: null, ...over }} />)
  fireEvent.click(screen.getByRole('button', { name: /Ce nu vă putem spune/ }))
  return screen.getAllByRole('listitem')[0]?.textContent ?? ''
}

const COURT = 'Un articol declarat neconstituțional poate apărea în continuare ca fiind în vigoare. Verifică separat deciziile Curții.'
const READ = /^Statutul afișat este citit în textele actelor care privesc acest act, nu dedus din legăturile dintre acte\. Poate lipsi totuși o abrogare pe care nu o cunoaștem\. Statutul nu ține cont de deciziile Curții Constituționale\./
const DERIVED = /^Statutul afișat este dedus din legăturile dintre acte și din mențiunile Portalului Legislativ/

describe('where the status shown comes from', () => {
  it.each(['abrogat-partial', 'in-vigoare', 'modificat'] as const)('was read in the texts, for a reviewed act shown as %s', (status) => {
    const note = sourceNote({ status, statusEvidence: evidence('reviewed_text') })
    expect(note).toMatch(READ)
    expect(note).toContain(COURT)
  })

  it('was read in the texts too while the repeal they state is still ahead', () => {
    expect(sourceNote({ status: 'modificat', statusEvidence: evidence('reviewed_text'), repeal: AHEAD })).toMatch(READ)
  })

  it('is the repeal read in the text that orders it, once its day has come', () => {
    expect(sourceNote({ status: 'abrogat', statusEvidence: evidence('reviewed_text'), repeal: REPEAL })).toBe(
      'Abrogarea este citită direct în textul care o dispune, nu dedusă din legăturile dintre acte.',
    )
  })

  it('is the rejection read in the law that rejected the ordinance', () => {
    expect(sourceNote({ status: 'iesit-din-vigoare', statusEvidence: evidence('reviewed_text'), rejectedBy: { actId: '144315', name: 'Legea nr. 117/2001' } })).toBe(
      'Respingerea este citită direct în Legea nr. 117/2001, nu dedusă din legăturile dintre acte.',
    )
  })

  it('is the Portal’s own mark for a repealed act whose repeal no text states', () => {
    expect(sourceNote({ status: 'abrogat' })).toBe('Abrogarea este preluată din mențiunea Portalului Legislativ pentru acest act, nu citită în textul care o dispune.')
  })

  it.each([null, 'necunoscut'] as const)('speaks of no status shown when it is %s, only of the Court’s decisions', (status) => {
    expect(sourceNote({ status, statusEvidence: null })).toBe(`Pagina nu ține cont de deciziile Curții Constituționale. ${COURT}`)
  })

  it.each(['in-vigoare', 'modificat', 'abrogat-partial', 'iesit-din-vigoare'] as const)('stays derived for any other act shown as %s', (status) => {
    const note = sourceNote({ status })
    expect(note).toMatch(DERIVED)
    expect(note).toContain(COURT)
  })
})

describe('the note on the gazette issue', () => {
  const NOTE = 'Nu am putut confirma în ce număr din Monitorul Oficial a apărut acest act.'
  const LINK = { moIssueId: '39441', partCode: 'PI', issueNumber: 14, issueYear: 2015, issueDate: '2015-01-08', pdfUrl: null, proof: 'archive' }
  const notes = (over: Partial<LegalActDetail>): string[] => {
    render(<ActProvenanceNotes act={{ ...legalActDetailFixture, ...over }} />)
    fireEvent.click(screen.getByRole('button', { name: /Ce nu vă putem spune/ }))
    return screen.getAllByRole('listitem').map((note) => note.textContent ?? '')
  }

  it('stands for an act with neither a proven issue nor a listed publication', () => {
    expect(notes({ gazettePublications: [], gazetteLink: null })).toContain(NOTE)
  })

  it('names the Portal as the source when the top states the issue of the Portal’s own line', () => {
    const portalOnly = notes({ ...legalActDetailV2Fixture, gazettePublications: [], gazetteLink: null })
    expect(portalOnly).toContain('Numărul din Monitorul Oficial de mai sus este cel indicat de Portalul Legislativ; arhiva noastră nu îl confirmă.')
    expect(portalOnly).not.toContain(NOTE)
  })

  it('is absent with a proven issue alone', () => {
    expect(notes({ gazettePublications: [], gazetteLink: LINK })).not.toContain(NOTE)
  })

  it('is absent with a listed publication alone', () => {
    expect(notes({ gazetteLink: null })).not.toContain(NOTE)
  })
})
