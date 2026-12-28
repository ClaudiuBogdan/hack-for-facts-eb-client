import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { CatalogueNotes, ReportList } from '@/features/court-audits/components/report-list'
import type { PageLocale } from './entity-connected-format'
import { NotRead, PageCard, Pending } from './entity-connected-parts'
import { useEntityAuditReports } from './use-entity-audit-reports'

export function EntityAuditReportsView({ cui, entityName, locale, onMainView }: {
  readonly cui: string
  readonly entityName: string
  readonly locale: PageLocale
  readonly onMainView: () => void
}) {
  const state = useEntityAuditReports(cui)
  if (state.kind === 'loading') return <PageCard><Pending lines={6} className="min-h-64" /></PageCard>
  if (state.kind === 'error') {
    return <PageCard><NotRead what={t`Rapoartele de audit`} retry={state.retry} /></PageCard>
  }
  return (
    <PageCard labelledBy="entity-view-audit-reports-title">
      <h2 id="entity-view-audit-reports-title" className="text-xl font-bold tracking-tight sm:text-2xl">
        {t`Rapoarte de audit`}
      </h2>
      <div className="mt-2 mb-5"><CatalogueNotes readOn={state.data.catalogueReadOn} locale={locale} /></div>
      {state.kind === 'none' && (
        <>
          <p role="status" className="text-sm">{t`Nu apar rapoarte pentru această instituție.`}</p>
          <button type="button" onClick={onMainView} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0">
            {t`Înapoi la execuția bugetară`}
          </button>
        </>
      )}
      <ReportList reports={state.data.items} locale={locale} entityName={entityName} />
      <Link to="/audit-reports" search={locale === 'en' ? { lang: 'en' } : {}} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
        {t`Rapoartele de audit din toată țara`}
      </Link>
    </PageCard>
  )
}
