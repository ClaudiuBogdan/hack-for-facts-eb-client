import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { ChartColumn } from 'lucide-react'
import { PopulationMethodologyNote } from '@/components/normalization/population-methodology-note'
import { Button } from '@/components/ui/button'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useMediaQuery } from '@/hooks/use-media-query'
import { publicMapQueryKey } from '@/features/advanced-map-analytics/hooks/public-map-read'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { cn } from '@/lib/utils'
import { MapViewerAboutDialog, type MapViewerAboutAt } from '../components/map-viewer-about-dialog'
import { MapViewerControls, type MapViewerViewOption } from '../components/map-viewer-controls'
import { MapViewerDescription } from '../components/map-viewer-description'
import { MapViewerDetails } from '../components/map-viewer-details'
import { MapViewerLegend, MapViewerSourceLine } from '../components/map-viewer-legend'
import { MapViewerOptionsSheet } from '../components/map-viewer-options-sheet'
import { COLUMN_BOX, MapViewerOverlayFrame } from '../components/map-viewer-overlay-frame'
import { MapViewerZoomControls } from '../components/map-viewer-zoom-controls'
import { MapViewerSettings, MapViewerSettingsButton, MapViewerSettingsPanel } from '../components/map-viewer-settings-panel'
import type { MapViewerSettingsState } from '../components/map-viewer-settings-search'
import { MapViewerTable, useMapViewerUatNames } from '../components/map-viewer-table'
import { MapViewerTitleCard, type MapViewerScrimStrength, type MapViewerTitleLook } from '../components/map-viewer-title-card'
import { mapViewerTitleMeta } from '../components/map-viewer-title-meta'
import { selectionScopeKey, type MapViewerStartView, type MapViewerTarget } from '../map/map-viewer-layers'
import { MapViewerMapLazy, MapViewerMapPlace } from '../map/map-viewer-map-lazy'
import type { MapViewerMapProps } from '../map/map-viewer-map'
import { createMapViewerZoomHandle } from '../map/map-viewer-zoom'
import { resolveUnusualK } from '@/features/map-analysis/components/unusual-k'
import type { MapAnalysisReader, MapAnalysisShowTarget } from '@/features/map-analysis/components/map-analysis-report'
import { mapSeriesIdOf, resolveAnalysisSeriesId } from '../model/map-analysis-input'
import { isActiveSeriesRefused, type MapViewerModel } from '../model/map-viewer-model'
import { isFailedMapValuesQuery } from '../model/map-viewer-values-queries'
import { MapViewerAnalysis, type MapViewerAnalysisProps } from './map-viewer-analysis'
import type { ViewerBody } from './map-viewer-body'
import { MapViewerPageActions } from './map-viewer-page-actions'
import {
  createMapViewerViewportWriter,
  mapViewerStartViewOf,
  parseMapViewerPageSearch,
  selectionKeyOf,
  settleMapViewerPageSelection,
  withMapViewerPageAnalysis,
  withMapViewerPageSelection,
  withMapViewerPageSeries,
  withMapViewerPageSettings,
  withMapViewerPageView,
  withMapViewerPageViewport,
  withoutMapViewerPageViewport,
  type MapViewerPageSelectionScope,
  type MapViewerSelectionPlacement,
  type MapViewerPageView,
} from './map-viewer-page-search'
import { publicMapDocumentTitle } from './map-viewer-public-head'
import { MapViewerPublicPagePending, PAGE_FRAME } from './map-viewer-public-page-pending'
import { MapAnalyticsPublicMapUnavailable } from './map-viewer-public-unavailable'
import { useMapViewerPage } from './use-map-viewer-page'

