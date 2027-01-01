import { Suspense, lazy, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ViewSwitch } from '@/features/eurostat/explorer/comparison/view'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { cn } from '@/lib/utils'
import { SeriesUnavailable, type Filters, type Loaded, type Row } from '../series'
import { axisName, codeName } from './codes'
import { Dimensions } from './dimensions'
import { formatDecimal } from './numbers'
import { formatPeriod, plottable } from './periods'
import { PeriodControl, RangeControl } from './periods-controls'
import { GEO, closestSeries, isComparable, isNational, keyOf, resolveSeries } from './read'
import { SeriesTable } from './series-table'
import { useSelection, type Selection } from './state'
import { Trend } from './trend'

// The outlines of the states are asked for only on the way to the map or the list of places.
const loadPlaces = () => import('./places')
const PlacesMap = lazy(async () => ({ default: (await loadPlaces()).PlacesMap }))
const PlacesList = lazy(async () => ({ default: (await loadPlaces()).PlacesList }))

/**
 * Any dataset with values, one published series at a time. It knows nothing about what the dataset measures, so it
 * prints codes beside every name, adds nothing up, and ranks or subtracts no places.
 */
export function DatasetExplorer({ dataset }: { readonly dataset: Loaded }) {
  const choice = useSelection(dataset)
  const { pins, range } = choice
  // The dimension changed last is the one to keep when its new code has no series with the others.
  const [changed, setChanged] = useState<string | null>(null)
  const series = useQuery({
    queryKey: [...keyOf(dataset), 'series', pins, range.from ?? null, range.to ?? null],
    queryFn: ({ signal }) => resolveSeries(dataset, pins, range, signal),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: (failures, error) => failures < 1 && !(error instanceof SeriesUnavailable),
  })
  const row = series.data ?? null
  const isPinned = dataset.axes.every(({ axis }) => pins[axis] !== undefined)
  // Until the new series arrives, the controls show what was asked for and the chart the series before it.
  const selection: Filters = isPinned || row === null || series.isPlaceholderData ? pins : row.dimensions

  const select = (axis: string, code: string) => {
    if (selection[axis] === code) return
    setChanged(axis)
    choice.setDims({ ...selection, [axis]: code })
  }

  return (
    <section aria-labelledby="eurostat-series" className="@container/comparison space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <h2 id="eurostat-series" className="text-lg font-semibold">
          <Trans>Serii de date</Trans>
        </h2>
        <RangeControl dataset={dataset} range={range} onRange={(next) => choice.setRange(next, selection)} />
      </div>
      <Dimensions dataset={dataset} selection={selection} onSelect={select} />

      {choice.isInvalid ? (
        <Notice action={<Trans>Actualizează linkul</Trans>} onAction={() => choice.repair(row?.dimensions)}>
          <Trans>Selecția din adresă nu poate fi aplicată acestui set de date.</Trans>
        </Notice>
      ) : null}

      {series.isPending || (series.isPlaceholderData && row === null) ? (
        <div role="status">
          <span className="sr-only">
            <Trans>Se încarcă seria…</Trans>
          </span>
          <Skeleton className="h-14 w-full max-w-sm" />
          <Skeleton className="mt-5 h-64 w-full @3xl/comparison:h-80" />
        </div>
      ) : series.error instanceof SeriesUnavailable ? (
        <Notice action={choice.hasChoice ? <Trans>Șterge selecția</Trans> : null} onAction={choice.reset}>
          <Trans>Seria nu poate fi afișată aici. Încearcă alte filtre sau deschide tabelul la Eurostat.</Trans>
        </Notice>
      ) : series.isError ? (
        <Button variant="outline" className="h-11 sm:h-9" onClick={() => void series.refetch()}>
          <Trans>Seria nu s-a încărcat. Reîncearcă</Trans>
        </Button>
      ) : row === null ? (
        <NoSeries
          key={JSON.stringify(selection)}
          dataset={dataset}
          wanted={selection}
          kept={changed}
          onFound={choice.setDims}
        />
      ) : (
        <div
          inert={series.isPlaceholderData}
          aria-busy={series.isPlaceholderData}
          className={cn(
            'transition-opacity motion-reduce:transition-none',
            series.isPlaceholderData && 'pointer-events-none opacity-50'
          )}
        >
          {/* Also heard when a choice replaces the series. */}
          <p role="status" className="sr-only">
            {series.isPlaceholderData ? <Trans>Se încarcă seria…</Trans> : null}
          </p>
          {isPinned || series.isPlaceholderData ? null : (
            <p className="mb-3 text-sm text-pretty text-muted-foreground">
              <Trans>Este o serie publicată de Eurostat, aleasă automat. Schimbă codurile pentru alta.</Trans>
            </p>
          )}
          <Result dataset={dataset} row={row} choice={choice} onSelect={select} />
        </div>
      )}
    </section>
  )
}

