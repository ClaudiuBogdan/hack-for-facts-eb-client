import { t } from '@lingui/core/macro'
import type { AuditPage } from '@/features/court-audits/api/reports'
import { catalogueNotes, reportSummary } from '@/features/court-audits/model'
import { formatCount, type PageLocale } from './entity-connected-format'
import { ConnectedCard } from './entity-connected-parts'

export function AuditReportsCard({ model, locale, onOpen }: {
  readonly model: AuditPage
  readonly locale: PageLocale
  readonly onOpen: () => void
}) {
  return (
    <ConnectedCard
      id="entity-card-audit-reports"
      title={t`Rapoarte de audit`}
      chip={formatCount(model.total, locale)}
      description={t`Rapoartele Curții de Conturi despre această instituție.`}
      note={catalogueNotes(model.catalogueReadOn, locale)}
      action={t`Vezi rapoartele`}
      onAction={onOpen}
    >
      <div className="text-sm [overflow-wrap:anywhere]">
        <p className="font-semibold">{t`Cel mai recent raport`}</p>
        <p className="mt-1 tabular-nums">{reportSummary(model.items[0], locale)}</p>
      </div>
    </ConnectedCard>
  )
}