/**
 * The public map page (`/maps/public/$mapId`) on the viewer, in the look the owner approved on the prototype (A3, 7
 * Dec): the map fills the page under its top, edge to edge, and everything else floats on it.
 *
 * - Top left, the editorial title (card 2): the title, the description as one line, „More" opening „About this map";
 *   on a phone, a bar across the frame's top, edge to edge, with the title and the options button.
 * - Top right from `md`, Map | Table | Analysis and the settings button, each floating on its own (no card); the
 *   details under them. The settings panel: the series as a quiet list, the group set read-only with the Outlines and
 *   Names switches, the page's actions (copy the link, an editable copy) and „About this map". On a phone the same
 *   settings are in the options sheet, under the view switch.
 * - Bottom left the legend card, whose last line (from `md`) is the source and the Notes marker.
 * - The frame fills the window under the data notice: the app shell makes this page's main area at least the window's
 *   height (`isFullHeightPage`) and the page is a flex column whose frame takes the rest (`flex-1`), on a phone too (down
 *   to the bottom dock): the chip at the top, the legend at the bottom, the map between them. Plain CSS: the server's HTML has the final sizes, and hydration never changes them.
 * - Romania is fitted into the frame; the cards float over its corners. The table fills the same frame under the same
 *   cards. From `md` the analysis report reads as the site's other pages (owner, round 11): one centred column
 *   (`MapViewerOverlayFrame`'s `column`), while the title and the controls stay where the Map and Table views have them
 *   (owner, round 12), so a switch of view moves neither.
 *
 * Everything the reader chooses is in the address (`parseMapViewerPageSearch`): the view, the series, the outlines
 * and names, and the selected UAT (`selectedSiruta`, today's key) or group. `MapViewerPageShell` is the look itself,
 * controlled; the prototype composes it with its own options.
 */

/** A card floating on the map: a light, slightly see-through ground and a soft shadow. */
const CARD = 'rounded-lg bg-background/90 shadow-md ring-1 ring-foreground/5 backdrop-blur'
/** The details' own card, placed by the frame's column (under the controls) rather than on the map's corner. */
const DETAILS_CARD = 'static max-h-none min-h-0 w-full max-w-none rounded-lg border-0 bg-background/95 p-3 shadow-md ring-1 ring-foreground/5 backdrop-blur'
/** The page map's greatest height before the frame is measured; on a narrow screen it follows the width. */
const PAGE_MAP_HEIGHT = 520

/**
 * The Analysis view, memoised on stable props so a page render that changes none of them (the model's hydration flag,
 * the frame's measure of its cards) does not render the report again. Its code is part of the page's, not a lazy chunk
 * (56.7 KB, 17.7 KB gzip, measured 8 Dec): a boundary still waiting for that chunk at hydration is rendered again by
 * any context change above it (on a phone, right after hydrating), and React then drops the server's sections for its
 * fallback until the chunk arrives (Task 4 review, I-1).
 */
const MapViewerAnalysisSlot = memo(function MapViewerAnalysisSlot(props: Readonly<MapViewerAnalysisProps>) {
  return <MapViewerAnalysis {...props} />
})

interface AboutOpen {
  readonly at: MapViewerAboutAt
  readonly opener: HTMLElement
}

/**
 * Drops a selection the map's state no longer holds (another group set, view type, series), in every view, as the map
 * does; a selection placed with its new state in one address change stays (`settleMapViewerPageSelection`).
 * `takePlacement` hands over what the page placed itself („Show on map”), once: honoured when the selection and the
 * series are those it placed.
 */
export function SelectionScopeWatch({
  model,
  selected,
  clear,
  takePlacement,
  settling = false,
}: Readonly<{
  model: MapViewerModel
  selected?: MapViewerTarget | null
  clear: (target: null) => void
  takePlacement?: () => MapViewerSelectionPlacement | null
  /** The Analysis view has not settled its series yet (the places' names are on their way): not the reader's scope yet. */
  settling?: boolean
}>) {
  const key = selectionScopeKey(model)
  const ready = model.status === 'ready'
  const selection = selectionKeyOf(selected)
  const seriesId = model.activeSeriesId
  // Starts on the real key: this watch mounts behind the same gate as the map.
  const scope = useRef<MapViewerPageSelectionScope>({ key, ready: ready && !settling, selection, seenReady: ready && !settling })
  useEffect(() => {
    const placement = takePlacement?.() ?? null
    const placedByPage = placement !== null && placement.selection === selection && placement.seriesId === seriesId
    // Until the scope is first ready, an Analysis view still settling its series is not the reader's scope yet.
    const settledReady = ready && !(settling && !scope.current.seenReady)
    const settled = settleMapViewerPageSelection(scope.current, { key, ready: settledReady, selection }, placedByPage)
    scope.current = settled.scope
    if (settled.drop) clear(null)
  }, [key, ready, selection, seriesId, clear, takePlacement, settling])
  return null
}

