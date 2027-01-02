import { useEffect, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Link, useHydrated } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuthScope, useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { CornerTicks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { SupportedLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { PAGE_SIZE, reportsQuery, type AuditPage } from '../api/reports'
import { reportCount } from '../model'
import { canSearch, type AuditSearch } from '../search'
import { AuditSearchBar, KindTiles } from './audit-filters'
import { ReportList } from './report-list'
import { CatalogueNotes, RING } from './report-parts'

type PageProps = {
  readonly search: AuditSearch
  readonly locale: SupportedLocale
  readonly serverFailed: boolean
  readonly onChange: (patch: AuditSearch) => void
}

const NO_FILTERS: AuditSearch = { q: undefined, kind: undefined, year: undefined, county: undefined, page: undefined }

/** The page's head: what the list is, the day it was read, and the way in. */
function Head({ data, search, locale, cleared, onChange }: Omit<PageProps, 'serverFailed'> & { readonly data: AuditPage | undefined; readonly cleared: number }) {
  const lastYear = Number((data?.catalogueReadOn ?? new Date().toISOString()).slice(0, 4))
  return (
    <section aria-labelledby="audit-reports-title" className="relative overflow-x-clip border-b">
      <TwoLayerLattice idPrefix="audit-reports" />
      <RuledFrame className="py-4 sm:py-10">
        <CornerTicks />
        <div className="flex min-h-11 items-center justify-between gap-4 text-sm text-muted-foreground sm:min-h-5">
          <p className="hidden sm:block">
            <Link to="/public-institutions" search={locale === 'en' ? { lang: 'en' } : {}} className={cn(RING, 'transition-colors hover:text-foreground')}>{t`Instituții publice`}</Link>
            <span aria-hidden="true"> / </span>
            <span className="text-foreground">{t`Rapoarte de audit`}</span>
          </p>
          {data ? <CatalogueNotes readOn={data.catalogueReadOn} locale={locale} /> : null}
        </div>
        <h1 id="audit-reports-title" className="mt-1 text-[1.75rem] font-extrabold leading-[1.02] tracking-tighter sm:mt-6 sm:text-5xl">
          {t`Rapoartele Curții de Conturi`}
        </h1>
        <p className="mb-4 mt-2 max-w-3xl text-sm text-muted-foreground sm:mb-7 sm:mt-3 sm:text-lg">
          {t`Caută primăria, spitalul sau compania ta de apă și deschide raportul de audit.`}
        </p>
        {/* Anew after „Șterge filtrele" and on the way back, so that words typed just before are not searched for after all. */}
        <AuditSearchBar key={cleared} search={search} lastYear={lastYear} onChange={onChange} />
      </RuledFrame>
    </section>
  )
}

export function AuditReportsPage({ search, locale, serverFailed, onChange }: PageProps) {
  // Named one by one: the address may hold keys that are not this page's.
  const { page: requested = 1, q, kind, year, county } = search
  const filters = { q, kind, year, county }
  const [cleared, setCleared] = useState(0)
  useEffect(() => {
    const anew = () => setCleared(times => times + 1)
    window.addEventListener('popstate', anew)
    return () => window.removeEventListener('popstate', anew)
  }, [])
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
  const filtered = canSearch(q) || Boolean(kind ?? year ?? county)
  const busy = query.isPlaceholderData
  // Every filter starts a new list, at its first page.
  const filter = (patch: AuditSearch) => onChange({ ...patch, page: undefined })
  const summary = useRef<HTMLParagraphElement>(null)
  // The pressed button is off while the next page is read, which drops the keyboard's place: it goes to the list's summary.
  const turnTo = (next: number | undefined) => {
    onChange({ page: next })
    summary.current?.focus({ preventScroll: true })
  }
  return (
    <>
      <Head data={data} search={search} locale={locale} cleared={cleared} onChange={filter} />
      <RuledFrame className="py-4 sm:py-7">
        <div aria-busy={busy} className={cn('transition-opacity', busy && 'opacity-60')}>
          <KindTiles kind={kind} counts={failed ? undefined : data?.counts} locale={locale} onChange={filter} />
        </div>
        {failed ? (
          <div role="status" className="space-y-3 py-8 text-sm">
            <p>{t`Rapoartele de audit nu se pot citi acum.`}</p>
            <Button variant="outline" className="min-h-11 sm:min-h-9" disabled={query.isFetching} onClick={() => void query.refetch()}>{t`Încearcă din nou`}</Button>
          </div>
        ) : !data ? (
          <div role="status" aria-busy="true" className="mt-4 divide-y border-y sm:mt-16">
            <span className="sr-only">{t`Se citesc rapoartele…`}</span>
            {Array.from({ length: 6 }, (_, index) => <div key={index} className="py-5"><div className="h-8 animate-pulse bg-muted" /></div>)}
          </div>
        ) : (
          <div aria-busy={busy} className={cn('mt-3 transition-opacity sm:mt-7', busy && 'opacity-60')}>
            <div className="mb-2 text-sm">
              <div className="flex min-h-11 items-center justify-between gap-4 sm:min-h-6">
                <p ref={summary} role="status" tabIndex={-1} className="outline-none">
                  <span className="font-semibold tabular-nums">{data.total > 0 ? reportCount(data.total) : t`Niciun raport`}</span>
                  {data.total > 1 ? <span className="text-muted-foreground max-sm:sr-only">{t`, cele mai noi primele`}</span> : null}
                </p>
                {filtered ? (
                  <button type="button" onClick={() => { setCleared(times => times + 1); filter(NO_FILTERS) }} className={cn(RING, 'min-h-11 font-medium underline underline-offset-4 transition-colors hover:text-primary sm:min-h-0')}>
                    {t`Șterge filtrele`}
                  </button>
                ) : null}
              </div>
              {county ? <p className="text-xs text-muted-foreground">{t`Unele rapoarte nu au județ în catalog și nu apar când alegi un județ.`}</p> : null}
            </div>
            {data.items.length > 0 ? <ReportList reports={data.items} locale={locale} /> : data.total > 0 ? (
              <Button variant="outline" className="min-h-11 sm:min-h-9" onClick={() => turnTo(undefined)}>{t`Înapoi la prima pagină`}</Button>
            ) : (
              <p className="max-w-3xl border-y py-8 text-sm text-muted-foreground">
                {t`Lipsa unui raport nu înseamnă că instituția nu a fost auditată. Nu toate rapoartele din catalogul online al Curții de Conturi apar aici.`}
              </p>
            )}
            {data.total > PAGE_SIZE && data.items.length > 0 ? (
              <div className="mt-4">
                <Pagination currentPage={data.page} pageSize={PAGE_SIZE} totalCount={data.total} gate={gate} isLoading={busy} onPageChange={turnTo} />
              </div>
            ) : null}
          </div>
        )}
      </RuledFrame>
    </>
  )
}
