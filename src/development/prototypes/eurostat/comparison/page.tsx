import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { MetricId } from '@/features/eurostat/model'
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

/** The least height keeps the page from shrinking under the tabs when a short detail follows a long one. */
const PANEL = 'mt-5 min-h-80'

/** Focuses a part of the result, with the source and the search above it still in view. */
function showResult(part: HTMLElement | null, bar: HTMLElement | null) {
  part?.focus({ preventScroll: true })
  bar?.scrollIntoView({ block: 'start' })
}

type ProvenanceProps = { readonly retrieved: string; readonly isLive: boolean }

/** Where the values come from, and whether they were just retrieved or are the saved copy. */
function Provenance({ retrieved, isLive }: ProvenanceProps) {
  return isLive ? (
    <Trans>Eurostat · preluat la {retrieved}</Trans>
  ) : (
    <Trans>Eurostat · copie din {retrieved}</Trans>
  )
}

/**
 * One result at a time: the indicator, two figures and one graphic. Everything that explains or extends it is in the
 * tabs below, the ranking first. The chart and the map share the selection.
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
  // Kept here, so a look at the map does not undo it.
  const [choice, setChoice] = useState<Choice | null>(null)
  const [detail, setDetail] = useState<DetailId>('rank')
  const bar = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLElement>(null)
  const answer = useRef<HTMLDivElement>(null)
  const details = useRef<HTMLDivElement>(null)
  const rankPanel = useRef<HTMLDivElement>(null)
  const isOpening = useRef(false)

  const retrieved = formatDay(series.retrieved)
  const { title } = metric
  const peerName = countryName(peer)
  const hasInvalidLink = Object.values(invalid).some(Boolean)
  const shared = { series, peer, metric }
  const destination: Destination = { peer, year: pinnedYear, isLive: live.shown }

  // The place in the ranking, above, leads to the whole ranking.
  const openRank = () => {
    // Rendered at once: a hidden panel can neither take the focus nor be measured.
    flushSync(() => setDetail('rank'))
    rankPanel.current?.focus({ preventScroll: true })
    // `nearest` moves a short ranking just into view and starts a tall one at the top, both with the tabs.
    details.current?.scrollIntoView({ block: 'nearest' })
  }

  // A choice made in a detail changes the result above, so the reader is taken back there. The tab stays open.
  const openFromIndex = (id: MetricId) => {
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
    setPeer(geo)
    showResult(answer.current, bar.current)
  }
  const pickYear = (next: number) => {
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
        <div
          ref={bar}
          className="flex scroll-mt-2 items-center justify-between gap-3 border-b py-1.5 @3xl/comparison:py-3"
        >
          <p className="flex min-w-0 flex-col gap-y-0.5 @3xl/comparison:flex-row @3xl/comparison:items-center @3xl/comparison:gap-x-3">
            <span className="text-sm leading-5 font-semibold @5xl/comparison:text-base @5xl/comparison:leading-5">
              <Trans>România în Europa</Trans>
            </span>
            <span className="text-xs tracking-normal text-muted-foreground tabular-nums @3xl/comparison:border-l @3xl/comparison:border-foreground/25 @3xl/comparison:pl-3 @5xl/comparison:text-[13px]">
              {/* The narrowest phones have no room for the month's name on one line. */}
              <span className="@max-[23rem]/comparison:hidden">
                <Provenance retrieved={retrieved} isLive={live.shown} />
              </span>
              <span className="@min-[23rem]/comparison:hidden">
                <Provenance retrieved={formatDay(series.retrieved, 'numeric')} isLive={live.shown} />
              </span>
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

        <Answer {...shared} ref={answer} year={year} onPeer={setPeer} onYear={setYear} onRank={openRank} />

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
            <Graphic {...shared} year={year} choice={choice} onChoice={setChoice} onYear={setYear} />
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

        {/* The scroll margins keep the ranking clear of the phone's dock and of the Feedback button. */}
        <Tabs
          ref={details}
          value={detail}
          onValueChange={(value) => {
            const picked = entries.find(({ id }) => id === value)
            if (picked) setDetail(picked.id)
          }}
          className="mt-6 scroll-mb-28 scroll-mt-2"
        >
          {/* The line keeps to the page's margins; on a phone the tabs reach past them for wider targets. */}
          <div className="border-b">
            <TabsList
              aria-label={t`Detalii`}
              className="-mx-1.5 -mb-px flex h-auto flex-wrap justify-between rounded-none bg-transparent p-0 @xl/comparison:mx-0 @xl/comparison:justify-start @xl/comparison:gap-x-6"
            >
              {entries.map(({ id, label, wideLabel }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="h-11 shrink-0 rounded-none border-b-2 border-transparent px-1.5 text-[13px] transition-colors hover:text-primary focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none @max-[23rem]/comparison:px-1 @max-[23rem]/comparison:text-xs @xl/comparison:px-0 @xl/comparison:text-sm"
                >
                  <span className={wideLabel && '@xl/comparison:hidden'}>{label}</span>
                  {wideLabel ? <span className="hidden @xl/comparison:inline">{wideLabel}</span> : null}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {/* From `md`, where the fixed Feedback button appears, its width stays free beside the last column's values. */}
          <TabsContent ref={rankPanel} value="rank" className={`${PANEL} md:max-w-[calc(100%-11rem)]`}>
            <CountryList {...shared} year={year} onPeer={pickPeer} />
            <RankCaveat series={series} year={year} />
          </TabsContent>
          <TabsContent value="evolution" className={PANEL}>
            <Evolution {...shared} year={year} onYear={pickYear} />
          </TabsContent>
          <TabsContent value="table" className={PANEL}>
            <DataTable {...shared} year={year} isLive={live.shown} />
          </TabsContent>
          <TabsContent value="source" className={PANEL}>
            <SourceActions metric={metric} series={series} live={live} />
          </TabsContent>
          <TabsContent value="indicators" className={PANEL}>
            <Indicators current={metric.id} destination={destination} onSelect={openFromIndex} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
