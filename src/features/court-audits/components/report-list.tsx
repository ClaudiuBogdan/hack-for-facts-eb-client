import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import type { SupportedLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { AuditReport } from '../api/reports'
import { bodyOf } from '../model'
import { auditCounties } from '../search'
import { ReportFacts, ReportFiles, RING } from './report-parts'

type ListProps = { readonly reports: readonly AuditReport[]; readonly locale: SupportedLocale }

/** The Court's own label, said where it names the body otherwise than our register. */
export function CourtLabel({ label }: { readonly label: string }) {
  return <>{t`în catalog:`} <span lang="ro">{label}</span></>
}

/** The country's reports: whose, what was checked, when, and the report itself. Names are Romanian in every language. */
export function ReportList({ reports, locale }: ListProps) {
  const counties = new Map(auditCounties().map(({ value, label }) => [value, label]))
  return (
    <ol className="@container divide-y border-y [overflow-wrap:anywhere]">
      {reports.map(report => {
        const { name, label } = bodyOf(report, locale)
        const county = report.county && (counties.get(report.county) ?? report.county)
        return (
          <li key={report.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-2 py-4 @4xl:grid-cols-[minmax(0,1fr)_12.5rem_7rem_20.5rem] @4xl:items-start @4xl:gap-x-6">
            <div className="col-span-2 min-w-0 @4xl:col-span-1">
              <p lang="ro" className="font-semibold leading-snug">
                {report.entityCui ? (
                  <Link
                    to="/entities/$cui"
                    params={{ cui: report.entityCui }}
                    search={{ view: 'audit-reports', lang: locale === 'en' ? 'en' : undefined }}
                    className={cn(RING, 'underline decoration-border decoration-2 underline-offset-4 transition-colors hover:decoration-foreground')}
                  >
                    {name}
                  </Link>
                ) : name}
              </p>
              {county || label ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {county}{county && label ? ' · ' : null}{label ? <CourtLabel label={label} /> : null}
                </p>
              ) : null}
            </div>
            <ReportFacts report={report} locale={locale} />
            <ReportFiles report={report} />
          </li>
        )
      })}
    </ol>
  )
}

/** One institution's reports, under the year they are of. */
export function ReportsByYear({ reports, locale }: ListProps) {
  const years = [...new Set(reports.map(({ date }) => date.slice(0, 4)))]
  return years.map(year => (
    <section key={year} aria-label={year} className="grid gap-x-6 border-t py-1 sm:grid-cols-[4rem_minmax(0,1fr)]">
      <h3 className="pt-3 text-lg font-semibold tabular-nums">{year}</h3>
      <ol className="@container divide-y">
        {reports.filter(({ date }) => date.startsWith(year)).map(report => {
          const { label } = bodyOf(report, locale)
          return (
            <li key={report.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 @4xl:grid-cols-[minmax(0,1fr)_7rem_20.5rem] @4xl:items-start @4xl:gap-x-6">
              <ReportFacts report={report} locale={locale} />
              <ReportFiles report={report} />
              {label ? <p className="col-span-full text-xs text-muted-foreground [overflow-wrap:anywhere]"><CourtLabel label={label} /></p> : null}
            </li>
          )
        })}
      </ol>
    </section>
  ))
}
