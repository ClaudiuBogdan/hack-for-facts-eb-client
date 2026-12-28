import { plural, t } from '@lingui/core/macro'
import type { AuditPage } from '@/features/court-audits/api/reports'
import { CourtLabel } from '@/features/court-audits/components/report-list'
import { bodyOf, catalogueDate, formatDay, kindName, kindOf } from '@/features/court-audits/model'
import { formatCount, type PageLocale } from './entity-connected-format'
import { ConnectedCard } from './entity-connected-parts'

const NEWEST = 3

/** The institution's newest audit reports, and the way to all of them. */
export function AuditReportsCard({ model, locale, onOpen }: {
  readonly model: AuditPage
  readonly locale: PageLocale
  readonly onOpen: () => void
}) {
  const readOn = formatDay(model.catalogueReadOn, locale, 'long')
  return (
    <ConnectedCard
      id="entity-card-audit-reports"
      title={t`Rapoarte de audit`}
      chip={formatCount(model.total, locale)}
      description={t`Ce a verificat Curtea de Conturi la această instituție.`}
      note={t`Catalog citit la ${readOn}. Nu toate rapoartele din catalog apar aici.`}
      action={plural(model.total, { one: 'Vezi raportul', few: 'Vezi toate cele # rapoarte', other: 'Vezi toate cele # de rapoarte' })}
      onAction={onOpen}
    >
      <ol className="divide-y border-y text-sm">
        {model.items.slice(0, NEWEST).map(report => {
          const { label } = bodyOf(report, locale)
          const dated = catalogueDate(report)
          return (
            <li key={report.id} className="flex items-baseline justify-between gap-4 py-2.5">
              <span className="min-w-0 font-medium">
                {kindName(kindOf(report))}
                {label ? <span className="block text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]"><CourtLabel label={label} /></span> : null}
              </span>
              <span className="shrink-0 text-right tabular-nums text-muted-foreground">
                {formatDay(report.date, locale)}
                {dated ? <span className="block text-xs">{dated}</span> : null}
              </span>
            </li>
          )
        })}
      </ol>
    </ConnectedCard>
  )
}
