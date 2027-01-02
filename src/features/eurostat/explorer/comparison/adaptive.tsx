import { useMemo, useRef, type ReactNode } from 'react'
import { useLingui } from '@lingui/react'
import type { Loaded, Row } from '@/features/eurostat/dataset/series'
import { getPlaces } from '@/features/eurostat/model'
import { measureOf } from './adaptive-measure'
import { AdaptiveMap, PeerNotice } from './adaptive-parts'
import { compare } from './adaptive-series'
import { CountryList } from './country-list'
import { Evolution, RankCaveat } from './evolution'
import { showResult } from './focus'
import { Graphic, type Choice } from './graphic'
import { Answer } from './lead'

export interface ChartMode {
  readonly choice: Choice | null
  readonly onChoice: (choice: Choice) => void
}

interface AdaptiveRequest extends ChartMode {
  readonly dataset: Loaded
  /** The series shown. Its place is the one compared. */
  readonly row: Row
  /** The same series in every place: undefined while it loads, null where no comparison is possible. */
  readonly rows: readonly Row[] | null | undefined
  /** The period on screen. */
  readonly period: string | undefined
  /** The name of the unit, in the reader's language. */
  readonly unit: string
  /** The peer in the address. */
  readonly peer: string | undefined
  /** Undefined goes back to the default peer. */
  readonly onPeer: (code: string | undefined) => void
  readonly onPeriod: (period: string) => void
  readonly onRank: () => void
}

/** The parts of the EU comparison, for the page to place. A part is null where the data cannot support it. */
interface Adaptive {
  /** The peer on screen: the one asked for, or the default. */
  readonly peer: string
  readonly answer: ReactNode
  readonly chart: ReactNode
  readonly map: ReactNode
  readonly rank: ReactNode
  readonly evolution: ReactNode
}

/**
 * The approved EU comparison for a series of any dataset. Null while the other places load and where nothing can be
 * compared: the page then shows the series alone. It reads nothing from the network.
 */
export function useAdaptive(request: AdaptiveRequest): Adaptive | null {
  const { dataset, row, rows, period, unit, peer: asked, onPeer, onPeriod, onRank, choice, onChoice } = request
  const { i18n } = useLingui()
  const answer = useRef<HTMLDivElement>(null)
  // The lookups of the views are kept by these observations, so they must outlive a render.
  const compared = useMemo(() => compare(dataset, row, rows), [dataset, row, rows])
  if (compared === null) return null

  const { series, periods, defaultPeer, hasStates } = compared
  const year = [...periods].find(([, code]) => code === period)?.[0]
  if (year === undefined) return null

  const metric = measureOf({ i18n, dimensions: row.dimensions, unit, compared })
  const canCompare = (geo: string) => geo !== series.home && getPlaces(series).has(geo)
  const peer = asked !== undefined && canCompare(asked) ? asked : defaultPeer
  // The place shown can become the peer's own: that is a choice of place, not a fault in the address.
  const isPeerMissing = asked !== undefined && asked !== peer && asked !== series.home
  const shared = { series, metric, peer, year }

  const pickPeer = (geo: string) => onPeer(geo === defaultPeer ? undefined : geo)
  const pickYear = (next: number) => {
    const code = periods.get(next)
    if (code !== undefined) onPeriod(code)
  }

  // A choice below the chart takes the reader back to the updated figures, leaving the tab open.
  const fromDetails =
    <T,>(pick: (value: T) => void) =>
    (value: T) => {
      pick(value)
      showResult(answer.current)
    }

  return {
    peer,
    answer: (
      <>
        {isPeerMissing ? (
          <PeerNotice
            asked={metric.placeName(asked)}
            shown={metric.placeName(peer)}
            onRepair={() => {
              onPeer(undefined)
              // The button leaves with the notice.
              answer.current?.focus({ preventScroll: true })
            }}
          />
        ) : null}
        <Answer {...shared} ref={answer} onPeer={pickPeer} onYear={pickYear} onRank={onRank} />
      </>
    ),
    chart: <Graphic {...shared} choice={choice} onChoice={onChoice} onYear={pickYear} />,
    map: hasStates ? <AdaptiveMap {...shared} defaultPeer={defaultPeer} onPeer={pickPeer} /> : null,
    rank: hasStates ? (
      <>
        <CountryList {...shared} onPeer={fromDetails(pickPeer)} />
        <RankCaveat series={series} year={year} />
      </>
    ) : null,
    evolution: <Evolution {...shared} onYear={fromDetails(pickYear)} />,
  }
}
