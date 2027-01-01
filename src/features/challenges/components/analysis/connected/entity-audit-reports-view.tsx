import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { ReportsByYear } from '@/features/court-audits/components/report-list'
import { CatalogueNotes } from '@/features/court-audits/components/report-parts'
import type { PageLocale } from './entity-connected-format'
import { NotRead, PageCard, Pending } from './entity-connected-parts'
import { useEntityAuditReports } from './use-entity-audit-reports'

export function EntityAuditReportsView({ cui, locale, onMainView }: {
  readonly cui: string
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
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="entity-view-audit-reports-title" className="text-xl font-bold tracking-tight sm:text-2xl">
          {t`Rapoarte de audit`}
          {state.data.total > 0 ? <span className="ml-2 font-normal tabular-nums text-muted-foreground">{state.data.total}</span> : null}
        </h2>
        <CatalogueNotes readOn={state.data.catalogueReadOn} locale={locale} />
      </div>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">{t`Ce a verificat Curtea de Conturi la această instituție, în toți anii.`}</p>
      {state.kind === 'none' && (
        <>
          <p role="status" className="text-sm">{t`Nu apar rapoarte pentru această instituție.`}</p>
          <button type="button" onClick={onMainView} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0">
            {t`Înapoi la execuția bugetară`}
          </button>
        </>
      )}
      <ReportsByYear reports={state.data.items} locale={locale} />
      <Link to="/audit-reports" search={locale === 'en' ? { lang: 'en' } : {}} className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {t`Caută la altă instituție`}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </PageCard>
  )
}