interface NoticeProps {
  readonly children: ReactNode
  readonly action: ReactNode
  readonly onAction: () => void
  readonly isBusy?: boolean
}

function Notice({ children, action, onAction, isBusy = false }: NoticeProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 border-l-2 border-primary bg-muted/50 px-3 py-1 text-sm">
      <p role="status" className="py-2">
        {children}
      </p>
      {action === null ? null : (
        <Button
          type="button"
          variant="link"
          className="h-11 px-0 text-primary underline underline-offset-4 sm:h-9"
          disabled={isBusy}
          onClick={onAction}
        >
          {action}
        </Button>
      )}
    </div>
  )
}

interface NoSeriesProps {
  readonly dataset: Loaded
  readonly wanted: Filters
  readonly kept: string | null
  readonly onFound: (dims: Filters) => void
}

/** The codes exist but not together. The other choices change only when the reader asks. */
function NoSeries({ dataset, wanted, kept, onFound }: NoSeriesProps) {
  const closest = useMutation({
    mutationFn: () => closestSeries(dataset, wanted, kept, new AbortController().signal),
    onSuccess: (row) => {
      if (row) onFound(row.dimensions)
    },
  })
  return (
    <Notice
      isBusy={closest.isPending}
      onAction={() => closest.mutate()}
      action={
        closest.isError ? (
          <Trans>Seria nu s-a încărcat. Reîncearcă</Trans>
        ) : (
          <Trans>Arată o serie publicată apropiată</Trans>
        )
      }
    >
      <Trans>Nu există o serie pentru această combinație de coduri.</Trans>{' '}
      {closest.data === null ? <Trans>Niciun rezultat.</Trans> : null}
    </Notice>
  )
}

interface ResultProps {
  readonly dataset: Loaded
  readonly row: Row
  readonly choice: Selection
  readonly onSelect: (axis: string, code: string) => void
}

type Detail = 'table' | 'places'

const TAB =
  'h-11 rounded-none border-b-2 border-transparent px-0 text-sm hover:text-primary focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none'

