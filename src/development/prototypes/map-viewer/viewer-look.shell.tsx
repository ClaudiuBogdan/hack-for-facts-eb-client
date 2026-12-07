import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { t } from '@lingui/core/macro'
import { ExternalLink } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdvancedMapAnalyticsPublicMapQuery } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'
import { MapViewerControls, type MapViewerView } from '@/features/map-viewer/components/map-viewer-controls'
import { MapViewerDetails } from '@/features/map-viewer/components/map-viewer-details'
import { MapViewerLegend, MapViewerSourceLine } from '@/features/map-viewer/components/map-viewer-legend'
import { MapViewerTable } from '@/features/map-viewer/components/map-viewer-table'
import { mapFrameSize, selectionScopeKey, shouldDropSelection, type MapViewerTarget } from '@/features/map-viewer/map/map-viewer-layers'
import { MapViewerMapLazy, MapViewerMapPlace } from '@/features/map-viewer/map/map-viewer-map-lazy'
import type { MapViewerModel } from '@/features/map-viewer/model/map-viewer-model'
import { DEFAULT_MAP_VIEWER_OPTIONS, type MapViewerOptions } from '@/features/map-viewer/model/map-viewer-options'
import { useMapViewerData } from '@/features/map-viewer/model/use-map-viewer-data'
import { cn } from '@/lib/utils'
import { resolveViewerBody, type ViewerBody } from './viewer-look.gate'

/**
 * The viewer composed for the owner's choice of look: model, control row, map or table, legend, details and source
 * line, with the layout as props. It keeps the selection, the view and the series in its own state (the page address
 * later).
 *
 * - The map and the table mount once the model's map state is the map's own (`resolveViewerBody`), so the empty →
 *   loaded change of the selection scope never drops a selection held from the address.
 * - The selection follows the map's rule (`shouldDropSelection` over `selectionScopeKey`) here too, for the table view,
 *   where no map is mounted to apply it.
 */

export type ControlsPlacement = 'head' | 'float'
/** `side`: beside the map from 1024 px; `below`: under it, full width, from 1024 px; `link`: the embed's link line. Below 1024 px a sheet, except `link`. */
export type DetailsPlacement = 'side' | 'below' | 'link'

export interface MapViewerPrototypeShellProps {
  readonly publicId: string
  readonly mode: 'page' | 'embed'
  readonly controls: ControlsPlacement
  readonly details: DetailsPlacement
  readonly options?: Partial<Omit<MapViewerOptions, 'seriesId' | 'view'>>
}

/** The page map's greatest height; on a narrow screen it follows the width (`mapFrameSize`). */
export const PAGE_MAP_HEIGHT = 520
/** The embed's whole frame, and its rows: title, control row and source line; the map takes the rest. */
export const EMBED_HEIGHT = 480
const EMBED_TITLE_HEIGHT = 36
const EMBED_CONTROLS_HEIGHT = 48
const EMBED_FOOTER_HEIGHT = 32
const EMBED_MAP_HEIGHT = EMBED_HEIGHT - EMBED_TITLE_HEIGHT - EMBED_CONTROLS_HEIGHT - EMBED_FOOTER_HEIGHT

/** The control row made smaller (under a mouse; the phone's own picker keeps its size). */
const COMPACT_CONTROLS = '[&_button]:h-8 [&_button]:px-2.5'

export function SelectionScopeWatch({ model, clear }: Readonly<{ model: MapViewerModel; clear: Dispatch<SetStateAction<MapViewerTarget | null>> }>) {
  const key = selectionScopeKey(model)
  const ready = model.status === 'ready'
  // Starts on the real key: this watch mounts behind the same gate as the map.
  const scope = useRef({ key, ready })
  useEffect(() => {
    const next = { key, ready }
    const drop = shouldDropSelection({ previous: scope.current, next })
    scope.current = next
    if (drop) clear(null)
  }, [key, ready, clear])
  return null
}

/** `addressSeriesId`: the series the page address asks for (A3's settings), used while no series was picked here. */
export function useViewerState(publicId: string, options: MapViewerPrototypeShellProps['options'], addressSeriesId?: string) {
  const [view, setView] = useState<MapViewerView>('map')
  const [seriesId, setSeriesId] = useState<string | undefined>(undefined)
  const [selected, setSelected] = useState<MapViewerTarget | null>(null)
  const model = useMapViewerData({ kind: 'public', publicId }, { ...DEFAULT_MAP_VIEWER_OPTIONS, ...options, view, seriesId: seriesId ?? addressSeriesId })
  // The same cache entry the model reads: the model's state is the map's own only when it is this very object.
  const { data: publicMap } = useAdvancedMapAnalyticsPublicMapQuery(publicId)
  const hasMapState = publicMap !== undefined && model.mapState === publicMap.lastSnapshot.config
  const body = resolveViewerBody({ status: model.status, hasMapState })
  return { model, body, view, setView, setSeriesId, selected, setSelected }
}

