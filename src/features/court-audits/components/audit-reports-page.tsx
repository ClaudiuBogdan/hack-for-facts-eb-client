import { plural, t } from '@lingui/core/macro'
import { useHydrated } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuthScope, useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Pagination } from '@/components/ui/pagination'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { SupportedLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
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

const ALL = 'all'

function Filters({ search, lastYear, onChange }: Pick<PageProps, 'search' | 'onChange'> & { readonly lastYear: number }) {
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, index) => String(lastYear - index))
  // A later year from the address is offered too, so that no filter works unseen.
  if (search.year && search.year > lastYear) years.unshift(String(search.year))
  const fields = [
    { key: 'type', label: t`Tipul auditului`, all: t`Toate tipurile`, options: AUDIT_TYPES.map(value => ({ value, label: auditTypeLabel(value) })) },
    { key: 'year', label: t`An`, all: t`Toți anii`, options: years.map(value => ({ value, label: value })) },
    { key: 'county', label: t`Județ`, all: t`Toate județele`, options: auditCounties() },
    { key: 'followUp', label: t`Etapă`, all: t`Ambele etape`, options: [
      { value: 'false', label: t`Audituri inițiale` },
      { value: 'true', label: t`Verificări ale măsurilor` },
    ] },
  ] as const
  return (
    <div className="grid gap-3 bg-background py-3 sm:grid-cols-2 lg:sticky lg:top-0 lg:z-10 lg:grid-cols-4">
      {fields.map(({ key, label, all, options }) => (
        <div key={key} className="min-w-0 space-y-1 text-sm font-medium">
          <span aria-hidden="true">{label}</span>
          <ChoiceSelect
            label={label}
            triggerClassName="h-11 w-full lg:h-9"
            value={String(search[key] ?? ALL)}
            groups={[{ options: [{ value: ALL, label: all }, ...options] }]}
            onChange={value => onChange({ ...auditSearchSchema.parse({ [key]: value === ALL ? undefined : value }), page: undefined })}
          />
        </div>
      ))}
    </div>
  )
}

export function AuditReportsPage({ search, locale, serverFailed, onChange }: PageProps) {
  const { type, year, county, followUp, page: requested = 1 } = search
  const filters = { type, year, county, followUp }
  const held = useHoldLaterPage(requested > 1)
  const scope = useAuthScope()
  const hydrated = useHydrated()
  const page = hydrated && !held ? requested : 1
  const asked = useQuery({
    ...reportsQuery({ ...filters, page }, scope),
    // The last answer stays on screen while the next one is read, unless it was read for another visitor.
    placeholderData: (last, query) => (['public', scope].includes(query?.queryKey[2] as string) ? last : undefined),
  })
  const refused = page > 1 && isAuthRequired(asked.error)
  const first = useQuery({ ...reportsQuery(filters), enabled: refused })
  const query = refused ? first : asked
  const { data } = query
  const gate = usePagingGate({ hasMore: data !== undefined && data.total > PAGE_SIZE, error: asked.error })
  // The server's failure counts until the browser reads for itself.
  const failed = query.isError || (!data && serverFailed && !hydrated)
  const lastYear = Number((data?.catalogueReadOn ?? new Date().toISOString()).slice(0, 4))
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t`Rapoarte de audit ale Curții de Conturi`}</h1>
      {data ? <CatalogueNotes readOn={data.catalogueReadOn} locale={locale} more={t`Cele mai multe rapoarte din listă sunt din 2023 încoace.`} /> : null}
      <Filters search={search} lastYear={lastYear} onChange={onChange} />
      {county ? <p className="text-sm text-muted-foreground">{t`Unele rapoarte nu au județ în catalog și nu apar când alegi un județ.`}</p> : null}
      {failed ? (
        <div role="status" className="space-y-3 text-sm">
          <p>{t`Rapoartele de audit nu se pot citi acum.`}</p>
          <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{t`Încearcă din nou`}</Button>
        </div>
      ) : !data ? (
        <p role="status" aria-busy="true" className="py-4 text-sm">{t`Se citesc rapoartele…`}</p>
      ) : (
        <div aria-busy={query.isPlaceholderData} className={cn('space-y-4', query.isPlaceholderData && 'opacity-60')}>
          <p role="status" className="font-semibold tabular-nums">
            {plural(data.total, { one: '# raport', few: '# rapoarte', other: '# de rapoarte' })}
          </p>
          {data.total === 0 && (
            <div className="space-y-3 text-sm">
              <p>{t`Niciun raport din listă nu corespunde filtrelor alese.`}</p>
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
            <Pagination key={data.page} currentPage={data.page} pageSize={PAGE_SIZE} totalCount={data.total} gate={gate} onPageChange={page => onChange({ page })} />
          )}
        </div>
      )}
    </div>
  )
}
