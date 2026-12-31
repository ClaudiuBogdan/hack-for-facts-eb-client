import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { MetricId } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import type { Destination } from '../chart/opening'
import { CsvButton, SourceActions } from '../explorer.source'
import { useExplorer } from '../explorer.state'
import { countryName, formatDay } from '../labels'
import { CountryList } from './country-list'
import { DataTable } from './data-table'
import { Evolution, RankCaveat } from './evolution'
import { Graphic, type Choice } from './graphic'
import { Indicators } from './indicators'
import { Answer, MetricTitle } from './lead'
import { SearchButton } from './search-button'
import { ViewSwitch, YearControl } from './view'

// The shapes of the countries are asked for only on the way to the map.
const loadMap = () => import('../atlas/map')
const EuropeMap = lazy(async () => ({ default: (await loadMap()).EuropeMap }))

type DetailId = 'rank' | 'evolution' | 'table' | 'source' | 'indicators'
/** `takesFocus` when it was opened from above: the reader's place moves to it. From its own row, the focus stays there. */
type Detail = { readonly id: DetailId; readonly takesFocus: boolean }

const PANEL = 'eurostat-detail'

/** Focuses a part of the result, with the source and the search above it still in view. */
function showResult(part: HTMLElement | null, bar: HTMLElement | null) {
  part?.focus({ preventScroll: true })
  bar?.scrollIntoView({ block: 'start' })
}

