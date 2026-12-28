import { describe, expect, it } from 'vitest'
import { auditTypeLabel, catalogueNotes, courtUrl, documentLabels, reportSummary } from './model'
import { report } from './test/fixtures'

describe('audit report wording', () => {
  it.each([
    ['financial', 'Audit financiar'],
    ['compliance', 'Audit de conformitate'],
    ['performance', 'Audit al performanței'],
    ['other', 'Alt audit'],
  ] as const)('names the %s audit', (auditType, label) => {
    expect(auditTypeLabel(auditType)).toBe(label)
    expect(reportSummary({ ...report, auditType }, 'ro')).toBe(`${label} · raport din 5 februarie 2024 · nr. EX-7`)
  })

  it.each([
    [null, null, ''],
    ['EX-1', null, ' · la raportul nr. EX-1'],
    [null, '2021-12-10', ' · la raportul din 10 decembrie 2021'],
    ['EX-1', '2021-12-10', ' · la raportul nr. EX-1 din 10 decembrie 2021'],
  ])('puts a follow-up’s own date and number before the report it follows (%s, %s)', (followedReportNumber, followedReportDate, followed) => {
    const follow = { ...report, isFollowUp: true, dateKind: 'follow_up', followedReportNumber, followedReportDate } as const
    expect(reportSummary(follow, 'ro')).toBe(`Verificarea măsurilor · verificare din 5 februarie 2024 · nr. EX-7${followed}`)
  })

  it('says of a date that only the catalogue gives that it is one, and on a follow-up whose it is', () => {
    const entry = { ...report, reportNumber: null, dateKind: 'catalogue' } as const
    expect(reportSummary(entry, 'ro')).toBe('Audit financiar · în catalog cu data 5 februarie 2024')
    expect(reportSummary({ ...entry, isFollowUp: true }, 'ro')).toBe('Verificarea măsurilor · în catalog cu data 5 februarie 2024 (data auditului la care se referă verificarea)')
    // The followed report's own date stands behind it: one date once, and never two that disagree without a word.
    expect(reportSummary({ ...entry, isFollowUp: true, followedReportNumber: 'EX-1', followedReportDate: '2024-01-31' }, 'ro')).toBe('Verificarea măsurilor · în catalog cu data 5 februarie 2024 · la raportul nr. EX-1 din 31 ianuarie 2024')
    expect(catalogueNotes('2025-03-08', 'en')).toContain('8 March 2025')
  })

  it('numbers only repeated roles in their original order', () => {
    const labels = documentLabels((['main_report', 'annex', 'follow_up', 'annex', 'summary'] as const).map(role => ({ role, url: report.sourceUrl })))
    expect(labels.map(doc => doc.label)).toEqual(['Raportul', 'Anexă 1', 'Verificarea măsurilor', 'Anexă 2', 'Sinteză'])
  })

  it('links only HTTPS pages on the Court’s site', () => {
    expect(courtUrl(report.sourceUrl)).toBe(report.sourceUrl)
    expect(courtUrl('https://curteadeconturi.ro/exemplu')).toBe('https://curteadeconturi.ro/exemplu')
    for (const url of ['invalid', 'javascript:void(0)', 'http://curteadeconturi.ro', 'https://curteadeconturi.ro.example.org', 'https://curteadeconturi.ro@example.org']) {
      expect(courtUrl(url)).toBeNull()
    }
  })
})
