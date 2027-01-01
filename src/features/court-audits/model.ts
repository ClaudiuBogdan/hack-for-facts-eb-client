import { plural, t } from '@lingui/core/macro'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { SupportedLocale } from '@/lib/i18n'
import type { AuditPage, AuditReport } from './api/reports'
import { wordsOf, type ReportKind } from './search'

export function formatDay(value: string, locale: SupportedLocale, month: 'short' | 'long' = 'short') {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', {
    day: 'numeric', month, year: 'numeric', timeZone: 'UTC',
  }).format(new Date(value))
}

/** A report's kind; `other` is a first audit of a type of its own, which no filter names. */
export function kindOf({ isFollowUp, auditType }: AuditReport): ReportKind | 'other' {
  return isFollowUp ? 'follow-up' : auditType
}

export function kindName(kind: ReportKind | 'other') {
  switch (kind) {
    case 'financial': return t`Audit financiar`
    case 'compliance': return t`Audit de conformitate`
    case 'performance': return t`Audit al performanței`
    case 'other': return t`Alt audit`
    case 'follow-up': return t`Verificarea măsurilor`
  }
}

export function countOf(counts: AuditPage['counts'], kind: ReportKind | undefined) {
  return kind === undefined ? counts.all : counts[kind === 'follow-up' ? 'followUp' : kind]
}

export function formatCount(value: number, locale: SupportedLocale) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { useGrouping: true }).format(value)
}

export function reportCount(total: number) {
  return plural(total, { one: '# raport', few: '# rapoarte', other: '# de rapoarte' })
}

// A place's level, as a registered name and as the Court's label say it ("COMUNA LUNCA", "UATC Lunca").
const LEVELS: Readonly<Record<string, string>> = {
  comuna: 'commune', comunei: 'commune', uatc: 'commune',
  oras: 'town', orasul: 'town', orasului: 'town', uato: 'town',
  municipiul: 'city', municipiului: 'city', uatm: 'city',
  judetul: 'county', judetului: 'county', uatj: 'county',
  sector: 'sector', sectorul: 'sector', sectorului: 'sector',
}

/** Whether both name one body: the same words, and no other level of place ("JUDETUL IASI" is not "UATM Iași"). */
function sameBody(one: string, other: string) {
  const [a, b] = [one, other].map(name => {
    const words = wordsOf(name)
    const level = words.map(word => LEVELS[word]).find(Boolean)
    // A sector's registered name adds whose sector it is.
    const rest = words.filter(word => !LEVELS[word] && !['uat', 'al', level === 'sector' && 'bucuresti'].includes(word))
    return { level, rest: [...new Set(rest)].sort().join(' ') }
  })
  return a.rest === b.rest && (!a.level || !b.level || a.level === b.level)
}

/**
 * Whose report it is: the institution as our register names it, else the Court's own label as printed, else the title.
 * `label`: the Court's label, where it says another name than the register.
 */
export function bodyOf({ entityName, auditedBody, title }: AuditReport, locale: SupportedLocale) {
  // The Court's page cuts a name at its commas now and then ("Familiei"): the title has all of it.
  const cutAt = auditedBody ? title.indexOf(`, ${auditedBody}, `) : -1
  const whole = !auditedBody || (cutAt > 0 && /\p{L}/u.test(title[cutAt - 1]))
  if (!entityName) return { name: whole ? title : auditedBody, label: null }
  const label = auditedBody && !sameBody(auditedBody, entityName) ? auditedBody : null
  return { name: formatEntityDisplayName(entityName, locale), label }
}

/** For a follow-up: the report whose measures it checks. */
export function followedReport({ isFollowUp, followedReportNumber: number, followedReportDate }: AuditReport, locale: SupportedLocale) {
  if (!isFollowUp) return null
  if (followedReportDate) {
    const date = formatDay(followedReportDate, locale)
    return t`după raportul din ${date}`
  }
  return number ? t`după raportul nr. ${number}` : null
}

/** What the date is, where only the catalogue gives one: on a follow-up the date of the audit it checks, unless that one's own is known. */
export function catalogueDate({ dateKind, isFollowUp, followedReportDate }: AuditReport) {
  if (dateKind !== 'catalogue') return null
  return isFollowUp && !followedReportDate ? t`data auditului verificat` : t`dată din catalog`
}

/** Under the date: the report's number, and what the date is. */
export function dateNote(report: AuditReport) {
  // The Court prints a few numbers with a stray sign before them (". 12279").
  const number = report.reportNumber?.replace(/^[^\p{L}\p{N}]+/u, '')
  return [number && t`nr. ${number}`, catalogueDate(report)].filter(Boolean).join(' · ')
}

/** The report's files on the Court's site, each with a name of its own. */
export function fileLabels({ documents }: AuditReport) {
  const names = { main_report: t`Raport`, follow_up: t`Verificare`, annex: t`Anexă`, summary: t`Sinteză` }
  return documents.flatMap(({ role, url }, index) => {
    const href = courtUrl(url)
    if (!href) return []
    const position = documents.slice(0, index + 1).filter(doc => doc.role === role).length
    const repeated = documents.filter(doc => doc.role === role).length > 1
    // The only file is the report itself, also on a follow-up.
    const name = documents.length === 1 && role === 'follow_up' ? names.main_report : names[role]
    return [{ href, name: repeated ? `${name} ${position}` : name, isPdf: /\.pdf$/iu.test(new URL(href).pathname) }]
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
