import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Trans, useLingui } from '@lingui/react/macro'
import { t } from '@lingui/core/macro'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { ElectionContestsSearch, ElectionEvent, ElectionOccurrence } from '@/schemas/elections-catalog'
import { fetchElectionScopePlaces, type ElectionResultTarget } from '../api/elections-catalog-api'
import type { NationalResultSeed } from '../api/elections-catalog-ssr'
import { hasCountyOfficeTotals, nationalOffices, officeTotalTarget } from '../lib/election-days'
import { useElectionResult } from '../hooks/use-elections-catalog'
import { ElectionResultFigures } from './election-result-figures'
import { ElectionsLoadError, ElectionsRefreshError } from './catalog-parts'
import { useContestNotes } from './contest-figures'
import { officeLabel, placeName } from './elections-catalog-text'

/** Office totals have no contest key. The national minority allocation has its own contest. */
export function NationalOfficeResults({ event, day, search, onSearchChange, initial }: {
  readonly event: ElectionEvent
  readonly day: ElectionOccurrence | null
  readonly search: ElectionContestsSearch
  readonly onSearchChange: (next: ElectionContestsSearch) => void
  readonly initial?: NationalResultSeed
}) {
  const { i18n } = useLingui()
  const offices = nationalOffices(event, day)
  const target = officeTotalTarget(event, day, search)
  const seed = initial && target && initial.occurrenceKey === target.occurrenceKey && initial.office === target.office &&
    initial.scopeKey === target.jurisdiction.placeKey && initial.activatedAt === target.activatedAt ? initial.result : undefined
  const query = useElectionResult(target, seed)
  const notes = useContestNotes(i18n, day && target ? { status: day.status, office: target.office } : null, query.data, 'office')
  if (!day || offices.length === 0) return null

  const result = query.data
  const title = event.family === 'local' ? t`Rezultate pe funcție și zonă` : t`Rezultate naționale pe funcție`
  return (
    <HomeBand id="rezultate-nationale" labelledBy="national-office-title">
      <HubSectionHead titleId="national-office-title" title={title} aside={notes.length ? <CaveatsMarker notes={notes} /> : undefined} />
      <nav aria-label={title} className="mt-6 flex flex-wrap gap-2">
        {offices.map(option => (
          <Link
            key={option}
            to="/alegeri/$electionKey"
            params={{ electionKey: event.eventKey }}
            search={previous => ({ ...previous, ...search, total: option, zona: hasCountyOfficeTotals(option, day) ? search.zona : undefined })}
            hash="rezultate-nationale"
            aria-current={target?.office === option ? 'page' : undefined}
            className="inline-flex min-h-11 items-center rounded-md border px-3 py-2 text-sm hover:bg-muted/60 aria-[current=page]:border-foreground aria-[current=page]:font-semibold"
          >
            {officeLabel(i18n, option)}
          </Link>
        ))}
      </nav>
      {search.zona && search.total && offices.includes(search.total) && !hasCountyOfficeTotals(search.total, day) ? (
        <p role="status" className="mt-5 text-sm text-muted-foreground"><Trans>Pentru această funcție sunt disponibile aici doar totalurile naționale.</Trans></p>
      ) : null}
      {target && hasCountyOfficeTotals(target.office, day) ? (
        <OfficeCountyPicker target={target} county={target.jurisdiction.placeKey.startsWith('county:') ? target.jurisdiction.placeKey.slice(7) : undefined} national={day.offices.find(item => item.office === target.office)?.hasNationalTotals !== false} onChange={zona => onSearchChange({ ...search, zona })} />
      ) : null}
      {target?.jurisdiction.placeKey === 'county:B' && hasCountyOfficeTotals(target.office, day) ? (
        <p className="mt-3 text-sm text-muted-foreground"><Trans>În București, aceste rezultate privesc sectoarele. Primarul general și Consiliul General au scrutine separate.</Trans></p>
      ) : null}
      {target && result !== undefined && query.isRefetchError ? <ElectionsRefreshError className="mt-6" onRetry={() => void query.refetch()} /> : null}
      {target ? result ? <ElectionResultFigures office={target.office} result={result} />
        : result === null ? <p role="status" className="mt-6 text-sm text-muted-foreground"><Trans>Totalurile pentru această selecție nu sunt disponibile în date.</Trans></p>
        : query.isError ? <ElectionsLoadError onRetry={() => void query.refetch()}><Trans>Totalurile nu s-au încărcat.</Trans></ElectionsLoadError>
        : <HubPending rows={4} className="mt-6" /> : null}
    </HomeBand>
  )
}

function OfficeCountyPicker({ target, county, national, onChange }: {
  readonly target: ElectionResultTarget
  readonly national: boolean
  readonly county?: string
  readonly onChange: (county: string | undefined) => void
}) {
  const { i18n } = useLingui()
  const query = useQuery({
    queryKey: ['elections-catalog', 'office-counties', target.activatedAt, target.occurrenceKey, target.office],
    queryFn: async ({signal}) => {
      const first = await fetchElectionScopePlaces(target, 'county', 1, '', signal, 100)
      const items = [...first.items]
      let page = first
      while (page.hasMore) {
        const nextPage = page.page + 1
        page = await fetchElectionScopePlaces(target, 'county', nextPage, '', signal, 100)
        if (page.page !== nextPage || page.items.length === 0) throw new Error('Invalid election county page')
        items.push(...page.items)
      }
      return items.map(item => item.place)
    },
    staleTime: 10 * 60_000,
  })
  const counties = query.data ?? []
  return (
    <div className="mt-5">
      <label htmlFor="office-total-county" className="mr-3 text-sm font-medium"><Trans>Aria totalurilor</Trans></label>
      <select id="office-total-county" value={county ?? ''} onChange={e => onChange(e.target.value || undefined)}
        className="min-h-11 max-w-full rounded-md border bg-background px-3 text-sm">
        {national ? <option value="">{t`România`}</option> : null}
        {county && !counties.some(place => place.placeKey === 'county:' + county) ? <option value={county}>{county}</option> : null}
        {counties.map(place => <option key={place.placeKey} value={place.placeKey.slice('county:'.length)}>{placeName(i18n, place)}</option>)}
      </select>
      {query.isError ? <ElectionsLoadError onRetry={() => void query.refetch()}><Trans>Lista județelor nu s-a încărcat.</Trans></ElectionsLoadError> : null}
    </div>
  )
}
