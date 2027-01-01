import { describe, expect, it } from 'vitest'
import { bodyOf, courtUrl, dateNote, fileLabels, followedReport, formatDay, kindName, kindOf, reportCount } from './model'
import { canSearch } from './search'
import { report } from './test/fixtures'

const followUp = { ...report, isFollowUp: true, dateKind: 'follow_up' } as const

describe('audit report wording', () => {
  it('names the kind: a first audit by its type, a follow-up as one whatever it follows', () => {
    const names = (['financial', 'compliance', 'performance', 'other'] as const).map(auditType => kindName(kindOf({ ...report, auditType })))
    expect(names).toEqual(['Audit financiar', 'Audit de conformitate', 'Audit al performanței', 'Alt audit'])
    expect(kindName(kindOf({ ...followUp, auditType: 'compliance' }))).toBe('Verificarea măsurilor')
  })

  it('says which report a follow-up checks, by its date, else its number', () => {
    expect(followedReport(report, 'ro')).toBeNull()
    expect(followedReport(followUp, 'ro')).toBeNull()
    expect(followedReport({ ...followUp, followedReportNumber: 'EX-1' }, 'ro')).toBe('după raportul nr. EX-1')
    expect(followedReport({ ...followUp, followedReportNumber: 'EX-1', followedReportDate: '2021-12-10' }, 'ro')).toBe('după raportul din 10 dec. 2021')
  })

  it('says of a date that only the catalogue gives that it is one, and on a follow-up whose it is', () => {
    expect(dateNote(report)).toBe('nr. EX-7')
    expect(dateNote({ ...report, reportNumber: '. 12279' })).toBe('nr. 12279')
    expect(dateNote({ ...report, reportNumber: null })).toBe('')
    expect(dateNote({ ...report, dateKind: 'catalogue' })).toBe('nr. EX-7 · dată din catalog')
    expect(dateNote({ ...followUp, dateKind: 'catalogue', reportNumber: null })).toBe('data auditului verificat')
    // The followed report's own date is said beside it: never two dates of one report that disagree.
    expect(dateNote({ ...followUp, dateKind: 'catalogue', reportNumber: null, followedReportDate: '2024-01-31' })).toBe('dată din catalog')
    expect(formatDay('2025-03-08', 'en', 'long')).toBe('8 March 2025')
  })

  it.each([
    ['COMUNA LUNCA', 'UATC Lunca', 'Comuna Lunca', null],
    ['JUDETUL VALCEA', 'U.A.T.J. Vâlcea', 'Judetul Valcea', null],
    ['JUDETUL IASI', 'UATM Iași', 'Judetul Iasi', 'UATM Iași'],
    ['MUNICIPIUL BUCURESTI', 'UAT Sector 1', 'Municipiul Bucuresti', 'UAT Sector 1'],
    ['SC APA SA', 'SC APA BUCUREȘTI SA', 'SC Apa SA', 'SC APA BUCUREȘTI SA'],
    ['MUNICIPIUL BUCURESTI', 'UATM București', 'Municipiul Bucuresti', null],
    ['SECTORUL1 AL MUNICIPIULUI BUCURESTI', 'UAT Sector 1', 'Sectorul1 al Municipiului Bucuresti', null],
    ['ORAS VINJU MARE', 'UATO Vânju Mare', 'Oras Vinju Mare', 'UATO Vânju Mare'],
    [null, 'SC EXEMPLU SA', 'SC EXEMPLU SA', null],
    [null, null, report.title, null],
  ])('names the body as the register does (%s), with the Court’s label where it says another name', (entityName, auditedBody, name, label) => {
    expect(bodyOf({ ...report, entityName, auditedBody }, 'ro')).toEqual({ name, label })
  })

  it('gives the title where the Court’s page cuts the name at a comma', () => {
    const name = (auditedBody: string, title: string) => bodyOf({ ...report, entityName: null, auditedBody, title }, 'ro').name
    expect(name('Familiei', 'Raport, nr. 7/05.02.2024, Ministerul Exemplu, Familiei, Tineretului')).toBe('Raport, nr. 7/05.02.2024, Ministerul Exemplu, Familiei, Tineretului')
    expect(name('Grădinița nr. 1', 'Raport, nr. 7/05.02.2024, Grădinița nr. 1, Ilfov')).toBe('Grădinița nr. 1')
  })

  it('names files apart, and the only one the report', () => {
    const labels = (roles: readonly ('main_report' | 'follow_up' | 'annex' | 'summary')[]) =>
      fileLabels({ ...report, documents: roles.map(role => ({ role, url: `${report.sourceUrl}/f.pdf` })) }).map(({ name }) => name)
    expect(labels(['main_report', 'annex', 'follow_up', 'annex', 'summary'])).toEqual(['Raport', 'Anexă 1', 'Verificare', 'Anexă 2', 'Sinteză'])
    expect(labels(['follow_up'])).toEqual(['Raport'])
    const [pdf, page] = fileLabels({ ...report, documents: ['a.PDF', 'b.docx'].map(file => ({ role: 'annex', url: `${report.sourceUrl}/${file}` })) })
    expect([pdf.isPdf, page.isPdf]).toEqual([true, false])
  })

  it('links only HTTPS pages on the Court’s site', () => {
    expect(courtUrl(report.sourceUrl)).toBe(report.sourceUrl)
    expect(courtUrl('https://curteadeconturi.ro/exemplu')).toBe('https://curteadeconturi.ro/exemplu')
    for (const url of ['invalid', 'javascript:void(0)', 'http://curteadeconturi.ro', 'https://curteadeconturi.ro.example.org', 'https://curteadeconturi.ro@example.org']) {
      expect(courtUrl(url)).toBeNull()
      expect(fileLabels({ ...report, documents: [{ role: 'annex', url }] })).toEqual([])
    }
  })

  it('counts in Romanian, and searches from two letters or digits on', () => {
    expect([1, 7, 43].map(reportCount)).toEqual(['1 raport', '7 rapoarte', '43 de rapoarte'])
    for (const text of [undefined, '', 'ș', '%%', '™', 'de B', 'B B', 'a 1']) expect(canSearch(text)).toBe(false)
    for (const text of ['Șc', '24', 'de la', 'S.C.', 'B 1']) expect(canSearch(text)).toBe(true)
  })
})
