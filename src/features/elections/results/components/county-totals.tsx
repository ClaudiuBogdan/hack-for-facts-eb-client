import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import type { ElectionContestsSearch, ElectionEvent, ElectionOccurrence } from '@/schemas/elections-catalog'
import { fetchElectionScopePlaces, type ElectionResultTarget } from '../../api/elections-catalog-api'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { placeName } from '../../analytics/lib/display-name'
import { officeLabel } from '../../catalog/elections-catalog-text'
import { useElectionResult } from '../../hooks/use-elections-catalog'
import { officeTotalTarget } from '../../lib/election-days'
import { contendersOf } from '../lib/contenders'
import { BallotCounts } from './ballot-counts'
import { ResultBand, ResultLoading } from './result-frame'
import { Ranking } from './result-marks'
import { ResultNotes } from './result-notes'

/**
 * An office's totals inside one county, where no map can draw them: the local elections whose councils and mayors have
 * county totals and none for the country (2020), and any address that names such a county (`?total=`, `?zona=`).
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
  const query = useElectionResult(target)
  const places = useQuery({
    queryKey: ['elections-catalog', 'office-counties', target?.activatedAt, target?.occurrenceKey, target?.office],
    queryFn: ({ signal }) => countiesOf(target!, signal),
    enabled: target !== null,
    staleTime: 10 * 60_000,
  })
  if (!office || !target) return null
  const county = target.jurisdiction.placeKey.startsWith('county:') ? target.jurisdiction.placeKey.slice('county:'.length) : undefined
  const counties = places.data ?? []
  const result = query.data
  return (
    <ResultBand
      id="totaluri-judet"
      title={<Trans>Rezultatul dintr-un județ</Trans>}
      lede={officeLabel(i18n, office)}
      aside={offices.length > 1 ? <IndicatorToggle label={t`Funcția`} value={office} onChange={(total) => onSearchChange({ ...search, total })} options={offices.map((item) => ({ key: item, label: officeLabel(i18n, item) }))} className="max-sm:grid-flow-row max-sm:w-full" /> : undefined}
    >
      <label className="grid w-fit gap-1 text-xs text-muted-foreground">
        <Trans>Județ</Trans>
        <select value={county ?? ''} onChange={(changed) => onSearchChange({ ...search, total: office, zona: changed.target.value || undefined })} className="h-11 max-w-full rounded-md border bg-background px-3 text-base text-foreground md:text-sm">
          {county ? null : <option value="">{t`România`}</option>}
          {county && !counties.some((place) => place.placeKey === `county:${county}`) ? <option value={county}>{county}</option> : null}
          {counties.map((place) => (
            <option key={place.placeKey} value={place.placeKey.slice('county:'.length)}>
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
      {county === 'B' ? (
        <p className="mt-4 text-sm text-muted-foreground">
          <Trans>În București, aceste rezultate privesc sectoarele. Primarul general și Consiliul General au scrutine separate.</Trans>
        </p>
      ) : null}
      <div className="mt-8">
        {result ? (
          <>
            <ResultNotes result={result} />
            <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                <Ranking key={target.jurisdiction.placeKey} rows={contendersOf(result, office, true)} top={8} townHalls={office === 'mayor'} />
              </div>
              {result.turnout.length > 0 ? (
                <div className="min-w-0 lg:col-span-5">
                  <BallotCounts result={result} referendum={false} />
                </div>
              ) : null}
            </div>
          </>
        ) : result === null ? (
          <p role="status" className="text-sm text-muted-foreground">
            <Trans>Totalurile pentru această selecție nu sunt disponibile în date.</Trans>
          </p>
        ) : query.isError ? (
          <ElectionsLoadError onRetry={() => void query.refetch()}>
            <Trans>Totalurile nu s-au încărcat.</Trans>
          </ElectionsLoadError>
        ) : (
          <ResultLoading className="h-64" />
        )}
      </div>
    </ResultBand>
  )
}
