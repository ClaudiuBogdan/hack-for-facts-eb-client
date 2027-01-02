import { t } from '@lingui/core/macro'
import { countryOf, isRegional, regionName } from './regions'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EU } from '@/features/eurostat/model'
import { StatesMap } from '@/features/eurostat/explorer/atlas/map'
import { percent } from '@/features/eurostat/explorer/chart/math'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { cn } from '@/lib/utils'
import type { Filters, Loaded } from '../series'
import { codeName } from './codes'
import { formatDecimal, formatNumber, formatShort } from './numbers'
import { formatPeriod } from './periods'
import { GEO, isAggregate, isMember, keyOf, readPlaces, type Place } from './read'

interface PlacesProps {
  readonly dataset: Loaded
  /** Every dimension of the series shown. */
  readonly selection: Filters
  readonly period: string
  readonly unit: string
  readonly onPlace: (geo: string) => void
}

/** Shared by the map and the list: only the place differs from the series shown. */
function usePlaces({ dataset, selection, period }: Pick<PlacesProps, 'dataset' | 'selection' | 'period'>) {
  const others = Object.fromEntries(Object.entries(selection).filter(([axis]) => axis !== GEO))
  return useInfiniteQuery({
    queryKey: [...keyOf(dataset), 'places', others, period],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => readPlaces(dataset, others, period, pageParam, signal),
    getNextPageParam: (page) => page.next,
    staleTime: Infinity,
    retry: 1,
  })
}

const valueOf = ({ point }: Place): number | null =>
  point === undefined || point.value === null ? null : Number(point.value)

function Failed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 text-sm">
      <Trans>Lista nu s-a putut citi acum.</Trans>
      <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onRetry}>
        <Trans>Încearcă din nou</Trans>
      </Button>
    </div>
  )
}

/** Enough decimals for the classes of small values to differ. */
function digitsFor(values: readonly number[]): number {
  const largest = Math.max(0, ...values.map(Math.abs))
  return largest === 0 ? 1 : Math.min(12, Math.max(1, 2 - Math.floor(Math.log10(largest))))
}

/** The member states in the period shown. Each colour is a published value, never a rank or a difference. */
export function PlacesMap(props: PlacesProps) {
  const { selection, period, unit, onPlace } = props
  const { i18n } = useLingui()
  const places = usePlaces(props)
  if (places.isPending) return <Skeleton className="mx-auto h-88 max-w-xl @3xl/comparison:h-124" />
  if (places.isError) return <Failed onRetry={() => void places.refetch()} />

  // Only a complete response can distinguish missing values from countries on a later page.
  if (places.hasNextPage) {
    return (
      <Button
        type="button"
        className="mt-3"
        variant="outline"
        disabled={places.isFetching}
        onClick={() => void places.fetchNextPage()}
      >
        <Trans>Încarcă restul teritoriilor pentru a afișa harta</Trans>
      </Button>
    )
  }
  if (isRegional(props.dataset)) {
    return <RegionsMap {...props} places={places.data.pages.flatMap((page) => page.places)} />
  }
  const observations = places.data.pages
    .flatMap((page) => page.places)
    .filter(({ geo }) => isMember(geo))
    .map((place) => ({ geo: place.geo, year: 0, value: valueOf(place), flag: place.point?.flag ?? '' }))
  const values = observations.flatMap(({ value }) => (value === null ? [] : [value]))
  if (values.length === 0) {
    return (
      <p className="flex h-64 items-center justify-center border-y text-sm text-muted-foreground">
        <Trans>Fără date</Trans>
      </p>
    )
  }
  const geo = selection[GEO]
  const year = formatPeriod(i18n, period)
  const print = (value: number) => formatNumber(i18n, value)
  return (
    <StatesMap
      series={{ observations }}
      year={0}
      peer={isMember(geo) ? geo : EU}
      onChoose={onPlace}
      canChooseHome
      gradesDeficit={false}
      title={<Trans>Statele UE în {year}</Trans>}
      unit={unit}
      format={print}
      print={print}
      printShort={(value) => formatShort(i18n, value)}
      digits={digitsFor(values)}
      hint={<Trans>Alege o țară pentru a-i vedea seria.</Trans>}
    />
  )
}

/** National outlines navigate the regional breakdown. Historical boundaries can overlap,
 * so only the number of reporting regions is encoded on this map. */
