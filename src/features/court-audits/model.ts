import { t } from '@lingui/core/macro'
import type { SupportedLocale } from '@/lib/i18n'
import type { AuditReport } from './api/reports'

function day(value: string, locale: SupportedLocale) {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(value))
}

export function auditTypeLabel(type: AuditReport['auditType']) {
  switch (type) {
    case 'financial': return t`Audit financiar`
    case 'compliance': return t`Audit de conformitate`
    case 'performance': return t`Audit al performanței`
    case 'other': return t`Alt audit`
  }
}

/** The date with what it is: the report's, the follow-up's, or one that only the catalogue gives. */
function reportDate(report: AuditReport, locale: SupportedLocale) {
  const date = day(report.date, locale)
  if (report.dateKind === 'report') return t`raport din ${date}`
  if (report.dateKind === 'follow_up') return t`verificare din ${date}`
  // On a follow-up it is the date of the audit it follows; where that report's own date is said too, once is enough.
  return report.isFollowUp && !report.followedReportDate
    ? t`în catalog cu data ${date} (data auditului la care se referă verificarea)`
    : t`în catalog cu data ${date}`
}

function followedReport({ followedReportNumber: number, followedReportDate }: AuditReport, locale: SupportedLocale) {
  const date = followedReportDate && day(followedReportDate, locale)
  if (number && date) return t`la raportul nr. ${number} din ${date}`
  if (number) return t`la raportul nr. ${number}`
  return date ? t`la raportul din ${date}` : null
}

/** What the report is, its own date and number, and for a follow-up the report whose measures it checks. */
export function reportSummary(report: AuditReport, locale: SupportedLocale) {
  const number = report.reportNumber
  return [
    report.isFollowUp ? t`Verificarea măsurilor` : auditTypeLabel(report.auditType),
    reportDate(report, locale),
    number && t`nr. ${number}`,
    report.isFollowUp && followedReport(report, locale),
  ].filter(Boolean).join(' · ')
}

export function catalogueNotes(readOn: string, locale: SupportedLocale) {
  const date = day(readOn, locale)
  return [
    t`Din catalogul online al Curții de Conturi, citit la ${date}.`,
    t`Lipsa unui raport nu înseamnă că instituția nu a fost auditată.`,
    t`Nu toate rapoartele din catalog apar aici.`,
  ].join(' ')
}

export function documentLabels(documents: AuditReport['documents']) {
  const labels = {
    main_report: t`Raportul`,
    follow_up: t`Verificarea măsurilor`,
    annex: t`Anexă`,
    summary: t`Sinteză`,
  }
  return documents.map(({ role, url }, index) => {
    const repeated = documents.some((doc, i) => doc.role === role && i !== index)
    const position = documents.slice(0, index + 1).filter(doc => doc.role === role).length
    return { url, label: repeated ? `${labels[role]} ${position}` : labels[role] }
  })
}

export function courtUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return url.host === 'curteadeconturi.ro' || url.host === 'www.curteadeconturi.ro' ? url.href : null
  } catch {
    return null
  }
}
