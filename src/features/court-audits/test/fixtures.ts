import type { AuditPage, AuditReport } from '../api/reports'

export const report: AuditReport = {
  id: 'exemplu-7',
  title: 'Raport de audit la Comuna Exemplu',
  auditType: 'financial',
  isFollowUp: false,
  reportNumber: 'EX-7',
  date: '2024-02-05',
  dateKind: 'report',
  followedReportDate: null,
  followedReportNumber: null,
  auditedBody: 'Comuna Exemplu',
  entityCui: '1000000',
  sourceUrl: 'https://www.curteadeconturi.ro/exemplu',
  documents: [],
}

export function results(items: AuditReport[] = [report], total = items.length, page = 1): AuditPage {
  return { items, page, total, catalogueReadOn: '2025-03-08' }
}