/** One series: a figure, its line or the map of the same period, and the numbers. */
function Result({ dataset, row, choice, onSelect }: ResultProps) {
  const { i18n } = useLingui()
  const [detail, setDetail] = useState<Detail>('table')
  const { dimensions, observations } = row
  const line = plottable(observations)
  const readable = observations
  const periods = readable.map(({ period }) => period)
  const asked = readable.find(({ period }) => period === choice.period)
  const valued = readable.filter(({ value }) => value !== null)
  // The latest period with a value, unless the reader chose one: a chosen gap stays a gap.
  const point = asked ?? valued[valued.length - 1] ?? readable[readable.length - 1]

  const nameOf = (axis: string, code: string) => codeName(axis, code, i18n.locale) ?? code
  const label = dataset.axes
    .map(({ axis }) => `${axisName(axis, i18n.locale) ?? axis}: ${nameOf(axis, dimensions[axis])}`)
    .join(', ')
  const unit = dimensions.unit === undefined ? '' : nameOf('unit', dimensions.unit)
  const place = dimensions[GEO]

  const hasPlaces = dataset.axes.some(({ axis, count }) => axis === GEO && count > 1)
  const canCompare = hasPlaces && isComparable(dimensions)
  const canMap = canCompare && isNational(dataset) && point !== undefined
  const view = canMap ? choice.view : 'chart'
  const shared = { dataset, selection: dimensions, unit, onPlace: (geo: string) => onSelect(GEO, geo) }

  return (
    <>
      {choice.period !== undefined && asked === undefined && point !== undefined ? (
        <div className="mb-3">
          <Notice action={<Trans>Actualizează linkul</Trans>} onAction={() => choice.setPeriod(point.period)}>
            <Trans>
              Fără date pentru {formatPeriod(i18n, choice.period)}. Este afișată perioada{' '}
              {formatPeriod(i18n, point.period)}.
            </Trans>
          </Notice>
        </div>
      ) : null}

      {point === undefined ? null : (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div aria-live="polite" className="min-w-0">
            {place === undefined ? null : (
              <p className="text-sm leading-5 font-semibold text-primary">{nameOf(GEO, place)}</p>
            )}
            <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
              {point.value === null ? (
                <span className="text-lg leading-10 font-medium text-muted-foreground">
                  <Trans>Fără valoare</Trans>
                </span>
              ) : (
                <span className="text-3xl leading-10 font-bold tracking-tight break-all">
                  {formatDecimal(i18n, point.value)}
                </span>
              )}
              <span className="text-sm text-muted-foreground">
                {[unit, formatPeriod(i18n, point.period), point.flag ? flagLabel(point.flag) : '']
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 @3xl/comparison:gap-3">
            <PeriodControl periods={periods} period={point.period} onPeriod={choice.setPeriod} />
            {canMap ? <ViewSwitch view={view} onView={choice.setView} onApproachMap={() => void loadPlaces()} /> : null}
          </div>
        </div>
      )}

      <div className="mt-5 min-w-0">
        {view === 'map' && point !== undefined ? (
          <Suspense
            fallback={
              <p className="flex h-88 items-center justify-center text-sm text-muted-foreground @3xl/comparison:h-124">
                <Trans>Se încarcă harta…</Trans>
              </p>
            }
          >
            <PlacesMap {...shared} period={point.period} />
          </Suspense>
        ) : valued.length === 0 || point === undefined ? (
          <p className="flex h-40 items-center justify-center border-y text-sm text-muted-foreground">
            <Trans>Fără date</Trans>
          </p>
        ) : line.some((item) => item.period === point.period) && line.some((item) => item.value !== null) ? (
          <Trend
            businessDays={dimensions.freq === 'B'}
            points={line}
            period={point.period}
            onPeriod={choice.setPeriod}
            label={label}
          />
        ) : null}
      </div>

      <Tabs
        value={hasPlaces ? detail : 'table'}
        onValueChange={(value) => setDetail(value === 'places' ? 'places' : 'table')}
        className="mt-6"
      >
        <div className="border-b">
          <TabsList
            aria-label={t`Detalii`}
            className="-mb-px flex h-auto justify-start gap-x-6 rounded-none bg-transparent p-0"
          >
            <TabsTrigger value="table" className={TAB}>
              <Trans>Tabel și CSV</Trans>
            </TabsTrigger>
            {hasPlaces ? (
              <TabsTrigger value="places" className={TAB}>
                <Trans>Teritorii</Trans>
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>
        <TabsContent value="table" className="mt-5">
          <SeriesTable dataset={dataset} row={row} period={point?.period} label={label} />
        </TabsContent>
        <TabsContent value="places" className="mt-5 min-h-64">
          {!canCompare ? (
            <p className="max-w-prose text-sm text-pretty text-muted-foreground">
              <Trans>
                Valorile în monedă națională sau ca indice cu an de bază nu arată care țară are un nivel mai mare. Alege
                altă unitate pentru a vedea țările împreună.
              </Trans>
            </p>
          ) : point === undefined ? (
            <p className="text-sm text-muted-foreground">
              <Trans>Fără date</Trans>
            </p>
          ) : (
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <PlacesList {...shared} period={point.period} />
            </Suspense>
          )}
        </TabsContent>
      </Tabs>
    </>
  )
}
