import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import type { ElectionContestsSearch, ElectionEvent, ElectionOccurrence } from '@/schemas/elections-catalog'
import { placeName } from '../../analytics/lib/display-name'
import { fetchElectionScopePlaces, type ElectionResultTarget } from '../../api/elections-catalog-api'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { officeLabel } from '../../catalog/elections-catalog-text'
import { countyOnlyOffices, officeTotalTarget } from '../../lib/election-days'
import { OfficeCountyResult, SectorsNote } from './office-county-result'
import { ResultBand } from './result-frame'

/**
 * An office's totals inside one county, where no map can draw them: the councils of 2020, which have no total for the
 * country, the Senate of 2012, the mayors of 2000. The country's own total is never repeated here: until a county is
 * chosen there is only the choice.
 */

const PAGE = 100

async function countiesOf(target: ElectionResultTarget, signal: AbortSignal) {
  const first = await fetchElectionScopePlaces(target, 'county', 1, '', signal, PAGE)
  const items = [...first.items]
  let page = first
  while (page.hasMore) {
    const next = page.page + 1
    page = await fetchElectionScopePlaces(target, 'county', next, '', signal, PAGE)
    if (page.page !== next || page.items.length === 0) throw new Error('Invalid election county page')
    items.push(...page.items)
  }
  return items.map((item) => item.place)
}

const COUNTY = 'county:'

export function CountyTotals({ event, day, offices, search, onSearchChange }: {
  readonly event: ElectionEvent
  readonly day: ElectionOccurrence
  readonly offices: readonly string[]
  readonly search: ElectionContestsSearch
  readonly onSearchChange: (next: ElectionContestsSearch) => void
}) {
  const { i18n } = useLingui()
  const office = offices.find((item) => item === search.total) ?? offices[0]
  const target = office ? officeTotalTarget(event, day, { ...search, total: office }) : null
  const places = useQuery({
    queryKey: ['elections-catalog', 'office-counties', target?.activatedAt, target?.occurrenceKey, target?.office],
    queryFn: ({ signal }) => countiesOf(target!, signal),
    enabled: target !== null,
    staleTime: 10 * 60_000,
  })
  if (!office || !target) return null
  const { placeKey } = target.jurisdiction
  const county = placeKey.startsWith(COUNTY) ? placeKey.slice(COUNTY.length) : undefined
  const counties = places.data ?? []
  const hasCountry = day.offices.find((entry) => entry.office === office)?.hasNationalTotals !== false
  const canLeave = hasCountry && countyOnlyOffices(event, day, [], {}).includes(office)
  return (
    <ResultBand
      id="totaluri-judet"
      title={<Trans>Rezultatul dintr-un județ</Trans>}
      lede={officeLabel(i18n, office)}
      aside={offices.length > 1 ? <IndicatorToggle label={t`Funcția`} value={office} onChange={(total) => onSearchChange({ ...search, total })} options={offices.map((item) => ({ key: item, label: officeLabel(i18n, item) }))} className="max-sm:grid-flow-row max-sm:w-full" /> : undefined}
    >
      <label className="grid w-fit gap-1 text-xs text-muted-foreground">
        <Trans>Județ</Trans>
        <select value={county ?? ''} onChange={(changed) => onSearchChange({ ...search, zona: changed.target.value || undefined })} className="h-11 max-w-full rounded-md border bg-background px-3 text-base text-foreground md:text-sm">
          {/* Only where the section stays without a county: an office with no total for the country opens on its first. */}
          {canLeave || !county ? <option value="">{t`Alege un județ`}</option> : null}
          {county && !counties.some((place) => place.placeKey === placeKey) ? <option value={county}>{county}</option> : null}
          {counties.map((place) => (
            <option key={place.placeKey} value={place.placeKey.slice(COUNTY.length)}>
              {place.countyCode === 'B' ? t`București` : placeName(place.name ?? place.countyName ?? place.placeKey)}
            </option>
          ))}
        </select>
      </label>
      {places.isError ? (
        <ElectionsLoadError onRetry={() => void places.refetch()}>
          <Trans>Lista județelor nu s-a încărcat.</Trans>
        </ElectionsLoadError>
      ) : null}
      <SectorsNote county={county} office={office} className="mt-4 text-sm text-muted-foreground" />
      {county ? (
        <div className="mt-8">
          <OfficeCountyResult key={placeKey} target={target} day={day} />
        </div>
      ) : null}
    </ResultBand>
  )
}
