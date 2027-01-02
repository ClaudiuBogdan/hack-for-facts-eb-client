import { Suspense, lazy, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdaptive, type ChartMode } from '@/features/eurostat/explorer/comparison/adaptive'
import { Details, type Detail } from '@/features/eurostat/explorer/comparison/shell'
import type { Loaded, Point, Row } from '../series'
import { axisName, codeName } from './codes'
import { Notice } from './notice'
import { formatPeriod, plottable } from './periods'
import { usePeers } from './peers'
import { GEO } from './read'
import { isRegional, TOURISM_COUNTRIES, TOURISM_REGIONS } from './regions'
import { SeriesTable } from './series-table'
import { SingleAnswer } from './single'
import type { Selection, View } from './state'
import { Trend } from './trend'

// The outlines of the states are asked for only on the way to the map or the list of places.
const loadPlaces = () => import('./places')
const PlacesMap = lazy(async () => ({ default: (await loadPlaces()).PlacesMap }))
const PlacesList = lazy(async () => ({ default: (await loadPlaces()).PlacesList }))

export type DetailId = 'rank' | 'evolution' | 'table' | 'places' | 'source'

/** `incomparable`: the unit means something else in each country. */
export type Coverage = 'none' | 'incomparable' | 'comparable'

interface ResultProps {
  readonly chartMode: ChartMode
  readonly dataset: Loaded
  readonly row: Row
  readonly choice: Selection
  /** The period on screen; undefined for a series without any. */
  readonly point: Point | undefined
  readonly coverage: Coverage
  /** The map only where the series can have one. */
  readonly view: View
  /** The part the reader opened. Until then, or where this series does not have it, the first one is open. */
  readonly detail: DetailId | null
  readonly onDetail: (detail: DetailId) => void
  readonly source: ReactNode
  readonly onSelect: (axis: string, code: string) => void
}

/**
 * One series: its figure, then its line or the map of the same period, then what explains it. Where the other countries
 * have the same series, the figure, the graphics and the first tabs compare it with one of them.
 */
