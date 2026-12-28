import { plural, t } from '@lingui/core/macro'
import { useHydrated } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuthScope, useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { selectTriggerClassName } from '@/components/ui/select'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { SupportedLocale } from '@/lib/i18n'
import { PAGE_SIZE, reportsQuery } from '../api/reports'
import { auditTypeLabel } from '../model'
import { AUDIT_TYPES, FIRST_YEAR, auditCounties, auditSearchSchema, type AuditSearch } from '../search'
import { CatalogueNotes, ReportList } from './report-list'

type PageProps = {
  readonly search: AuditSearch
  readonly locale: SupportedLocale
  readonly serverFailed: boolean
  readonly onChange: (patch: AuditSearch) => void
}

function Filters({ search, onChange }: Pick<PageProps, 'search' | 'onChange'>) {
  const year = new Date().getFullYear()
  const years = Array.from({ length: year - FIRST_YEAR + 1 }, (_, index) => year - index)
  const fields = [
    { key: 'type', label: t`Tipul auditului`, all: t`Toate tipurile`, options: AUDIT_TYPES.map(value => ({ value, label: auditTypeLabel(value) })) },
    { key: 'year', label: t`An`, all: t`Toți anii`, options: years.map(value => ({ value: String(value), label: String(value) })) },
    { key: 'county', label: t`Județ`, all: t`Toate județele`, options: auditCounties() },
    { key: 'followUp', label: t`Etapă`, all: t`Ambele etape`, options: [
      { value: 'false', label: t`Audituri inițiale` },
      { value: 'true', label: t`Verificări ale măsurilor` },
    ] },
  ] as const
  return (
    <div className="grid gap-3 bg-background py-3 sm:grid-cols-2 lg:sticky lg:top-0 lg:z-10 lg:grid-cols-4">
      {fields.map(({ key, label, all, options }) => (
        <label key={key} className="min-w-0 space-y-1 text-sm font-medium">
          <span>{label}</span>
          <select
            className={selectTriggerClassName}
            value={String(search[key] ?? '')}
            onChange={event => {
              const value = event.target.value
              onChange({ ...auditSearchSchema.parse({ [key]: value || undefined }), page: undefined })
            }}
          >
            <option value="">{all}</option>
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ))}
    </div>
  )
}

export function AuditReportsPage({ search, locale, serverFailed, onChange }: PageProps) {
  const { type, year, county, followUp, page: requested = 1 } = search
  const filters = { type, year, county, followUp }
  const held = useHoldLaterPage(requested > 1)
  const scope = useAuthScope()
  const page = useHydrated() && !held ? requested : 1
  const asked = useQuery(reportsQuery({ ...filters, page }, scope))
  const refused = page > 1 && isAuthRequired(asked.error)
  const first = useQuery({ ...reportsQuery(filters), enabled: refused })
  const query = refused ? first : asked
  const shown = refused ? 1 : page
  const { data } = query
  const gate = usePagingGate({ hasMore: data !== undefined && data.total > PAGE_SIZE, error: asked.error })
  const failed = query.isError || (data ? !data.catalogueReadOn : serverFailed)
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t`Rapoarte de audit ale Curții de Conturi`}</h1>
      {!failed && data?.catalogueReadOn ? <CatalogueNotes readOn={data.catalogueReadOn} locale={locale} /> : null}
      <Filters search={search} onChange={onChange} />
      {failed ? (
        <div role="status" className="space-y-3 text-sm">
          <p>{t`Rapoartele de audit nu se pot citi acum.`}</p>
          <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t`Încearcă din nou`}</Button>
        </div>
      ) : !data?.catalogueReadOn ? (
        <p role="status" aria-busy="true" className="py-4 text-sm">{t`Se citesc rapoartele…`}</p>
      ) : (
        <>
          <p role="status" className="font-semibold tabular-nums">
            {plural(data.total, { one: '# raport', few: '# rapoarte', other: '# de rapoarte' })}
          </p>
          {data.total === 0 && (
            <div className="space-y-3 text-sm">
              <p>{t`Nu există rapoarte pentru filtrele alese.`}</p>
              <Button variant="outline" onClick={() => onChange({ year: undefined, county: undefined, type: undefined, followUp: undefined, page: undefined })}>
                {t`Șterge filtrele`}
              </Button>
            </div>
          )}
          {data.total > 0 && !data.items.length && (
            <Button variant="outline" onClick={() => onChange({ page: 1 })}>{t`Înapoi la prima pagină`}</Button>
          )}
          <ReportList reports={data.items} locale={locale} />
          {data.total > PAGE_SIZE && data.items.length > 0 && (
            <Pagination currentPage={shown} pageSize={PAGE_SIZE} totalCount={data.total} gate={gate} onPageChange={page => onChange({ page })} />
          )}
        </>
      )}
    </div>
  )
}
