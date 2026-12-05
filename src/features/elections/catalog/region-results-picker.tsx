import { useState, type FormEvent } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { useAuthScope, useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { isAuthRequired } from '@/lib/api/auth-required'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { ELECTIONS_PAGE_SIZE, type ElectionContest, type ElectionPlace, type ElectionPlaceType } from '@/schemas/elections-catalog'
import { fetchElectionScopePlaces } from '../api/elections-catalog-api'
import { ElectionsLoadError } from './catalog-parts'
import { placeName, placeTypeLabel } from './elections-catalog-text'

type Props = { readonly contest: ElectionContest; readonly scopeKey?: string; readonly place?: ElectionPlace }

/** Browse only the places with published figures for this particular contest.
 * Reading a place changes the address, so refresh and shared links retain it.
 */
export function RegionResultsPicker({ contest, scopeKey, place }: Props) {
  const { i18n } = useLingui()
  const [open, setOpen] = useState(false)
  const selected = scopeKey !== undefined && scopeKey !== contest.jurisdiction.placeKey
  return (
    <section className="mt-5 border-y border-border/70 py-3" aria-label={t`Aria rezultatelor`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-sm font-medium">
          {selected ? (place ? placeName(i18n, place) : scopeKey) : placeName(i18n, contest.jurisdiction)}
        </p>
        <Button type="button" size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Trans>Alege zona</Trans>
        </Button>
        {selected ? (
          <Link
            to="/alegeri/contest/$contestKey"
            params={{ contestKey: contest.contestKey }}
            search={{}}
            className="text-sm underline underline-offset-4"
          >
            <Trans>Rezultatul întregului scrutin</Trans>
          </Link>
        ) : null}
      </div>
      {open ? <ScopeDirectory contest={contest} onSelect={() => setOpen(false)} /> : null}
    </section>
  )
}

function ScopeDirectory({ contest, onSelect }: { readonly contest: ElectionContest; readonly onSelect: () => void }) {
  const { i18n } = useLingui()
  const [scopeType, setScopeType] = useState<ElectionPlaceType>(contest.jurisdiction.placeType === 'national' ? 'county' : 'uat')
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  // The directory's first page is everyone's; a later page is a signed-in visitor's (owner, 1 December
  // 2026). It is read only once the browser knows the visitor is signed in, and kept for that visitor only.
  const readPage = useHoldLaterPage(page > 1) ? 1 : page
  const authScope = useAuthScope()
  const placesAt = (at: number) =>
    queryOptions({
      queryKey: ['elections-catalog', 'scope-places', contest.contestKey, scopeType, at, search, ...(at > 1 ? [authScope] : [])],
      queryFn: ({ signal }) => fetchElectionScopePlaces(contest, scopeType, at, search, signal),
      staleTime: 10 * 60_000,
      ...(at > 1 ? { meta: AUTH_SCOPED_META } : {}),
    })
  const asked = useQuery(placesAt(readPage))
  // A later page the API refused (a session it no longer accepts): the public first page stands in, with the sign-in control.
  const laterRefused = readPage > 1 && isAuthRequired(asked.error)
  const firstPage = useQuery({ ...placesAt(1), enabled: laterRefused })
  const query = laterRefused ? firstPage : asked
  const shownPage = laterRefused ? 1 : readPage
  const gate = usePagingGate({ hasMore: query.data !== undefined && shownPage * ELECTIONS_PAGE_SIZE < query.data.total, error: asked.error })
  function submit(e: FormEvent) {
    e.preventDefault()
    setSearch(draft.trim())
    setPage(1)
  }
  const levels: readonly ElectionPlaceType[] = contest.jurisdiction.placeType === 'national' ? ['county', 'uat', 'diaspora'] : ['uat']
  return (
    <div className="mt-4 space-y-3">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          <Trans>Arie geografică</Trans>
          <select
            className="h-9 rounded-md border bg-background px-2"
            value={scopeType}
            onChange={(e) => {
              setScopeType(e.target.value as ElectionPlaceType)
              setPage(1)
              setDraft('')
              setSearch('')
            }}
          >
            {levels.map((level) => (
              <option key={level} value={level}>
                {placeTypeLabel(i18n, level)}
              </option>
            ))}
          </select>
        </label>
        {scopeType !== 'diaspora' ? (
          <>
            <label className="grid gap-1 text-sm">
              <Trans>Nume sau cod</Trans>
              <input
                className="h-9 rounded-md border bg-background px-3"
                type="search"
                maxLength={100}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
            <Button type="submit" variant="outline" size="sm">
              <Trans>Caută</Trans>
            </Button>
          </>
        ) : null}
      </form>
      {query.isError ? (
        <ElectionsLoadError onRetry={() => void query.refetch()}>
          <Trans>Zonele nu s-au încărcat.</Trans>
        </ElectionsLoadError>
      ) : query.data ? (
        query.data.items.length ? (
          <>
            <ul aria-label={t`Zone cu rezultate`} className="grid gap-x-4 divide-y divide-border/50 sm:grid-cols-2">
              {query.data.items.map(({ place }) => (
                <li key={place.placeKey}>
                  <Link
                    to="/alegeri/contest/$contestKey"
                    params={{ contestKey: contest.contestKey }}
                    search={{ loc: place.placeKey }}
                    onClick={onSelect}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:underline focus-visible:underline"
                  >
                    <span>{placeName(i18n, place)}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {place.placeType === 'uat' ? [place.countyCode, place.sirutaCode].filter(Boolean).join(' · ') : place.countyCode}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {query.data.total > ELECTIONS_PAGE_SIZE ? (
              <Pagination currentPage={shownPage} pageSize={ELECTIONS_PAGE_SIZE} totalCount={query.data.total} onPageChange={setPage} gate={gate} />
            ) : null}
          </>
        ) : query.data.total > 0 ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setPage(1)}>
            <Trans>Mergi la prima pagină</Trans>
          </Button>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            <Trans>Nu există zone cu rezultate pentru selecția curentă.</Trans>
          </p>
        )
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          <Trans>Se încarcă</Trans>
        </p>
      )}
    </div>
  )
}