export function Result({
  chartMode,
  dataset,
  row,
  choice,
  point,
  coverage,
  view,
  detail,
  onDetail,
  source,
  onSelect,
}: ResultProps) {
  const { i18n } = useLingui()
  const details = useRef<HTMLDivElement>(null)
  const rankPanel = useRef<HTMLDivElement>(null)

  const { dimensions } = row
  const nameOf = (axis: string, code: string) => codeName(axis, code, i18n.locale) ?? code
  const label = dataset.axes
    .map(({ axis }) => `${axisName(axis, i18n.locale) ?? axis}: ${nameOf(axis, dimensions[axis])}`)
    .join(', ')
  const isNights = (dataset.code === TOURISM_COUNTRIES || dataset.code === TOURISM_REGIONS) && dimensions.unit === 'NR'
  const unit = isNights ? t`nopți` : dimensions.unit === undefined ? '' : nameOf('unit', dimensions.unit)
  const place: string | undefined = dimensions[GEO]
  // The address can name the place that the page opens on by itself.
  const peer = choice.peer === place ? undefined : choice.peer

  const peers = usePeers(dataset, row, choice.range)
  const adaptive = useAdaptive({
    ...chartMode,
    dataset,
    row,
    rows: peers.data,
    period: point?.period,
    unit,
    peer,
    onPeer: choice.setPeer,
    onPeriod: choice.setPeriod,
    // The place in the ranking, in the answer, leads to the whole ranking.
    onRank: () => {
      // Rendered at once: a hidden panel can neither take the focus nor be measured.
      flushSync(() => onDetail('rank'))
      rankPanel.current?.focus({ preventScroll: true })
      details.current?.scrollIntoView({ block: 'nearest' })
    },
  })

  const shared = { dataset, selection: dimensions, unit, onPlace: (geo: string) => onSelect(GEO, geo) }
  const chart = adaptive?.chart ?? (
    <SingleChart row={row} period={point?.period} label={label} onPeriod={choice.setPeriod} />
  )

  const entries: readonly Detail<DetailId>[] = [
    ...(adaptive?.rank
      ? [
          {
            id: 'rank' as const,
            label: t`Clasament`,
            panelRef: rankPanel,
            // Clear of the fixed Feedback button, which appears from `md`.
            className: 'md:max-w-[calc(100%-11rem)]',
            content: adaptive.rank,
          },
        ]
      : []),
    ...(adaptive?.evolution
      ? [
          {
            id: 'evolution' as const,
            label: t`Distanță`,
            content: adaptive.evolution,
          },
        ]
      : []),
    {
      id: 'table',
      label: t`Tabel`,
      wideLabel: t`Tabel și CSV`,
      content: (
        <SeriesTable
          dataset={dataset}
          row={row}
          rows={adaptive ? peers.data : undefined}
          peer={adaptive?.peer}
          period={point?.period}
          label={label}
        />
      ),
    },
    ...(coverage === 'none'
      ? []
      : [
          {
            id: 'places' as const,
            label: t`Teritorii`,
            content:
              coverage === 'incomparable' ? (
                <p className="max-w-prose text-sm text-pretty text-muted-foreground">
                  <Trans>
                    Valorile în monedă națională sau ca indice cu an de bază nu arată care țară are un nivel mai mare.
                    Alege altă unitate pentru a vedea țările împreună.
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
              ),
          },
        ]),
    { id: 'source', label: t`Sursa`, content: source },
  ]
  const opened = entries.find(({ id }) => id === detail) ?? entries[0]

  return (
    <>
      {choice.period !== undefined && point !== undefined && choice.period !== point.period ? (
        <Notice action={<Trans>Actualizează linkul</Trans>} onAction={() => choice.setPeriod(point.period)}>
          <Trans>
            Fără date pentru {formatPeriod(i18n, choice.period)}. Este afișată perioada{' '}
            {formatPeriod(i18n, point.period)}.
          </Trans>
        </Notice>
      ) : null}
      {peers.isError ? (
        <Notice
          action={<Trans>Încearcă din nou</Trans>}
          isBusy={peers.isFetching}
          onAction={() => void peers.refetch()}
        >
          <Trans>Comparația nu a putut fi încărcată.</Trans>
        </Notice>
      ) : null}

      {adaptive?.answer ??
        (point === undefined ? null : (
          <SingleAnswer
            place={place === undefined ? undefined : nameOf(GEO, place)}
            isPlaceNamed={isRegional(dataset)}
            point={point}
            unit={unit}
          />
        ))}

      <div className="mt-3 min-w-0 @3xl/comparison:mt-5">
        {view === 'chart' || point === undefined ? (
          chart
        ) : peers.isLoading ? (
          <MapPending />
        ) : (
          <Suspense fallback={<MapPending />}>
            {adaptive?.map ?? <PlacesMap {...shared} period={point.period} />}
          </Suspense>
        )}
      </div>

      {/* The line never waits for the other countries. The tabs do, so the open one does not change under the reader. */}
      {peers.isLoading ? (
        <Skeleton className="mt-6 h-80 w-full" />
      ) : (
        <Details ref={details} value={opened.id} details={entries} onValue={onDetail} />
      )}
    </>
  )
}

function MapPending() {
  return (
    <p className="flex h-88 items-center justify-center text-sm text-muted-foreground @3xl/comparison:h-124">
      <Trans>Se încarcă harta…</Trans>
    </p>
  )
}

interface SingleChartProps {
  readonly row: Row
  readonly period: string | undefined
  readonly label: string
  readonly onPeriod: (period: string) => void
}

/** The line of one series. A series that mixes frequencies has none, and its values are in the table. */
function SingleChart({ row, period, label, onPeriod }: SingleChartProps) {
  const { dimensions, observations } = row
  if (period === undefined || observations.every(({ value }) => value === null)) {
    return (
      <p className="flex h-40 items-center justify-center border-y text-sm text-muted-foreground">
        <Trans>Fără date</Trans>
      </p>
    )
  }
  const line = plottable(observations)
  if (!line.some((item) => item.period === period) || line.every(({ value }) => value === null)) return null
  return (
    <Trend businessDays={dimensions.freq === 'B'} points={line} period={period} onPeriod={onPeriod} label={label} />
  )
}
