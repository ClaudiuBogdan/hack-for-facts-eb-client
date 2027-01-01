import { useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useAuthScope, useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { isAuthRequired } from '@/lib/api/auth-required'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { ELECTIONS_PAGE_SIZE, type ElectionContest, type ElectionPlace, type ElectionPlaceType } from '@/schemas/elections-catalog'
import { fetchElectionScopePlaces } from '../../api/elections-catalog-api'
import { ballotOccurrence, ballotOffice } from '../../analytics/lib/map-ballots'
import { ELECTIONS_MAP_BALLOTS } from '@/schemas/elections-search'
import { placeName } from '../../analytics/lib/display-name'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { isReferendumBallot } from '../../catalog/elections-catalog-text'
import { ResultLoading } from './result-frame'

const STALE_TIME = 10 * 60_000
/** Every county in one page: 41, București and room for a code of another age. */
const COUNTIES = 100

/** The elections the maps draw by county: their place is kept while the counties are read, so nothing moves under a reader. */
const isMapped = ({ occurrenceKey, office }: ElectionContest) => ELECTIONS_MAP_BALLOTS.some((ballot) => ballotOccurrence(ballot) === occurrenceKey && ballotOffice(ballot) === office)

/**
 * The same contest somewhere else („Alege zona" until December 2026): a county from a list, a locality by its name, the
 * votes from abroad. The choice is the address (`?loc=`), so a refresh and a shared link keep it. A national contest is
 * asked which places it has, and one without any (the older elections) shows nothing here; a locality's own contest
 * has no place inside it.
 */
export function PlaceResultSearch({ contest, scopeKey }: { readonly contest: ElectionContest; readonly scopeKey?: string }) {
  const national = contest.jurisdiction.placeType === 'national'
  const places = (type: ElectionPlaceType, size: number) =>
    queryOptions({
      queryKey: ['elections-catalog', 'scope-places', contest.contestKey, type, 'all'],
      queryFn: ({ signal }) => fetchElectionScopePlaces(contest, type, 1, '', signal, size),
      staleTime: STALE_TIME,
      enabled: national,
    })
  const [counties, abroad] = useQueries({ queries: [places('county', COUNTIES), places('diaspora', ELECTIONS_PAGE_SIZE)] })
  const chosen = scopeKey !== undefined && scopeKey !== contest.jurisdiction.placeKey
  const countyPlaces = counties.data?.items.map((item) => item.place) ?? []
  const hasAbroad = (abroad.data?.total ?? 0) > 0
  const expected = national && counties.isPending && isMapped(contest)
  // A failed read says nothing of what the election has: the place search stays, with its retry.
  const failed = [counties, abroad].filter((read) => read.isError)
  const sectors = contest.jurisdiction.placeKey === 'uat:179132' && (contest.office === 'general_council' || contest.office === 'general_mayor' || isReferendumBallot(contest.office))
  const has = national ? expected || failed.length > 0 || countyPlaces.length > 0 || hasAbroad : contest.jurisdiction.placeType === 'county' || sectors
  // Localities are searched where there are counties, or where that is not known.
  const searchable = national ? expected || counties.isError || countyPlaces.length > 0 : has
  if (!has && !chosen) return null
  return (
    <section aria-label={t`Rezultatul în alt loc`} className="border-b bg-muted/20">
      <div className="mx-auto w-full max-w-6xl px-5 py-5 sm:px-8">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <p className="w-full text-sm font-semibold lg:w-auto lg:self-center">{sectors ? t`Vezi rezultatul pe sectoare` : national ? t`Vezi rezultatul în altă localitate sau județ` : t`Vezi rezultatul în altă localitate`}</p>
          {expected || countyPlaces.length > 0 ? <CountyList contest={contest} places={countyPlaces} chosen={scopeKey} /> : null}
          {searchable ? <LocalitySearch key={contest.contestKey} contest={contest} /> : null}
          {hasAbroad ? (
            <Link to="/alegeri/contest/$contestKey" params={{ contestKey: contest.contestKey }} search={{ loc: 'diaspora' }} className={LINK_CLASS}>
              <Trans>Străinătate</Trans>
            </Link>
          ) : null}
          {failed.length > 0 ? (
            <ElectionsLoadError onRetry={() => failed.forEach((read) => void read.refetch())}>
              {counties.isError ? <Trans>Lista județelor nu s-a încărcat.</Trans> : <Trans>Nu am putut afla dacă sunt voturi din străinătate.</Trans>}
            </ElectionsLoadError>
          ) : null}
          {chosen ? (
            <Link to="/alegeri/contest/$contestKey" params={{ contestKey: contest.contestKey }} search={{ loc: undefined }} className={LINK_CLASS}>
              <Trans>Rezultatul întregului scrutin</Trans>
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  )
}

const LINK_CLASS = 'inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4'
const FIELD_CLASS = 'h-11 rounded-md border bg-background px-3 text-base md:text-sm'

const nameOf = (place: ElectionPlace) => (place.countyCode === 'B' && place.placeType === 'county' ? t`București` : placeName(place.name ?? place.countyName ?? place.placeKey))

function CountyList({ contest, places, chosen }: { readonly contest: ElectionContest; readonly places: readonly ElectionPlace[]; readonly chosen?: string }) {
  const navigate = useNavigate()
  const named = places.map((place) => ({ key: place.placeKey, name: nameOf(place) })).sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      <Trans>Județ</Trans>
      <select
        disabled={places.length === 0}
        value={named.some((place) => place.key === chosen) ? chosen : ''}
        onChange={(event) => {
          const loc = event.target.value || undefined
          void navigate({ to: '/alegeri/contest/$contestKey', params: { contestKey: contest.contestKey }, search: { loc }, resetScroll: false })
        }}
        className={`${FIELD_CLASS} text-foreground`}
      >
        <option value="">{t`Alege un județ`}</option>
        {named.map((place) => (
          <option key={place.key} value={place.key}>
            {place.name}
          </option>
        ))}
      </select>
    </label>
  )
}

function LocalitySearch({ contest }: { readonly contest: ElectionContest }) {
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  function submit(event: FormEvent) {
    event.preventDefault()
    setSearch(draft.trim())
  }
  return (
    <>
      <form onSubmit={submit} role="search" className="flex min-w-0 items-end gap-2">
        <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
          <Trans>Localitate</Trans>
          <input ref={field} type="search" maxLength={100} value={draft} onChange={(event) => setDraft(event.target.value)} className={`${FIELD_CLASS} w-full min-w-0 text-foreground sm:w-56`} />
        </label>
        <Button type="submit" variant="outline" className="h-11">
          <Trans>Caută</Trans>
        </Button>
      </form>
      {search !== null ? <Localities key={search} contest={contest} search={search} onChoose={(event) => {
        // Opened in another tab, the list stays. Otherwise it closes with the focused link in it: the focus goes back to the field.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        field.current?.focus({ preventScroll: true })
        setSearch(null)
      }} /> : null}
    </>
  )
}

function Localities({ contest, search, onChoose }: { readonly contest: ElectionContest; readonly search: string; readonly onChoose: (event: MouseEvent) => void }) {
  const [page, setPage] = useState(1)
  // The list's first page is everyone's; a later page is a signed-in visitor's (owner, 1 December 2026). It is read
  // only once the browser knows the visitor is signed in, and kept for that visitor only.
  const readPage = useHoldLaterPage(page > 1) ? 1 : page
  const authScope = useAuthScope()
  const placesAt = (at: number) =>
    queryOptions({
      queryKey: ['elections-catalog', 'scope-places', contest.contestKey, 'uat', at, search, ...(at > 1 ? [authScope] : [])],
      queryFn: ({ signal }) => fetchElectionScopePlaces(contest, 'uat', at, search, signal),
      staleTime: STALE_TIME,
      ...(at > 1 ? { meta: AUTH_SCOPED_META } : {}),
    })
  const asked = useQuery(placesAt(readPage))
  // A later page the API refused (a session it no longer accepts): the public first page stands in, with the sign-in control.
  const laterRefused = readPage > 1 && isAuthRequired(asked.error)
  const firstPage = useQuery({ ...placesAt(1), enabled: laterRefused })
  const query = laterRefused ? firstPage : asked
  const shownPage = laterRefused ? 1 : readPage
  const gate = usePagingGate({ hasMore: query.data !== undefined && shownPage * ELECTIONS_PAGE_SIZE < query.data.total, error: asked.error })
  return (
    <div className="w-full">
      {query.isError ? (
        <ElectionsLoadError onRetry={() => void query.refetch()}>
          <Trans>Localitățile nu s-au încărcat.</Trans>
        </ElectionsLoadError>
      ) : !query.data ? (
        <ResultLoading className="h-14" />
      ) : query.data.items.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          <Trans>Nicio localitate cu rezultate nu se potrivește.</Trans>
        </p>
      ) : (
        <>
          <p role="status" className="mb-2 text-xs text-muted-foreground">
            {plural(query.data.total, { one: '# localitate găsită', few: '# localități găsite', other: '# de localități găsite' })}
          </p>
          <ul aria-label={t`Localități cu rezultate`} className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {query.data.items.map(({ place }) => (
              <li key={place.placeKey} className="border-t">
                <Link
                  to="/alegeri/contest/$contestKey"
                  params={{ contestKey: contest.contestKey }}
                  search={{ loc: place.placeKey }}
                  onClick={onChoose}
                  className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:underline focus-visible:underline"
                >
                  <span className="min-w-0 break-words">{nameOf(place)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{place.countyName ? placeName(place.countyName) : place.countyCode}</span>
                </Link>
              </li>
            ))}
          </ul>
          {query.data.total > ELECTIONS_PAGE_SIZE ? <Pagination currentPage={shownPage} pageSize={ELECTIONS_PAGE_SIZE} totalCount={query.data.total} onPageChange={setPage} gate={gate} /> : null}
        </>
      )}
    </div>
  )
}