/** The values failed while the map itself was read: a small mark and the words. */
export function ValuesFailed({ className }: Readonly<{ className?: string }>) {
  return (
    <p role="alert" className={cn('flex items-center gap-2 text-sm', className)}>
      <span className="size-2 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
      <span className="min-w-0 truncate">{t`The map could not be loaded.`}</span>
    </p>
  )
}

/**
 * A failed values request, in every view and at every width: what failed, and a retry of the failed requests behind it
 * (the series data, the population and its shapes; `isFailedMapValuesQuery`). In the map view it is a card in the
 * middle of the map, where „Loading data…" was (owner, 29 Dec).
 */
function ValuesFailedState({ mapViewType, className }: Readonly<{ mapViewType: MapViewerModel['mapViewType']; className?: string }>) {
  const queryClient = useQueryClient()
  const retry = () => void queryClient.refetchQueries({ type: 'active', predicate: (query) => isFailedMapValuesQuery(query, mapViewType) })
  return (
    <div data-testid="values-failed" className={cn('grid place-items-center gap-3 py-12 text-center', className)}>
      <ValuesFailed className="justify-center" />
      <Button type="button" variant="outline" size="sm" onClick={retry}>
        {t`Try again`}
      </Button>
    </div>
  )
}

export interface MapViewerPageShellProps {
  readonly model: MapViewerModel
  readonly body: ViewerBody
  readonly view: MapViewerPageView
  readonly onViewChange: (view: MapViewerPageView) => void
  /** The settings panel's choices; `onSettingsChange` writes them back. */
  readonly settings: MapViewerSettingsState
  readonly onSettingsChange: (settings: MapViewerSettingsState) => void
  readonly selected: MapViewerTarget | null
  readonly onSelectedChange: (target: MapViewerTarget | null) => void
  /** The third view, Analysis (the public page's), drawn only while it is shown; without it, Map | Table. */
  readonly renderAnalysis?: () => ReactNode
  /** The page's own rows in the settings, above „About this map" (copy the link, an editable copy). */
  readonly actions?: ReactNode
  /** Under the source in „About this map". */
  readonly aboutNotes?: ReactNode
  readonly titleLook?: MapViewerTitleLook
  readonly scrim?: MapViewerScrimStrength
  /** The model the map and its legend are painted from (the prototype's dark palette); the model by default. */
  readonly mapModel?: MapViewerModel
  /** A description in place of the map's own (the prototype's long sample). */
  readonly description?: string
  /** The map's first view (today's links' `mapCenter` / `mapZoom`): no first fit; left out, Romania is fitted. */
  readonly startView?: MapViewerStartView
  /** Where the reader moved the map (the page writes it to the address). */
  readonly onViewportChange?: MapViewerMapProps['onViewportChange']
  /** The frame's height in place of the page's column (`PAGE_FRAME`): the prototype's harness sizes it itself. */
  readonly frameClassName?: string
  /** The map's zoom buttons (on by default; an embed may turn them off). */
  readonly zoomControls?: boolean
  /** After the zoom buttons' reset to the whole country: the page drops the view it keeps in the address. */
  readonly onViewportReset?: () => void
  /** What the page placed itself with a series („Show on map”), for the selection watch (`SelectionScopeWatch`). */
  readonly takePlacement?: () => MapViewerSelectionPlacement | null
  /** The Analysis view is still settling its series: the selection watch waits (`SelectionScopeWatch`). */
  readonly analysisSettling?: boolean
}

