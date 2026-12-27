import { describe, expect, it } from 'vitest'
import { legalActDetailFixture } from '../mocks/fixtures/legal-act-detail'
import { headPublication, portalAddress, readMastheadPublication, webAddress } from './act-facts'

describe('readMastheadPublication — the Portal’s own publication line', () => {
  it('reads the issue and the day of the plain writing', () => {
    expect(readMastheadPublication('MONITORUL OFICIAL nr. 1020 din 21 decembrie 2006')).toEqual({ issueNumber: 1020, issueDate: '2006-12-21' })
    expect(readMastheadPublication('MONITORUL OFICIAL nr. 5 din 7 ianuarie 2020')).toEqual({ issueNumber: 5, issueDate: '2020-01-07' })
    // a thousands point is the number's, not a decimal
    expect(readMastheadPublication('MONITORUL OFICIAL nr. 1.129 din 30 noiembrie 2004')).toEqual({ issueNumber: 1129, issueDate: '2004-11-30' })
    // the same masthead in capitals (several thousand originals write „NR.", the legislation session's count)
    expect(readMastheadPublication('MONITORUL OFICIAL NR. 1020 din 21 DECEMBRIE 2006')).toEqual({ issueNumber: 1020, issueDate: '2006-12-21' })
    expect(readMastheadPublication('MONITORUL OFICIAL nr. 1 din 29 februarie 2024')).toEqual({ issueNumber: 1, issueDate: '2024-02-29' })
  })

  it('reads nothing else', () => {
    // „www.scj.ro" stands where some originals have no masthead: it is none
    for (const raw of [null, '', 'www.scj.ro', 'M.Of. 67/1996', 'MONITORUL OFICIAL nr. 67 din 3 aprilie', 'MONITORUL OFICIAL nr. 67 din 3 brumărel 1996', 'MONITORUL OFICIAL nr. 67 din 32 mai 1996', 'MONITORUL OFICIAL nr. 1 din 29 februarie 2023', 'MONITORUL OFICIAL nr. 1 din 31 aprilie 2023', 'MONITORUL OFICIAL nr. 67, Partea I, din 3 aprilie 1996']) {
      expect(readMastheadPublication(raw)).toBeNull()
    }
  })
})

describe('webAddress — only a whole web address is a link', () => {
  it('keeps http(s) addresses with a host', () => {
    expect(webAddress(' https://legislatie.just.ro/Public/DetaliiDocumentAfis/178667 ')).toBe('https://legislatie.just.ro/Public/DetaliiDocumentAfis/178667')
    expect(webAddress('http://monitoruloficial.ro/x.html')).toBe('http://monitoruloficial.ro/x.html')
  })

  it('refuses the rest', () => {
    for (const url of [null, '', 'javascript:alert(1)', '/legislation', 'https://', 'https:/monitoruloficial.ro/x.html', 'ftp://example.ro/x']) {
      expect(webAddress(url)).toBeNull()
    }
  })
})

describe('portalAddress — only the official Portal is the place to verify (Codex, warnings round 1)', () => {
  it('keeps a Portal page', () => {
    expect(portalAddress('https://legislatie.just.ro/Public/DetaliiDocument/300000')).toBe('https://legislatie.just.ro/Public/DetaliiDocument/300000')
    expect(portalAddress('http://legislatie.just.ro/Public/DetaliiDocumentAfis/1')).toBe('http://legislatie.just.ro/Public/DetaliiDocumentAfis/1')
  })

  it('refuses our own pages, another host, a look-alike host and anything not a whole address', () => {
    expect(portalAddress('/legislation/acts/42')).toBeNull()
    expect(portalAddress('https://transparenta.eu/legislation/acts/42')).toBeNull()
    expect(portalAddress('https://legislatie.just.ro.example.com/x')).toBeNull()
    expect(portalAddress('javascript:alert(1)')).toBeNull()
    expect(portalAddress(null)).toBeNull()
  })
})

describe('headPublication — one issue for the head, the description and the picture', () => {
  const proven = { moIssueId: '348', partCode: 'PI', issueNumber: 348, issueYear: 2020, issueDate: '2020-01-09', pdfUrl: null, proof: 'archive' }

  it('states the proven issue, whatever else is listed', () => {
    expect(headPublication(legalActDetailFixture)).toMatchObject({ issueNumber: 5, issueDate: '2020-01-07' })
    expect(headPublication({ ...legalActDetailFixture, gazetteLink: proven })).toEqual({ issueNumber: 348, partCode: 'PI', issueDate: '2020-01-09', pdfUrl: null, basis: 'gazette-match' })
    const probable = legalActDetailFixture.gazettePublications.map((publication) => ({ ...publication, resolution: 'cluster' }))
    expect(headPublication({ ...legalActDetailFixture, gazettePublications: probable })).toBeNull()
    expect(headPublication({ ...legalActDetailFixture, gazettePublications: probable, gazetteLink: proven })?.issueNumber).toBe(348)
  })

  it('says what names the issue: the gazette, or the Portal\'s line alone', () => {
    const alone = { ...legalActDetailFixture, gazettePublications: [] }
    expect(headPublication({ ...alone, gazetteLink: proven })?.basis).toBe('gazette-match')
    expect(headPublication({ ...alone, gazetteLink: { ...proven, proof: 'portal_line' } })?.basis).toBe('portal-masthead')
  })

  it('names no other issue where the proven one has no number', () => {
    expect(headPublication({ ...legalActDetailFixture, gazetteLink: { ...proven, issueNumber: null } })).toBeNull()
  })
})
