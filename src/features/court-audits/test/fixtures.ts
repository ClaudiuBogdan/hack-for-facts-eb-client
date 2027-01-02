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
  county: 'Caras-Severin',
  entityCui: '1000000',
  entityName: 'COMUNA EXEMPLU',
  sourceUrl: 'https://www.curteadeconturi.ro/exemplu',
  documents: [],
}

export function results(items: AuditReport[] = [report], total = items.length, page = 1): AuditPage {
  const counts = { all: total, financial: total, compliance: 0, performance: 0, other: 0, followUp: 0 }
  return { items, page, total, counts, catalogueReadOn: '2025-03-08' }
}