export type ViewerState = ReturnType<typeof useViewerState>

function BodyMessage({ body, height, fitWidth }: Readonly<{ body: Exclude<ViewerBody, 'viewer' | 'place'>; height: number; fitWidth: boolean }>) {
  const size = mapFrameSize({ height, fitWidth })
  return (
    <div className={cn('grid place-items-center bg-muted/20 p-4 text-center text-sm text-muted-foreground', size.className)} style={size.style}>
      {body === 'unavailable' ? t`This map does not exist or is no longer public.` : t`The map could not be loaded. Try again later.`}
    </div>
  )
}

/** The values failed while the map itself was read: a small mark and the words, beside the mounted viewer. */
export function ValuesFailed({ className }: Readonly<{ className?: string }>) {
  return (
    <p role="alert" className={cn('flex items-center gap-2 text-sm', className)}>
      <span className="size-2 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
      <span className="min-w-0 truncate">{t`The map could not be loaded. Try again later.`}</span>
    </p>
  )
}

export function Controls({
  state,
  options,
  onChanged,
  layout,
  size,
  floating,
  className,
}: Readonly<{
  state: ViewerState
  options: MapViewerPrototypeShellProps['options']
  onChanged?: () => void
  layout?: 'row' | 'sheet'
  size?: 'default' | 'compact'
  floating?: boolean
  className?: string
}>) {
  return (
    <MapViewerControls<never>
      layout={layout}
      size={size}
      floating={floating}
      view={state.view}
      onViewChange={(view) => {
        state.setView(view)
        onChanged?.()
      }}
      tableSwitch={options?.table ?? DEFAULT_MAP_VIEWER_OPTIONS.table}
      seriesSwitch={options?.seriesSwitch ?? DEFAULT_MAP_VIEWER_OPTIONS.seriesSwitch}
      series={state.model.series}
      activeSeriesId={state.model.activeSeriesId}
      onSeriesChange={(seriesId) => {
        state.setSeriesId(seriesId)
        onChanged?.()
      }}
      className={className}
    />
  )
}

/** The map or the table, behind the gate; `overlay` sits on the map (legend, floating controls). */
export function ViewerBodyArea({
  state,
  mode,
  height,
  overlay,
  tableClassName,
}: Readonly<{ state: ViewerState; mode: 'page' | 'embed'; height: number; overlay?: ReactNode; tableClassName?: string }>) {
  const { model, body, view, selected, setSelected } = state
  // The page's map follows the width on a narrow screen; the embed's frame is fixed.
  const fitWidth = mode === 'page'
  if (body === 'place') {
    return (
      <div className="relative">
        <MapViewerMapPlace height={height} fitWidth={fitWidth} />
        {overlay}
      </div>
    )
  }
  if (body !== 'viewer') return <BodyMessage body={body} height={height} fitWidth={fitWidth} />
  return (
    <>
      <SelectionScopeWatch model={model} clear={setSelected} />
      {view === 'table' ? (
        <div className={tableClassName} style={mode === 'embed' ? { height } : undefined}>
          <MapViewerTable model={model} mode={mode} height={mode === 'embed' ? EMBED_HEIGHT : height} selected={selected} onSelect={setSelected} />
        </div>
      ) : (
        <div className="relative">
          {/* A tap shows the tooltip only in the embed: on a page the details sheet shows the same. */}
          <MapViewerMapLazy model={model} height={height} fitWidth={fitWidth} selected={selected} onSelect={setSelected} tapTooltip={mode === 'embed'} />
          {overlay}
        </div>
      )}
    </>
  )
}

function PageHead({ model, showControls, children }: Readonly<{ model: MapViewerModel; showControls: boolean; children?: ReactNode }>) {
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 md:px-6">
      <div className="min-w-0 flex-1">
        {model.title ? (
          <h1 className="truncate text-xl font-semibold tracking-tight">{model.title}</h1>
        ) : (
          <Skeleton className="h-7 w-64 max-w-full" />
        )}
        {model.description ? <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{model.description}</p> : null}
      </div>
      {showControls ? children : null}
    </header>
  )
}