/**
 * One result at a time: the indicator, two figures and one graphic. Everything that explains or extends it waits in a
 * row of details below, one open at a time. The chart and the map share the selection; hovering previews a year
 * without editing the URL.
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
  const [detail, setDetail] = useState<Detail | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLElement>(null)
  const answer = useRef<HTMLDivElement>(null)
  const details = useRef<HTMLElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const isOpening = useRef(false)

  // Only the chart previews a year, and a year under the pointer can outlive the series it belongs to.
  const shown = view === 'chart' && hover !== null && years.includes(hover) ? hover : year
  const retrieved = formatDay(series.retrieved)
  const { title } = metric
  const peerName = countryName(peer)
  const hasInvalidLink = Object.values(invalid).some(Boolean)
  const shared = { series, peer, metric }
  const destination: Destination = { peer, year: pinnedYear, isLive: live.shown }

  // `nearest` moves a short detail just into view and starts a tall one at the top, both with the row that opens them.
  useEffect(() => {
    if (!detail) return
    if (detail.takesFocus) panel.current?.focus({ preventScroll: true })
    details.current?.scrollIntoView({ block: 'nearest' })
  }, [detail])

  // A choice made in a detail changes the result above, so the detail closes and the reader is taken back there.
  const openFromIndex = (id: MetricId) => {
    setDetail(null)
    if (id === metric.id) showResult(top.current, bar.current)
    else isOpening.current = true
    setMetric(id)
  }
  // The header takes the focus once it names the new indicator, so that name is the one read out.
  useEffect(() => {
    if (!isOpening.current) return
    isOpening.current = false
    showResult(top.current, bar.current)
  }, [metric.id])

  const pickPeer = (geo: string) => {
    setDetail(null)
    setPeer(geo)
    showResult(answer.current, bar.current)
  }
  const pickYear = (next: number) => {
    setDetail(null)
    setYear(next)
    showResult(answer.current, bar.current)
  }

  const entries: readonly {
    readonly id: DetailId
    readonly label: string
    /** Used where the row has room for it. */
    readonly wideLabel?: string
  }[] = [
    { id: 'rank', label: t`Clasament` },
    { id: 'evolution', label: t`Distanță` },
    { id: 'table', label: t`Tabel`, wideLabel: t`Tabel și CSV` },
    { id: 'source', label: t`Sursa` },
    { id: 'indicators', label: t`Indicatori` },
  ]

  return (
    <div className="@container/comparison">
      {/* The room at the end keeps the last line clear of the fixed Feedback button. */}
      <div className="mx-auto w-full max-w-6xl px-4 pb-28 @xl/comparison:px-6 @3xl/comparison:pt-1">
        <div ref={bar} className="flex scroll-mt-2 items-center justify-between gap-3 border-b">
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
            onOpened={() => showResult(top.current, bar.current)}
          />
        </div>

        <header
          ref={top}
          tabIndex={-1}
          role="group"
          aria-label={title}
          className="pt-1 focus:outline-none @3xl/comparison:flex @3xl/comparison:items-center @3xl/comparison:justify-between @3xl/comparison:gap-8 @3xl/comparison:pt-3"
        >
          <MetricTitle metric={metric} onSelect={setMetric} />
          <div className="mt-1 flex shrink-0 items-center justify-between gap-2 @3xl/comparison:mt-0 @3xl/comparison:gap-3">
            <YearControl year={year} years={years} onYear={setYear} />
            <ViewSwitch view={view} onView={setView} onApproachMap={() => void loadMap()} />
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
          <div className="mt-3 flex flex-wrap items-center gap-x-4 border-l-2 border-primary bg-muted/50 px-3 py-1 text-sm">
            <p role="status">
              <Trans>
                Anul {missingYear} nu există în datele acestui indicator. Este afișat {year}.
              </Trans>
            </p>
            <Button
              variant="link"
              className="h-11 px-0 text-primary underline underline-offset-4 sm:h-9"
              onClick={() => {
                setYear(year)
                // The button leaves with the notice.
                answer.current?.focus({ preventScroll: true })
              }}
            >
              <Trans>Alege {year}</Trans>
            </Button>
          </div>
        )}

        <Answer
          {...shared}
          ref={answer}
          year={shown}
          settled={hover === null}
          onPeer={setPeer}
          onYear={setYear}
          onRank={() => setDetail({ id: 'rank', takesFocus: true })}
        />

        <div className="mt-3 min-w-0 @3xl/comparison:mt-5">
          {view === 'map' ? (
            <Suspense
              fallback={
                <p className="flex h-88 items-center justify-center text-sm text-muted-foreground @3xl/comparison:h-124">
                  <Trans>Se încarcă harta…</Trans>
                </p>
              }
            >
              <EuropeMap {...shared} year={year} onPeer={setPeer} />
            </Suspense>
          ) : (
            <Graphic
              {...shared}
              year={year}
              shown={shown}
              choice={choice}
              onChoice={setChoice}
              onYear={setYear}
              onHover={setHover}
            />
          )}
        </div>

        {live.shown ? (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-l-2 border-primary bg-muted/50 px-3 py-2 text-sm">
            <p>
              <Trans>Linkul deschide copia salvată. Trimite CSV-ul pentru valorile afișate acum.</Trans>
            </p>
            <CsvButton metric={metric} series={series} isLive />
          </div>
        ) : null}

        {/* The scroll margins keep an opened detail clear of the phone's dock and of the Feedback button. */}
        <section ref={details} aria-label={t`Detalii`} className="mt-6 scroll-mb-28 scroll-mt-2 border-t">
          <div className="-mx-1.5 flex flex-wrap justify-between @xl/comparison:mx-0 @xl/comparison:justify-start @xl/comparison:gap-x-6">
            {entries.map(({ id, label, wideLabel }) => {
              const open = detail?.id === id
              return (
                <button
                  key={id}
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? PANEL : undefined}
                  onClick={() => setDetail(open ? null : { id, takesFocus: false })}
                  className={cn(
                    'flex h-11 shrink-0 items-center gap-1 border-b-2 px-1.5 text-[13px] font-medium hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @max-[23rem]/comparison:px-1 @max-[23rem]/comparison:text-xs @xl/comparison:px-0 @xl/comparison:text-sm',
                    open ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
                  )}
                >
                  <span className={wideLabel && '@xl/comparison:hidden'}>{label}</span>
                  {wideLabel ? <span className="hidden @xl/comparison:inline">{wideLabel}</span> : null}
                  <ChevronDown
                    className={cn('hidden size-3.5 @xl/comparison:block', open && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>
              )
            })}
          </div>

          {detail === null ? null : (
            <div
              ref={panel}
              id={PANEL}
              role="region"
              tabIndex={-1}
              aria-label={entries.find(({ id }) => id === detail.id)?.label}
              className="pt-5 focus:outline-none"
            >
              {detail.id === 'rank' ? (
                <>
                  <CountryList {...shared} year={year} onPeer={pickPeer} />
                  <RankCaveat series={series} year={year} />
                </>
              ) : null}
              {detail.id === 'evolution' ? <Evolution {...shared} year={year} onYear={pickYear} /> : null}
              {detail.id === 'table' ? <DataTable {...shared} year={year} isLive={live.shown} /> : null}
              {detail.id === 'source' ? <SourceActions metric={metric} series={series} live={live} /> : null}
              {detail.id === 'indicators' ? (
                <Indicators current={metric.id} destination={destination} onSelect={openFromIndex} />
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