/** The A3 look, controlled: the frame, its floating cards, the settings, „About this map" and the phone's sheet. */
export function MapViewerPageShell({
  model,
  body,
  view,
  onViewChange,
  settings,
  onSettingsChange,
  selected,
  onSelectedChange,
  renderAnalysis,
  actions,
  aboutNotes,
  titleLook = 'editorial',
  scrim = 'strong',
  mapModel = model,
  description: descriptionOverride,
  frameClassName = PAGE_FRAME,
  startView,
  onViewportChange,
  zoomControls = true,
  onViewportReset,
  takePlacement,
  analysisSettling = false,
}: Readonly<MapViewerPageShellProps>) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerOpener, setDrawerOpener] = useState<HTMLElement | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  // The panel exists from `md` only (the phone has the sheet): a window made narrow closes it.
  const wide = useMediaQuery('(min-width: 768px)')
  const viewer = body === 'viewer'
  const panelOpen = settingsOpen && wide && viewer
  const [about, setAbout] = useState<AboutOpen | null>(null)
  const description = descriptionOverride ?? model.description
  // A page without the Analysis view shows the map for an address that asks for it.
  const shownView: MapViewerPageView = view === 'analysis' && !renderAnalysis ? 'map' : view
  const onMap = shownView === 'map'
  // The zoom buttons, in the server's HTML in place over the map (inert until the map attaches itself to them). The map
  // attaches itself also without them (an embed's): a view switch ends its move through it.
  const [zoomHandle] = useState(createMapViewerZoomHandle)
  const zoomShown = zoomControls && onMap && (body === 'viewer' || body === 'place')
  const close = useCallback(() => onSelectedChange(null), [onSelectedChange])
  const settingsProps = {
    model,
    display: settings.display,
    onSeriesChange: (seriesId: string) => onSettingsChange({ ...settings, seriesId }),
    onDisplayChange: (display: MapViewerSettingsState['display']) => onSettingsChange({ ...settings, display }),
    actions,
  }
  const extraView: MapViewerViewOption<'analysis'> | undefined = renderAnalysis
    ? { value: 'analysis', label: t`Analysis`, icon: <ChartColumn className="size-4" aria-hidden="true" /> }
    : undefined
  const controlsFor = (layout: 'row' | 'sheet', onChanged?: () => void) => (
    <MapViewerControls<'analysis'>
      layout={layout}
      size={layout === 'row' ? 'compact' : 'default'}
      floating={layout === 'row'}
      view={shownView}
      onViewChange={(next) => {
        // A move still gliding is ended first: the page writes where it got to with the view, in one address change.
        zoomHandle.settle()
        onViewChange(next)
        onChanged?.()
      }}
      extraView={extraView}
      // The series are chosen in the settings: no floating picker.
      seriesSwitch={false}
      series={model.series}
      activeSeriesId={model.activeSeriesId}
      onSeriesChange={(seriesId) => onSettingsChange({ ...settings, seriesId })}
      className={layout === 'row' ? 'gap-2 sm:gap-2' : undefined}
    />
  )

  const head = (
    <MapViewerTitleCard
      look={titleLook}
      // Over the map only: in the other views the scrim's fade would wash out their own controls.
      scrim={onMap ? scrim : 'none'}
      title={model.title}
      description={description}
      meta={viewer ? mapViewerTitleMeta(model) : undefined}
      onMore={(opener) => setAbout({ at: 'top', opener })}
      onOptions={(opener) => {
        setDrawerOpener(opener)
        setDrawerOpen(true)
      }}
    />
  )

  const details = selected ? <MapViewerDetails model={model} selected={selected} onClose={close} placement="overlay" className={DETAILS_CARD} /> : null
  const panel = panelOpen ? (
    <MapViewerSettingsPanel
      {...settingsProps}
      id={panelId}
      onClose={() => setSettingsOpen(false)}
      returnFocusTo={settingsButton}
      onAbout={(opener) => setAbout({ at: 'top', opener })}
      selection={selected ? <MapViewerDetails model={model} selected={selected} onClose={close} placement="inline" /> : undefined}
    />
  ) : undefined

  // The table and the analysis: a scroll box under the top cards (their rows never pass behind them), beside the
  // details card from 1024 px and the settings panel from `md`. The analysis, from `md`, in the frame's centred column
  // (`COLUMN_BOX`, whose reserve keeps the same cards clear); the table full width.
  const inColumn = shownView === 'analysis'
  const besideCards = (topClear: number, content: ReactNode) => (
    <div className="h-full bg-background">
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 overflow-auto overscroll-contain px-3 pb-12',
          inColumn ? COLUMN_BOX : ['md:px-4', selected && 'lg:pr-96', panelOpen && 'md:pr-93 lg:pr-93'],
        )}
        style={{ top: topClear }}
      >
        {content}
      </div>
    </div>
  )

  return (
    <div data-map-viewer-page="" data-map-viewer-type={viewer && onMap ? mapModel.mapViewType : undefined} className="flex flex-1 flex-col">
      <MapViewerOverlayFrame
        className={frameClassName}
        column={inColumn}
        head={head}
        controls={
          <div className="flex items-center gap-2">
            {controlsFor('row')}
            {viewer ? <MapViewerSettingsButton ref={settingsButton} open={panelOpen} panelId={panelId} onToggle={() => setSettingsOpen(!panelOpen)} /> : null}
          </div>
        }
        details={details}
        panel={panel}
        zoom={zoomShown ? <MapViewerZoomControls handle={zoomHandle} onReset={onViewportReset} /> : undefined}
        legend={
          viewer ? (
            <div className={cn(CARD, 'px-3 py-2 md:p-3', !onMap && 'hidden md:block md:py-1.5')}>
              {onMap ? <MapViewerLegend model={mapModel} rowBelowMd titleClassName="text-xs" /> : null}
              {/* The card's last line: the source and the Notes marker (on a phone, in the options sheet). */}
              <MapViewerSourceLine
                model={model}
                onNotes={(opener) => setAbout({ at: 'notes', opener })}
                className={cn('hidden gap-x-1 text-[11px] leading-tight md:flex', onMap && 'mt-2')}
              />
            </div>
          ) : null
        }
        body={({ fitPadding, topClear }) => {
          if (body === 'place') return <MapViewerMapPlace height={PAGE_MAP_HEIGHT} fill />
          if (body !== 'viewer') {
            return (
              <p className="grid h-full place-items-center p-4 text-center text-sm text-muted-foreground">
                {body === 'unavailable' ? t`This map does not exist or is no longer public.` : t`The map could not be loaded. Try again later.`}
              </p>
            )
          }
          return (
            <>
              <SelectionScopeWatch model={model} selected={selected} clear={close} takePlacement={takePlacement} settling={analysisSettling} />
              {onMap ? (
                <MapViewerMapLazy
                  model={mapModel}
                  height={PAGE_MAP_HEIGHT}
                  fill
                  fitPadding={fitPadding}
                  display={settings.display}
                  startView={startView}
                  onViewportChange={onViewportChange}
                  zoomControl={zoomHandle}
                  selected={selected}
                  onSelect={onSelectedChange}
                  tapTooltip={false}
                />
              ) : null}
              {onMap && model.status === 'error' ? (
                <div className={cn('pointer-events-none absolute inset-0 grid place-items-center', panelOpen && 'md:pr-93')}>
                  <ValuesFailedState mapViewType={model.mapViewType} className={cn(CARD, 'pointer-events-auto px-5 py-4')} />
                </div>
              ) : null}
              {onMap && model.status === 'ready' && isActiveSeriesRefused(model) ? (
                <div className={cn('pointer-events-none absolute inset-0 grid place-items-center', panelOpen && 'md:pr-93')}>
                  <p role="status" className={cn(CARD, 'px-5 py-4 text-sm')}>{t`Serie indisponibilă`}</p>
                </div>
              ) : null}
              {!onMap && model.status === 'error' ? besideCards(topClear, <ValuesFailedState mapViewType={model.mapViewType} className={inColumn ? 'md:max-w-5xl' : undefined} />) : null}
              {shownView === 'table' && model.status !== 'error'
                ? besideCards(topClear, <MapViewerTable model={model} mode="page" height={PAGE_MAP_HEIGHT} selected={selected} onSelect={onSelectedChange} />)
                : null}
              {shownView === 'analysis' && renderAnalysis && model.status !== 'error' ? besideCards(topClear, renderAnalysis()) : null}
            </>
          )
        }}
      />

      <MapViewerAboutDialog model={model} description={description} at={about?.at ?? null} opener={about?.opener} onClose={() => setAbout(null)}>
        {aboutNotes}
      </MapViewerAboutDialog>

      {/* The phone's one sheet: the view switch, the settings (as the panel's), the whole description, the source line. */}
      <MapViewerOptionsSheet open={drawerOpen} onOpenChange={setDrawerOpen} title={model.title || t`Options`} opener={drawerOpener}>
        <div className="space-y-4">
          {controlsFor('sheet', () => setDrawerOpen(false))}
          {viewer ? <MapViewerSettings {...settingsProps} /> : null}
          <MapViewerDescription markdown={description} clamp={false} className="border-t pt-4" />
          <MapViewerSourceLine model={model} className="border-t pt-3" />
        </div>
      </MapViewerOptionsSheet>
    </div>
  )
}

