import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import type { SupportedLocale } from '@/lib/i18n'
import type { AuditReport } from '../api/reports'
import { catalogueNotes, courtUrl, documentLabels, reportSummary } from '../model'

const LINK = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const LINK_TEXT = 'underline underline-offset-4'

/** `of`: the report a file belongs to, said to a screen reader only; its list of links holds many „Raportul". */
function CourtLink({ url, label, lang, of }: { readonly url: string; readonly label: string; readonly lang?: 'ro'; readonly of?: string }) {
  const href = courtUrl(url)
  if (!href) return <span lang={lang}>{label}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      <span lang={lang} className={LINK_TEXT}>{label}</span> <ExternalLink className="inline size-3.5" aria-hidden="true" />
      {of ? <span lang="ro" className="sr-only"> {of}</span> : null}
      <span className="sr-only">{t` (se deschide într-o filă nouă)`}</span>
    </a>
  )
}

/** What a reader must know of the list before reading it: the day it was read, and what a missing report does not mean. */
export function CatalogueNotes({ readOn, locale, more }: { readonly readOn: string; readonly locale: SupportedLocale; readonly more?: string }) {
  return <p className="max-w-[75ch] text-sm leading-relaxed text-muted-foreground">{[catalogueNotes(readOn, locale), more].filter(Boolean).join(' ')}</p>
}

/** The reports as the Court prints them. Titles and labels are Romanian in every language of the page. */
export function ReportList({ reports, locale, entityName }: {
  readonly reports: readonly AuditReport[]
  readonly locale: SupportedLocale
  readonly entityName?: string
}) {
  if (reports.length === 0) return null
  return (
    <ol className="divide-y border-y text-sm [overflow-wrap:anywhere]">
      {reports.map(report => {
        const { auditedBody, entityCui } = report
        const body = auditedBody ? <span lang="ro">{auditedBody}</span> : null
        const summary = reportSummary(report, locale)
        // On the institution's own page its name is above; the Court's label is said where the title does not hold it.
        const own = entityName !== undefined
        const labelInTitle = auditedBody !== null && report.title.toLowerCase().includes(auditedBody.toLowerCase())
        return (
          <li key={report.id} className="space-y-1.5 py-4">
            {!own && (body || entityCui) ? (
              <p className="text-base font-semibold leading-snug">
                {entityCui ? (
                  <Link className={`${LINK} ${LINK_TEXT}`} to="/entities/$cui" params={{ cui: entityCui }} search={{ view: 'audit-reports', lang: locale === 'en' ? 'en' : undefined }}>
                    {body ?? t`CUI ${entityCui}`}
                  </Link>
                ) : body}
              </p>
            ) : null}
            <p className={own ? 'font-semibold tabular-nums' : 'text-muted-foreground tabular-nums'}>{summary}</p>
            {own && body && !labelInTitle && auditedBody !== entityName ? <p>{body}</p> : null}
            <p className="leading-relaxed">
              <CourtLink url={report.sourceUrl} label={report.title} lang="ro" />
            </p>
            {report.documents.length > 0 && (
              <ul className="flex flex-wrap gap-x-5 gap-y-1">
                {documentLabels(report.documents).map(({ label, url }) => (
                  <li key={label} className="py-1"><CourtLink url={url} label={label} of={report.title} /></li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}