function PageShell({ publicId, controls, details, options }: Readonly<Omit<MapViewerPrototypeShellProps, 'mode'>>) {
  const state = useViewerState(publicId, options)
  const { model, body, view, selected, setSelected } = state
  // Not over the empty frame: before the map state there is nothing to name.
  const showLegend = (options?.legend ?? true) && view === 'map' && body === 'viewer'
  const floating = controls === 'float' && view === 'map' && body !== 'unavailable' && body !== 'error'
  const controlRow = <Controls state={state} options={options} className="w-full sm:w-auto" />

  const overlay = (
    <>
      {floating ? <div className={cn('absolute top-3 right-3 left-3 z-10 sm:right-auto', COMPACT_CONTROLS)}>{controlRow}</div> : null}
      {showLegend ? (
        <MapViewerLegend
          model={model}
          className="border-t px-4 py-3 md:absolute md:bottom-3 md:left-3 md:w-72 md:rounded-md md:border md:bg-background/95 md:p-3 md:shadow-sm"
        />
      ) : null}
    </>
  )
  const detailsPanel = <MapViewerDetails model={model} selected={selected} onClose={() => setSelected(null)} className={details === 'side' ? 'lg:absolute lg:inset-0 lg:w-auto' : 'w-full border-t border-l-0'} />

  return (
    <div className="flex flex-col">
      {/* The floating row has no map to float on in the table view, nor when the map cannot be read: then it is in the head. */}
      <PageHead model={model} showControls={!floating}>
        {controlRow}
      </PageHead>
      <div className="flex flex-col lg:flex-row">
        <div className="min-w-0 flex-1">
          <ViewerBodyArea state={state} mode="page" height={PAGE_MAP_HEIGHT} overlay={overlay} tableClassName="px-4 py-3 md:px-6" />
        </div>
        {/* Below 1024 px the details are a sheet, and this place stays empty. */}
        {details === 'side' && selected ? <div className="relative lg:w-80 lg:shrink-0">{detailsPanel}</div> : null}
      </div>
      {details === 'below' && selected ? detailsPanel : null}
      {body === 'viewer' && model.status === 'error' ? <ValuesFailed className="border-t px-4 py-2 md:px-6" /> : null}
      <MapViewerSourceLine model={model} className="border-t px-4 py-2 md:px-6" />
    </div>
  )
}

function EmbedShell({ publicId, options }: Readonly<Pick<MapViewerPrototypeShellProps, 'publicId' | 'options'>>) {
  const state = useViewerState(publicId, options)
  const { model, body, view, selected } = state
  const showLegend = (options?.legend ?? true) && view === 'map' && body === 'viewer'
  const showTitle = options?.title ?? true
  const titleHeight = showTitle ? EMBED_TITLE_HEIGHT : 0
  const mapHeight = EMBED_MAP_HEIGHT + EMBED_TITLE_HEIGHT - titleHeight

  return (
    <div className="flex flex-col overflow-hidden bg-background" style={{ height: EMBED_HEIGHT }}>
      {showTitle ? (
        <div className="flex items-center px-3" style={{ height: EMBED_TITLE_HEIGHT }}>
          {model.title ? <p className="truncate text-sm font-semibold">{model.title}</p> : <Skeleton className="h-4 w-48 max-w-full" />}
        </div>
      ) : null}
      <div className={cn('flex items-center px-3', COMPACT_CONTROLS)} style={{ height: EMBED_CONTROLS_HEIGHT }}>
        <Controls state={state} options={options} className="w-full" />
      </div>
      <ViewerBodyArea
        state={state}
        mode="embed"
        height={mapHeight}
        tableClassName="flex min-h-0 flex-col px-3 pb-2"
        overlay={
          showLegend ? (
            <MapViewerLegend model={model} className="absolute bottom-2 left-2 max-w-56 rounded-md border bg-background/95 p-2 shadow-sm" />
          ) : null
        }
      />
      <div className="flex items-center gap-3 border-t px-3" style={{ height: EMBED_FOOTER_HEIGHT }}>
        {body === 'viewer' && model.status === 'error' ? (
          <ValuesFailed className="min-w-0 flex-1 text-xs" />
        ) : (
          <MapViewerSourceLine model={model} className="min-w-0 flex-1 flex-nowrap overflow-hidden [&>span]:truncate" />
        )}
        {/* A click's details, in an embed: the full page, in a new tab (never navigated inside the frame). */}
        {selected ? (
          <a
            href={`/maps/public/${publicId}`}
            target="_blank"
            rel="noopener"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t`Open on Transparenta.eu`}
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </div>
  )
}

export function MapViewerPrototypeShell({ mode, ...props }: Readonly<MapViewerPrototypeShellProps>) {
  return mode === 'embed' ? <EmbedShell publicId={props.publicId} options={props.options} /> : <PageShell {...props} />
}