export interface MapViewerPublicPageProps {
  readonly publicId: string
  /** The page's address search, as the router hands it over (any value; read with defaults). */
  readonly search: Readonly<Record<string, unknown>>
  /** Writes the search: the updater gets the previous search and returns the next, every other key kept. */
  readonly onSearchChange: (update: (previous: Readonly<Record<string, unknown>>) => Record<string, unknown>) => void
  /** Called once the map turns out to be unavailable (a 404, also after it was shown): the route drops the map's head. */
  readonly onUnavailable?: () => void
  /** Called when the map is shown: the route makes the map's head if it had none (the map was read only since). */
  readonly onAvailable?: () => void
}

/** The route's page: the shell with the address's state, the Analysis view, the page's actions and the tab's title. */
export function MapViewerPublicPage({ publicId, search, onSearchChange, onUnavailable, onAvailable }: Readonly<MapViewerPublicPageProps>) {
  const { view, settings, selected, viewport, analysis } = parseMapViewerPageSearch(search)
  const onAnalysis = view === 'analysis'
  // The Analysis view's series (`resolveAnalysisSeriesId`), read from the model's values and then made the model's
  // active series, so the map, the table and the report show one series. Kept with the `series` it was resolved for; set
  // during the render (the render is done again at once, on the server too), never by an effect or a navigation.
  const [analysisChoice, setAnalysisChoice] = useState<{ readonly requested: string | undefined; readonly seriesId: string } | null>(null)
  const heldAnalysisSeriesId = analysisChoice !== null && analysisChoice.requested === settings.seriesId ? analysisChoice.seriesId : undefined
  const { model, body } = useMapViewerPage(publicId, onAnalysis ? (heldAnalysisSeriesId ?? settings.seriesId) : settings.seriesId)
  // The report's places (the view reads the same query): the default series counts only their values.
  const names = useMapViewerUatNames(model.mapViewType, onAnalysis)
  const analysisSeriesId = onAnalysis ? resolveAnalysisSeriesId(model, settings.seriesId, names) : undefined
  if (analysisSeriesId !== undefined && analysisSeriesId !== model.activeSeriesId && analysisSeriesId !== heldAnalysisSeriesId) {
    setAnalysisChoice({ requested: settings.seriesId, seriesId: analysisSeriesId })
  }
  const queryClient = useQueryClient()
  // The route's head names the map on the server path; after a client navigation the page names the tab itself.
  // An unavailable map (unpublished since the cache read it) no longer names the tab.
  // One not read yet has no name to give it.
  const unavailable = body === 'unavailable'
  const available = body === 'viewer'
  useClientDocumentTitle(model.title && available ? publicMapDocumentTitle(model.title, i18n) : null)
  useEffect(() => {
    if (unavailable) onUnavailable?.()
  }, [unavailable, onUnavailable])
  // The map shown (a republished map read after a cached 404, a read that failed and succeeded on its retry): the
  // route makes its head again if it had none (Astra r2 3).
  useEffect(() => {
    if (available) onAvailable?.()
  }, [available, onAvailable])
  const onSelectedChange = useCallback((target: MapViewerTarget | null) => onSearchChange((previous) => withMapViewerPageSelection(previous, target)), [onSearchChange])
  // The reader's moves go to the address, 300 ms after the last one (Astra 8); a pending one is written before the view
  // changes, and dropped when the page goes away (a late write would bring the reader back here).
  const onSearchChangeRef = useRef(onSearchChange)
  useEffect(() => {
    onSearchChangeRef.current = onSearchChange
  }, [onSearchChange])
  const [viewportWriter] = useState(() =>
    createMapViewerViewportWriter<{ readonly center: [number, number]; readonly zoom: number }>((viewport) =>
      onSearchChangeRef.current((previous) => withMapViewerPageViewport(previous, viewport)),
    ),
  )
  // Closed while the page is away (also between React's development remount): no write once the route has exited.
  useEffect(() => {
    viewportWriter.open()
    return () => viewportWriter.close()
  }, [viewportWriter])
  // The address the copied link holds: the page's own, with a move not written yet (Astra r2 5).
  const linkAddress = () => {
    const pending = viewportWriter.peek()
    if (!pending) return window.location.href
    return `${window.location.origin}${window.location.pathname}${stringifyAppSearch(withMapViewerPageViewport(search, pending))}`
  }

  const shownSeriesId = model.activeSeriesId
  const authorK = model.mapState.analysisReport.unusualK
  // Stable between renders that change none of them: the Analysis slot is memoised on them (`MapViewerAnalysisSlot`).
  const { versusId, scale, k } = analysis
  const reader = useMemo<MapAnalysisReader>(() => ({ seriesId: shownSeriesId, versusId, scale, k }), [k, scale, shownSeriesId, versusId])
  const onReaderChange = useCallback(
    (next: Partial<MapAnalysisReader>) =>
      onSearchChange((previous) => {
        const current = parseMapViewerPageSearch(previous).analysis
        const written = withMapViewerPageAnalysis(previous, {
          versusId: 'versusId' in next ? next.versusId : current.versusId,
          scale: 'scale' in next ? next.scale : current.scale,
          // The author's k is the default: choosing it again removes the key.
          k: 'k' in next ? (next.k === undefined || next.k === resolveUnusualK(undefined, authorK) ? undefined : next.k) : current.k,
        })
        // Another series chosen by the reader drops the selection in the same address change (Astra r2): the selection
        // watch may not be ready to drop it yet.
        if (next.seriesId === undefined) return written
        const withSeries = withMapViewerPageSeries(written, next.seriesId, shownSeriesId)
        return next.seriesId === shownSeriesId ? withSeries : withMapViewerPageSelection(withSeries, null)
      }),
    [authorK, onSearchChange, shownSeriesId],
  )
  // „Show on map”: the map view, on the series the report names, with the place or the group selected, in one address
  // change. The selection watch is told the page placed it, so the series change does not drop it, even when it is the
  // selection the address already held. The view the reader had zoomed to goes: the map opens fitted to the place or
  // the group's members (`shownFit`).
  const placement = useRef<MapViewerSelectionPlacement | null>(null)
  // What „Show on map” showed, for the map to open fitted to it (a place, a group's members) until the reader moves the
  // map (its view goes to the address) or resets it.
  const [shownFit, setShownFit] = useState<readonly string[] | null>(null)
  const takePlacement = useCallback(() => {
    const taken = placement.current
    placement.current = null
    return taken
  }, [])
  const onShowOnMap = useCallback(
    (target: MapAnalysisShowTarget) => {
      const selection: MapViewerTarget = target.kind === 'group' ? { kind: 'group', groupId: target.key } : { kind: 'uat', siruta: target.key }
      placement.current = { seriesId: target.seriesId, selection: selectionKeyOf(selection)! }
      const codes = target.kind === 'group' ? model.activeGroupWorkspace?.groups.find((group) => group.id === target.key)?.memberSirutaCodes : [target.key]
      setShownFit(codes && codes.length > 0 ? codes : null)
      onSearchChange((previous) =>
        withMapViewerPageSelection(withMapViewerPageView(withMapViewerPageSeries(withoutMapViewerPageViewport(previous), target.seriesId, shownSeriesId), 'map'), selection),
      )
    },
    [model.activeGroupWorkspace, onSearchChange, shownSeriesId],
  )

  if (body === 'unavailable' || body === 'error') {
    // A failed read is the map's own query: its retry reads the map again (the values have their own, `ValuesFailedState`).
    const retry = () => void queryClient.refetchQueries({ queryKey: publicMapQueryKey(publicId) })
    return <MapAnalyticsPublicMapUnavailable isNotFound={body === 'unavailable'} onRetry={retry} />
  }
  // Not read yet: the frame the route shows while it waits, never the views of an untitled map.
  if (body === 'place') return <MapViewerPublicPagePending />

  // Leaving Analysis on a series of the report's default rule that the map would not show for this address: the series
  // goes into the address with the view, so the map and the table stay on it.
  const seriesLeavingAnalysis = (next: MapViewerPageView) =>
    onAnalysis && next !== 'analysis' && shownSeriesId !== undefined && shownSeriesId !== mapSeriesIdOf(model.mapState, settings.seriesId) ? shownSeriesId : undefined

  return (
    <MapViewerPageShell
      model={model}
      body={body}
      view={view}
      onViewChange={(next) => {
        // A move not written yet goes with the view, in the same address change.
        const viewport = viewportWriter.take()
        const keptSeriesId = seriesLeavingAnalysis(next)
        onSearchChange((previous) => {
          const withSeries = keptSeriesId === undefined ? previous : withMapViewerPageSeries(previous, keptSeriesId, shownSeriesId)
          return withMapViewerPageView(viewport ? withMapViewerPageViewport(withSeries, viewport) : withSeries, next)
        })
      }}
      settings={settings}
      onSettingsChange={(next) =>
        onSearchChange((previous) => {
          const written = withMapViewerPageSettings(previous, next)
          // Another series from the settings drops the scale chosen for the one shown, as the report's own picker does,
          // and the selection, in the same address change.
          return next.seriesId === undefined || next.seriesId === settings.seriesId
            ? written
            : withMapViewerPageSelection(withMapViewerPageSeries(written, next.seriesId, shownSeriesId), null)
        })
      }
      selected={selected}
      onSelectedChange={onSelectedChange}
      startView={mapViewerStartViewOf(viewport, model.mapState) ?? (shownFit ? { fitSiruta: shownFit } : undefined)}
      onViewportChange={viewportWriter.schedule}
      onViewportReset={() => {
        // The reset may have cut a move short, whose end is still waiting to be written: dropped with the view.
        viewportWriter.cancel()
        setShownFit(null)
        onSearchChange(withoutMapViewerPageViewport)
      }}
      renderAnalysis={() => <MapViewerAnalysisSlot model={model} reader={reader} onReaderChange={onReaderChange} onShowOnMap={onShowOnMap} />}
      takePlacement={takePlacement}
      analysisSettling={onAnalysis && model.status === 'ready' && !names.ready}
      actions={<MapViewerPageActions model={model} address={linkAddress} />}
      aboutNotes={<PopulationMethodologyNote />}
    />
  )
}