function RegionsMap({ places, period, unit, selection, onPlace }: PlacesProps & { readonly places: readonly Place[] }) {
  const { i18n } = useLingui()
  const byCountry = new Map<string, Place[]>()
  for (const place of places) {
    const code = countryOf(place.geo)
    if (!code) continue
    const list = byCountry.get(code) ?? []
    list.push(place)
    byCountry.set(code, list)
  }
  const selected = selection[GEO]
  const country = countryOf(selected)
  const name = country ? (codeName(GEO, country, i18n.locale) ?? country) : selected
  const rows = country ? (byCountry.get(country) ?? []) : places.filter((p) => p.geo === selected)
  const ranked = [...rows].sort(
    (a, b) => (valueOf(b) ?? -Infinity) - (valueOf(a) ?? -Infinity) || a.geo.localeCompare(b.geo)
  )
  const observations = [...byCountry]
    .filter(([code]) => isMember(code))
    .map(([geo, regions]) => ({
      geo,
      year: 0,
      flag: '',
      value: regions.filter((region) => valueOf(region) !== null).length,
    }))
  const date = formatPeriod(i18n, period)
  const heading = t`Număr de regiuni cu date în ${date}`
  const choose = (code: string) => {
    const entries = byCountry.get(code)
    const first = entries?.find((p) => valueOf(p) !== null) ?? entries?.[0]
    if (first && code !== country) onPlace(first.geo)
  }
  return (
    <div className="grid items-start gap-5 @3xl/comparison:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <h3 className="text-center text-sm font-semibold">{heading}</h3>
        <StatesMap
          series={{ observations }}
          year={0}
          peer={country && isMember(country) ? country : EU}
          onChoose={choose}
          canChooseHome
          title={heading}
          gradesDeficit={false}
          unit={t`Număr de regiuni`}
          format={String}
          print={String}
          digits={0}
          hint={<Trans>Alege o țară de pe hartă pentru a vedea regiunile ei.</Trans>}
        />
      </div>
      <section className="min-w-0">
        <h3 className="border-b pb-2 text-sm font-semibold">
          {name} · {date} <span className="font-normal text-muted-foreground">{unit}</span>
        </h3>
        <div className="max-h-112 overflow-y-auto">
          <PlaceRows places={ranked} largest={barScale(rows)} selected={selected} onPlace={onPlace} local />
        </div>
      </section>
    </div>
  )
}

/**
 * The same series in every place that has it. Published groups of countries are kept apart: they can contain the
 * places beside them. A list that is not complete keeps the source's order, because a top of it would mislead.
 */
export function PlacesList(props: PlacesProps) {
  const { selection, period, unit, onPlace } = props
  const { i18n } = useLingui()
  const places = usePlaces(props)
  if (places.isPending) return <Skeleton className="h-64 w-full" />
  if (places.isError && places.data === undefined) return <Failed onRetry={() => void places.refetch()} />

  const all = (places.data?.pages ?? []).flatMap((page) => page.places)
  const rows = places.hasNextPage
    ? all
    : [...all].sort((a, b) => (valueOf(b) ?? -Infinity) - (valueOf(a) ?? -Infinity) || a.geo.localeCompare(b.geo))
  const shared = {
    largest: barScale(all),
    selected: selection[GEO],
    onPlace,
  }
  const groups = rows.filter(({ geo }) => isAggregate(geo))

  return (
    <section aria-labelledby="eurostat-places" className="@container/list">
      <h3 id="eurostat-places" className="text-sm font-semibold tabular-nums">
        {formatPeriod(i18n, period)}
        {unit ? <span className="font-normal text-muted-foreground"> · {unit}</span> : null}
      </h3>
      <PlaceRows {...shared} places={rows.filter(({ geo }) => !isAggregate(geo))} />
      {groups.length > 0 ? (
        <>
          <h4 className="mt-5 text-xs text-muted-foreground">
            <Trans>Agregate publicate de Eurostat. Pot include țările de mai sus.</Trans>
          </h4>
          <PlaceRows {...shared} places={groups} />
        </>
      ) : null}
      {places.isFetchNextPageError ? (
        <Failed onRetry={() => void places.fetchNextPage()} />
      ) : places.hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          className="mt-4 h-11 sm:h-9"
          disabled={places.isFetching}
          onClick={() => void places.fetchNextPage()}
        >
          <Trans>Arată mai multe</Trans>
        </Button>
      ) : null}
    </section>
  )
}

/** These bars start at zero and run right, so a series with negative values gets none. */
function barScale(places: readonly Place[]): number {
  const values = places.flatMap((place) => valueOf(place) ?? [])
  return values.some((value) => value < 0) ? 0 : Math.max(0, ...values)
}

interface PlaceRowsProps {
  readonly places: readonly Place[]
  readonly local?: boolean
  readonly largest: number
  readonly selected: string | undefined
  readonly onPlace: (geo: string) => void
}

function PlaceRows({ places, largest, selected, onPlace, local }: PlaceRowsProps) {
  const { i18n } = useLingui()
  return (
    <ul className="mt-2 gap-x-10 @xl/list:columns-2 @4xl/list:columns-3">
      {places.map((place) => {
        const { geo, point } = place
        const name = local ? regionName(geo) : codeName(GEO, geo, i18n.locale)
        const value = valueOf(place)
        return (
          <li key={geo} className="break-inside-avoid">
            <button
              type="button"
              aria-pressed={geo === selected}
              onClick={() => onPlace(geo)}
              className={cn(
                'relative grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-sm px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @xl/list:min-h-9',
                geo === selected && 'bg-muted font-semibold text-primary'
              )}
            >
              <span className="truncate">
                {name}{' '}
                <span className={cn('font-mono', name && 'text-xs font-normal text-muted-foreground')}>{geo}</span>
              </span>
              {point === undefined || point.value === null ? (
                <span className="text-xs font-normal text-muted-foreground">
                  <Trans>fără valoare</Trans>
                  {point?.flag ? ` (${flagLabel(point.flag)})` : null}
                </span>
              ) : (
                <span className="tabular-nums">
                  {formatDecimal(i18n, point.value)}
                  {point.flag ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      <span aria-hidden="true"> {point.flag}</span>
                      <span className="sr-only">, {flagLabel(point.flag)}</span>
                    </span>
                  ) : null}
                </span>
              )}
              {value !== null && largest > 0 ? (
                <span
                  className="absolute bottom-0 left-2 h-0.5 max-w-[calc(100%-1rem)] bg-primary/40"
                  style={{ width: percent(value / largest) }}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
