import { useEffect, useRef, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import type { MetricId } from '@/features/eurostat/model'
import { EuropeMap } from '../atlas/map'
import type { Destination } from '../chart/opening'
import { SourceActions } from '../explorer.source'
import { useExplorer } from '../explorer.state'
import { countryName, formatDay } from '../labels'
import { DataTable } from './data-table'
import { Graphic, type Choice } from './graphic'
import { Indicators } from './indicators'
import { Answer, Choices, Extremes, MetricTitle } from './lead'
import { SearchButton } from './search-button'
import { ViewSwitch, YearStepper } from './view'

/** Focuses the named comparison, with the source and the search above it still in view. */
function showComparison(comparison: HTMLElement | null, bar: HTMLElement | null) {
  comparison?.focus({ preventScroll: true })
  bar?.scrollIntoView({ block: 'start' })
}

/**
 * The chart and map share the same selection. Hovering previews a year without editing the URL.
 */
export function ExplorerPage() {
  const {
    metric,
    series,
    peer,
    year,
    years,
    pinnedYear,
    missingYear,
    invalid,
    repairLink,
    view,
    setMetric,
    setPeer,
    setYear,
    setView,
    live,
  } = useExplorer()
  const [hover, setHover] = useState<number | null>(null)
  // Kept here, so a look at the map does not undo it.
  const [choice, setChoice] = useState<Choice | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLElement>(null)
  const isOpening = useRef(false)

  // Only the chart previews a year, and a year under the pointer can outlive the series it belongs to.
  const shown = view === 'chart' && hover !== null && years.includes(hover) ? hover : year
  const retrieved = formatDay(series.retrieved)
  const { code, title } = metric
  const peerName = countryName(peer)
  const hasInvalidLink = Object.values(invalid).some(Boolean)
  const shared = { series, peer, metric }
  const destination: Destination = { peer, year: pinnedYear, isLive: live.shown }

  const openFromIndex = (id: MetricId) => {
    if (id === metric.id) showComparison(top.current, bar.current)
    else isOpening.current = true
    setMetric(id)
  }
  // The header takes the focus once it names the new indicator, so that name is the one read out.
  useEffect(() => {
    if (!isOpening.current) return
    isOpening.current = false
    showComparison(top.current, bar.current)
  }, [metric.id])

  return (
    <div className="@container/comparison">
      <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-1 @xl/comparison:px-6 @5xl/comparison:pt-2">
        <div ref={bar} className="flex scroll-mt-4 items-center justify-between gap-3 border-b">
          <p className="flex flex-col text-sm leading-tight @xl/comparison:flex-row @xl/comparison:gap-x-2">
            <span className="font-semibold">
              <Trans>România în Europa</Trans>
            </span>
            <span className="text-xs text-muted-foreground @xl/comparison:text-sm @xl/comparison:leading-tight">
              {live.shown ? (
                <Trans>Eurostat · preluat la {retrieved}</Trans>
              ) : (
                <Trans>Eurostat · copie din {retrieved}</Trans>
              )}
            </span>
          </p>
          <SearchButton
            current={metric.id}
            destination={destination}
            onSelect={setMetric}
            onOpened={() => showComparison(top.current, bar.current)}
          />
        </div>

        <header
          ref={top}
          tabIndex={-1}
          role="group"
          aria-label={title}
          className="space-y-1.5 pt-1.5 focus:outline-none @3xl/comparison:flex @3xl/comparison:items-center @3xl/comparison:justify-between @3xl/comparison:gap-6 @3xl/comparison:space-y-0 @3xl/comparison:pt-4"
        >
          <MetricTitle metric={metric} onSelect={setMetric} />
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_5.25rem] gap-2 @[22rem]/comparison:grid-cols-[minmax(0,1fr)_5rem_auto] @xl/comparison:grid-cols-[10rem_5.25rem_auto] @5xl/comparison:grid-cols-[11rem_6rem_auto]">
            <Choices peer={peer} year={year} years={years} onPeer={setPeer} onYear={setYear} />
            <ViewSwitch view={view} onView={setView} />
          </div>
        </header>
        {hasInvalidLink ? (
          <div className="mt-3 border-l-2 border-primary bg-muted/50 px-3 pt-2 text-sm">
            <div role="status" className="space-y-1">
              {invalid.indicator ? (
                <p>
                  <Trans>Indicatorul din link nu este disponibil. Este afișat „{title}”.</Trans>
                </p>
              ) : null}
              {invalid.peer ? (
                <p>
                  <Trans>
                    Codul de țară din link nu poate fi folosit aici. Comparația este cu {peerName}.
                  </Trans>
                </p>
              ) : null}
              {invalid.year ? (
                <p>
                  <Trans>Anul din link nu este valid. Este afișat {year}.</Trans>
                </p>
              ) : null}
              {invalid.view ? (
                <p>
                  <Trans>Vizualizarea din link nu există. Este afișat graficul.</Trans>
                </p>
              ) : null}
            </div>
            <Button
              variant="link"
              className="h-11 px-0 text-primary underline underline-offset-4 sm:h-9"
              onClick={() => {
                repairLink()
                // The button leaves with the notice; the focus goes to the selection it described.
                top.current?.focus({ preventScroll: true })
              }}
            >
              <Trans>Actualizează linkul</Trans>
            </Button>
          </div>
        ) : null}
        {missingYear === undefined ? null : (
          <p className="mt-2 text-sm">
            <Trans>
              Anul {missingYear} nu există în datele acestui indicator. Este afișat {year}.
            </Trans>
          </p>
        )}

        <div className="mt-3 grid gap-x-8 gap-y-2 @5xl/comparison:mt-5 @5xl/comparison:grid-cols-[16rem_minmax(0,1fr)] @5xl/comparison:grid-rows-[auto_1fr] @5xl/comparison:gap-y-8">
          <div className="min-w-0 @5xl/comparison:pt-1.5">
            <Answer {...shared} year={shown} settled={hover === null} onYear={setYear} />
            {live.shown ? (
              <p className="mt-2 text-xs text-muted-foreground">
                <Trans>Linkul deschide copia salvată. Trimite CSV-ul pentru valorile afișate acum.</Trans>
              </p>
            ) : null}
          </div>

          <div className="min-w-0 @5xl/comparison:col-start-2 @5xl/comparison:row-span-2 @5xl/comparison:row-start-1">
            {view === 'map' ? (
              <div className="pt-2 @5xl/comparison:pt-0">
                <YearStepper {...shared} year={year} years={years} onYear={setYear} />
                <EuropeMap {...shared} year={year} onPeer={setPeer} />
              </div>
            ) : (
              <Graphic
                {...shared}
                year={year}
                shown={shown}
                choice={choice}
                onChoice={setChoice}
                onYear={setYear}
                onHover={setHover}
                onPeer={setPeer}
              />
            )}
          </div>

          <div className="mt-4 min-w-0 space-y-5 @5xl/comparison:mt-0">
            <Extremes {...shared} onYear={setYear} />
            <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <p>{metric.description}</p>
              <p>
                <Trans>
                  Eurostat · <span className="font-mono">{code}</span> · date anuale
                </Trans>
              </p>
            </div>
          </div>
        </div>

        <DataTable {...shared} />
        <SourceActions metric={metric} series={series} live={live} />
        <Indicators current={metric.id} destination={destination} onSelect={openFromIndex} />
      </div>
    </div>
  )
}
