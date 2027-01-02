import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import type { MetricId } from '@/features/eurostat/model'
import type { Destination } from '../chart/opening'
import { SourceActions } from '../explorer.source'
import { useExplorer } from '../explorer.state'
import { countryName, formatDay } from '../labels'
import { usePublication } from '../publication'
import { CountryList } from './country-list'
import { DataTable } from './data-table'
import { Evolution, RankCaveat } from './evolution'
import { showHeading, showResult } from './focus'
import { Graphic, type Choice } from './graphic'
import { Indicators } from './indicators'
import { Answer, MetricTitle } from './lead'
import { SearchButton } from './search-button'
import { Details, Heading, Shell, type Detail } from './shell'
import { ViewSwitch, YearControl } from './view'

// The shapes of the countries are asked for only on the way to the map.
const loadMap = () => import('../atlas/map')
const EuropeMap = lazy(async () => ({ default: (await loadMap()).EuropeMap }))

type DetailId = 'rank' | 'evolution' | 'table' | 'source' | 'indicators'

/** From `md`, where the fixed Feedback button appears, its width stays free beside the last column's values. */
const RANK_PANEL = 'md:max-w-[calc(100%-11rem)]'

/** Where the values come from, and when: the published release, or the gallery's saved copy. */
function Provenance({ retrieved }: { readonly retrieved: string }) {
  return usePublication() === undefined ? (
    <Trans>Eurostat · copie din {retrieved}</Trans>
  ) : (
    <Trans>Eurostat · preluat la {retrieved}</Trans>
  )
}

/**
 * One result at a time: the indicator, two figures and one graphic. Everything that explains or extends it is in the
 * tabs below, the ranking first. The chart and the map share the selection.
 */
type DatasetView = {
  readonly back: ReactNode
  readonly code: string
  readonly source: ReactNode
  readonly series: ReactNode
}

export function ExplorerPage({ dataset }: { readonly dataset?: DatasetView }) {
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
  } = useExplorer(dataset?.code)
  // Kept here, so a look at the map does not undo it.
  const [choice, setChoice] = useState<Choice | null>(null)
  const [detail, setDetail] = useState<DetailId>('rank')
  const answer = useRef<HTMLDivElement>(null)
  const details = useRef<HTMLDivElement>(null)
  const rankPanel = useRef<HTMLDivElement>(null)
  const isOpening = useRef(false)

  const retrieved = formatDay(series.retrieved)
  const { title } = metric
  const peerName = countryName(peer)
  const hasInvalidLink = Object.values(invalid).some(Boolean)
  const shared = { series, peer, metric }
  const destination: Destination = { peer, year: pinnedYear }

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
    if (id === metric.id) showHeading()
    else isOpening.current = true
    setMetric(id)
  }
  // The header takes the focus once it names the new indicator, so that name is the one read out.
  useEffect(() => {
    if (!isOpening.current) return
    isOpening.current = false
    showHeading()
  }, [metric.id])

  const pickPeer = (geo: string) => {
    setPeer(geo)
    showResult(answer.current)
  }
  const pickYear = (next: number) => {
    setYear(next)
    showResult(answer.current)
  }

  const entries: readonly Detail<DetailId>[] = [
    {
      id: 'rank',
      label: t`Clasament`,
      panelRef: rankPanel,
      className: RANK_PANEL,
      content: (
        <>
          <CountryList {...shared} year={year} onPeer={pickPeer} />
          <RankCaveat series={series} year={year} />
        </>
      ),
    },
    {
      id: 'evolution',
      label: t`Distanță`,
      content: <Evolution {...shared} year={year} onYear={pickYear} />,
    },
    {
      id: 'table',
      label: t`Tabel`,
      wideLabel: t`Tabel și CSV`,
      content: (
        <>
          <DataTable {...shared} year={year} />
          {dataset?.series}
        </>
      ),
    },
    {
      id: 'source',
      label: t`Sursa`,
      content: (
        <>
          <SourceActions metric={metric} series={series} onReleaseOpened={showHeading} />
          {dataset?.source}
        </>
      ),
    },
    {
      id: 'indicators',
      label: t`Indicatori`,
      content: <Indicators current={metric.id} destination={destination} onSelect={openFromIndex} />,
    },
  ]

  return (
    <Shell
      back={
        dataset?.back ?? (
          <span className="text-sm leading-5 font-semibold @5xl/comparison:text-base @5xl/comparison:leading-5">
            <Trans>România în Europa</Trans>
          </span>
        )
      }
      provenance={<Provenance retrieved={retrieved} />}
      shortProvenance={<Provenance retrieved={formatDay(series.retrieved, 'numeric')} />}
      search={<SearchButton charts={{ current: metric.id, destination, onSelect: setMetric }} onOpened={showHeading} />}
    >
      <Heading
        label={title}
        title={<MetricTitle metric={metric} onSelect={setMetric} />}
        controls={
          <>
            <YearControl year={year} years={years} onYear={setYear} />
            <ViewSwitch view={view} onView={setView} onApproachMap={() => void loadMap()} />
          </>
        }
      />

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
                <Trans>Codul de țară din link nu poate fi folosit aici. Comparația este cu {peerName}.</Trans>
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
              showHeading()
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

      <Details ref={details} value={detail} details={entries} onValue={setDetail} />
    </Shell>
  )
}
