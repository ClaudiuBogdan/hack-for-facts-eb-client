import { useState, type ReactNode } from 'react'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { Choice } from '@/features/eurostat/explorer/comparison/graphic'
import { ViewSwitch } from '@/features/eurostat/explorer/comparison/view'
import { DatasetHeading } from '../frame'
import { SeriesUnavailable, type Filters, type Loaded, type Row } from '../series'
import { codeName } from './codes'
import { SeriesFilters } from './filters'
import { Notice } from './notice'
import { PeriodControl } from './periods-controls'
import { GEO, closestSeries, isComparable, isNational, keyOf, resolveSeries } from './read'
import { isRegional } from './regions'
import { Result, type Coverage, type DetailId } from './result'
import { useSelection } from './state'

interface DatasetExplorerProps {
  readonly dataset: Loaded
  /** What describes the dataset and leads to its official table. In a tab, or on its own when there is no series. */
  readonly source: ReactNode
}

/** The period the address asks for, or the latest one with a value. */
function selectedPoint({ observations }: Row, period: string | undefined) {
  const values = observations.filter(({ value }) => value !== null)
  return (
    observations.find((item) => item.period === period) ??
    values[values.length - 1] ??
    observations[observations.length - 1]
  )
}

function coverageOf(dataset: Loaded, row: Row): Coverage {
  if (!dataset.axes.some(({ axis, count }) => axis === GEO && count > 1)) return 'none'
  return isComparable(row.dimensions) ? 'comparable' : 'incomparable'
}

/**
 * Any dataset with values, one published series at a time, on the page of the EU comparison. It knows nothing about what
 * the dataset measures: what can be compared is read from the series itself.
 */
export function DatasetExplorer({ dataset, source }: DatasetExplorerProps) {
  const choice = useSelection(dataset)
  const { pins, range } = choice
  // The dimension changed last is the one to keep when its new code has no series with the others.
  const [changed, setChanged] = useState<string | null>(null)
  // Kept here, so another series opens on the same part.
  const [mode, setMode] = useState<Choice | null>(null)
  const [detail, setDetail] = useState<DetailId | null>(null)
  const series = useQuery({
    queryKey: [...keyOf(dataset), 'series', pins, range.from ?? null, range.to ?? null],
    queryFn: ({ signal }) => resolveSeries(dataset, pins, range, signal),
    staleTime: Infinity,
    retry: (failures, error) => failures < 1 && !(error instanceof SeriesUnavailable),
  })
  const row = series.data ?? null
  const isPinned = dataset.axes.every(({ axis }) => pins[axis] !== undefined)
  const selection: Filters = isPinned || row === null ? pins : row.dimensions

  const select = (axis: string, code: string) => {
    if (selection[axis] === code) return
    setChanged(axis)
    choice.setDims({ ...selection, [axis]: code })
  }

  const isLoading = series.isPending
  const point = row ? selectedPoint(row, choice.period) : undefined
  const coverage = row ? coverageOf(dataset, row) : 'none'
  const canMap = coverage === 'comparable' && point !== undefined && (isNational(dataset) || isRegional(dataset))
  // A link may ask to compare the automatically selected country with itself.
  const isSamePlace = choice.peer !== undefined && choice.peer === selection[GEO]
  const view = canMap ? choice.view : 'chart'

  return (
    <section aria-labelledby="eurostat-series">
      <DatasetHeading
        dataset={dataset}
        controls={
          row && point ? (
            <>
              <PeriodControl
                periods={row.observations.map(({ period }) => period)}
                period={point.period}
                onPeriod={choice.setPeriod}
              />
              {canMap ? (
                <ViewSwitch view={view} onView={choice.setView} onApproachMap={() => void import('./places')} />
              ) : null}
            </>
          ) : isLoading ? (
            // Keeps the room of the controls, so the filters under them stay in place.
            <Skeleton className="h-11 w-48 @3xl/comparison:h-10" />
          ) : null
        }
      />
      <h2 id="eurostat-series" className="sr-only">
        <Trans>Serii de date</Trans>
      </h2>
      <SeriesFilters
        dataset={dataset}
        selection={selection}
        range={range}
        period={point?.period}
        hasResult={isLoading || row !== null}
        onSelect={select}
        onRange={(next) => choice.setRange(next, selection)}
      />

      {choice.isInvalid || isSamePlace ? (
        <Notice action={<Trans>Actualizează linkul</Trans>} onAction={() => choice.repair(row?.dimensions)}>
          <Trans>Selecția din adresă nu poate fi aplicată acestui set de date.</Trans>
        </Notice>
      ) : null}

      {isLoading ? (
        <ResultPending geo={isRegional(dataset) ? undefined : selection[GEO]} />
      ) : series.error instanceof SeriesUnavailable ? (
        <Notice action={choice.hasChoice ? <Trans>Șterge selecția</Trans> : null} onAction={choice.reset}>
          <Trans>Seria nu poate fi afișată aici. Încearcă alte filtre sau deschide tabelul la Eurostat.</Trans>
        </Notice>
      ) : series.isError ? (
        <Button
          variant="outline"
          className="mt-3 h-11 sm:h-9"
          disabled={series.isFetching}
          onClick={() => void series.refetch()}
        >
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
        <Result
          chartMode={{ choice: mode, onChoice: setMode }}
          dataset={dataset}
          row={row}
          point={point}
          choice={choice}
          coverage={coverage}
          view={view}
          detail={detail}
          onDetail={setDetail}
          source={source}
          onSelect={select}
        />
      )}

      {/* Without a series there are no tabs, and the official table is what is left to open. */}
      {!isLoading && row === null ? <div className="mt-6 border-t pt-5">{source}</div> : null}
    </section>
  )
}

/** The place is known before its values when the reader has chosen it. */
function ResultPending({ geo }: { readonly geo: string | undefined }) {
  const { i18n } = useLingui()
  return (
    <div role="status" className="mt-2 @3xl/comparison:mt-3">
      <span className="sr-only">
        <Trans>Se încarcă seria…</Trans>
      </span>
      {geo === undefined ? null : (
        <p className="text-sm leading-5 font-semibold text-primary">{codeName(GEO, geo, i18n.locale) ?? geo}</p>
      )}
      <Skeleton className="mt-1 h-9 w-full max-w-sm @3xl/comparison:h-10" />
      <Skeleton className="mt-5 h-64 w-full @3xl/comparison:h-80" />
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
