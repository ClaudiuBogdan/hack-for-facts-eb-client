import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ChartColumn, Map as MapIcon, Table as TableIcon } from 'lucide-react'
import { mapViewerSettingsSearch, parseMapViewerDisplay, type MapViewerSettingsState } from '@/features/map-viewer/components/map-viewer-settings-search'
import type { MapViewerTarget } from '@/features/map-viewer/map/map-viewer-layers'
import { parseMapViewerOptions } from '@/features/map-viewer/model/map-viewer-options'
import type { MapViewerPageView } from '@/features/map-viewer/page/map-viewer-page-search'
import { MapViewerPageShell } from '@/features/map-viewer/page/map-viewer-public-page'
import { useMapViewerPage } from '@/features/map-viewer/page/use-map-viewer-page'
import { cn } from '@/lib/utils'
import { useViewerTop } from '../map-viewer/viewer-look.top'
import { DEFAULT_REPORT_SETTINGS, parseReportSearch, reportSeriesOf, withReportSearch, type AnalysisReportSettings, type ReportSearch } from './report.model'
import { AnalysisSettingsPopover } from './report.settings'
import { MapAnalysisReport } from './report.view'

/**
 * The prototype's two frames around the one report:
 *
 * - `public` (the default): the public map page's own shell (`MapViewerPageShell`, the look the owner approved), opened
 *   on its Analysis view, with the report where today's widgets are. Map, Table and the settings work as on the page.
 * - `editor` (`&mode=editor`): a sketch of the editor's side panel beside the report, with the author's „Setări
 *   analiză” in the report's head. The panel is a stand-in: only its width and the tabs matter here.
 *
 * The reader's choices are in the address, as they will be on the page: `aSeries`, `aVs`, `aScale`. The author's
 * settings are this page's state.
 */

/** The published TEST map on the dev API: Cheltuieli (3,186 UATs), Populație, and a series grouped by metropolitan area. */
const TEST_MAP_ID = '73dyMJXG1FLg'
const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

/** The window's height less the measured top and, below `md`, the bottom dock (as the map viewer prototype's frame). */
const HARNESS_FRAME =
  'h-[calc(100dvh_-_var(--viewer-top,0px)_-_var(--viewer-bottom,0px))] min-h-90 [--viewer-bottom:calc(4.5rem_+_env(safe-area-inset-bottom))] md:min-h-130 md:[--viewer-bottom:0px]'

// The router JSON-parses search values: `alt=1` arrives as a number, `alt=true` as a boolean.
const isOn = (value: unknown) => value === 1 || value === true || value === '1' || value === 'true'

type Search = Readonly<Record<string, unknown>>
type Mode = 'public' | 'editor'

function SwitchBar({ mode, alt }: Readonly<{ mode: Mode; alt: boolean }>) {
  const link = (label: string, active: boolean, change: (previous: Search) => Record<string, unknown>) => (
    <Link
      key={label}
      to="/development/$"
      params={{ _splat: 'map-analysis/report' }}
      search={(previous) => change(previous as Search) as never}
      className={cn('rounded border px-2 py-0.5 whitespace-nowrap', active ? 'bg-foreground text-background' : 'hover:bg-muted')}
    >
      {label}
    </Link>
  )
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-x-1.5 gap-y-1 border-b px-3 py-1 text-xs">
      <span className="text-muted-foreground">Mode</span>
      {link('Public page', mode === 'public', (previous) => ({ ...previous, mode: undefined }))}
      {link('Editor', mode === 'editor', (previous) => ({ ...previous, mode: 'editor' }))}
      <span className="ml-3 text-muted-foreground">Strip</span>
      {link('Design · every dot', !alt, (previous) => ({ ...previous, alt: undefined }))}
      {link('Alt · box and fences', alt, (previous) => ({ ...previous, alt: 1 }))}
    </div>
  )
}

interface ReportState {
  readonly reader: ReportSearch
  readonly write: (next: Partial<ReportSearch>) => void
  readonly settings: AnalysisReportSettings
  readonly setSettings: (settings: AnalysisReportSettings) => void
  readonly alt: boolean
}

/** The report for a frame: its own model (the report's series as the active one), the reader's and the author's choices. */
function useReport(state: ReportState, onShowOnMap: (target: MapViewerTarget, seriesId: string | undefined) => void, headAction?: (model: ReturnType<typeof useMapViewerPage>['model']) => ReactNode) {
  const { reader, write, settings, alt } = state
  // The series the address asks for, else the author's default, else (inside the model) the map's active series.
  const { model } = useMapViewerPage(TEST_MAP_ID, reader.seriesId ?? settings.defaultSeriesId)
  const report = (
    <MapAnalysisReport
      model={model}
      onSeriesChange={(seriesId) => write({ seriesId, scale: undefined })}
      versusId={reader.versusId}
      onVersusChange={(versusId) => write({ versusId })}
      scale={reader.scale}
      onScaleChange={(scale) => write({ scale })}
      onShowOnMap={(target) => onShowOnMap(target, model.activeSeriesId)}
      settings={settings}
      headAction={headAction?.(model)}
      stripVariant={alt ? 'box' : 'dots'}
      className="py-2 md:py-4"
    />
  )
  return { model, report }
}

function PublicFrame({ state }: Readonly<{ state: ReportState }>) {
  const search = useSearch({ strict: false }) as Search
  const navigate = useNavigate()
  const topRef = useRef<HTMLDivElement>(null)
  const topStyle = useViewerTop(topRef)
  const [view, setView] = useState<MapViewerPageView>('analysis')
  const [selected, setSelected] = useState<MapViewerTarget | null>(null)
  // The map's own settings, in the address as on the page: `series`, `outlines`, `labels`.
  const settings: MapViewerSettingsState = { seriesId: parseMapViewerOptions(search).seriesId, display: parseMapViewerDisplay(search) }
  const onSettingsChange = (next: MapViewerSettingsState) =>
    void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, ...mapViewerSettingsSearch(next) }), resetScroll: false, replace: true })
  const { model, body } = useMapViewerPage(TEST_MAP_ID, settings.seriesId)
  // „Arată pe hartă”: the map on the series the reader was analysing, the map view, the place selected. The page drops
  // a selection whenever the map's series changes (`SelectionScopeWatch`), so the place waits for the new series and is
  // selected once the map is ready on it — in this frame's effect, which runs after the watch's own.
  const [pending, setPending] = useState<{ readonly target: MapViewerTarget; readonly seriesId: string | undefined } | null>(null)
  const { report } = useReport(state, (target, seriesId) => {
    onSettingsChange({ ...settings, seriesId })
    setPending({ target, seriesId })
    setView('map')
  })
  const arrived = pending !== null && model.status === 'ready' && (pending.seriesId === undefined || model.activeSeriesId === pending.seriesId)
  useEffect(() => {
    if (!arrived || !pending) return
    setSelected(pending.target)
    setPending(null)
  }, [arrived, pending])

  return (
    <div ref={topRef} style={topStyle}>
      <MapViewerPageShell
        model={model}
        body={body}
        view={view}
        onViewChange={setView}
        settings={settings}
        onSettingsChange={onSettingsChange}
        selected={selected}
        onSelectedChange={setSelected}
        renderAnalysis={() => report}
        frameClassName={HARNESS_FRAME}
      />
    </div>
  )
}

const EDITOR_TABS = [
  { value: 'map', label: 'Hartă', icon: MapIcon },
  { value: 'table', label: 'Tabel', icon: TableIcon },
  { value: 'analysis', label: 'Analiză', icon: ChartColumn },
] as const

type EditorTab = (typeof EDITOR_TABS)[number]['value']

/** A stand-in for one of the editor panel's blocks: a name and a quiet box, nothing to operate. */
function PanelStub({ title, lines }: Readonly<{ title: string; lines: number }>) {
  return (
    <div className="border-t pt-4">
      <p className="text-sm font-semibold text-foreground/70">{title}</p>
      <div className="mt-2 space-y-2">
        {Array.from({ length: lines }, (_, index) => (
          <div key={index} className="h-12 rounded-md border bg-muted/40" />
        ))}
      </div>
    </div>
  )
}

function EditorFrame({ state }: Readonly<{ state: ReportState }>) {
  const topRef = useRef<HTMLDivElement>(null)
  const topStyle = useViewerTop(topRef)
  const [tab, setTab] = useState<EditorTab>('analysis')
  const [shown, setShown] = useState<MapViewerTarget | null>(null)
  const { model, report } = useReport(
    state,
    (target) => {
      setShown(target)
      setTab('map')
    },
    (reportModel) => (
      <AnalysisSettingsPopover settings={state.settings} onChange={state.setSettings} series={reportSeriesOf(reportModel)} hasGroups={(reportModel.activeGroupWorkspace?.groups.length ?? 0) > 0} />
    ),
  )
  const shownName = useMemo(() => {
    if (!shown) return undefined
    if (shown.kind === 'group') return model.activeGroupWorkspace?.groups.find((group) => group.id === shown.groupId)?.label ?? shown.groupId
    return `SIRUTA ${shown.siruta}`
  }, [model.activeGroupWorkspace, shown])

  return (
    <div ref={topRef} style={topStyle} className="flex flex-col lg:h-[calc(100dvh_-_var(--viewer-top,0px))] lg:min-h-130 lg:flex-row">
      {/* The editor's side panel, sketched: its width at 1024 px and up, its tabs and title on a phone. */}
      <aside className="shrink-0 border-b px-4 pt-3 pb-4 lg:w-[430px] lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-5">
        <div role="tablist" aria-label="Editor" className="grid grid-cols-3 border-b">
          {EDITOR_TABS.map((entry) => (
            <button
              key={entry.value}
              type="button"
              role="tab"
              aria-selected={tab === entry.value}
              onClick={() => setTab(entry.value)}
              className={cn(
                '-mb-px inline-flex h-10 items-center justify-center gap-2 border-b-2 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                tab === entry.value ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <entry.icon className="size-4" aria-hidden="true" />
              {entry.label}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xl font-semibold tracking-tight">{model.title || 'TEST public map viewer'}</p>
        <div className="mt-4 hidden space-y-4 lg:block" aria-hidden="true">
          <PanelStub title="Grupuri" lines={2} />
          <PanelStub title="Serie de date" lines={1} />
          <PanelStub title="Filtre de valori" lines={1} />
          <PanelStub title="Intervale" lines={1} />
          <p className="text-xs text-muted-foreground">Editor panel — a sketch, not part of this proposal.</p>
        </div>
      </aside>
      <div className="min-w-0 flex-1 px-3 pt-4 pb-24 md:px-8 md:pb-10 lg:overflow-y-auto lg:overscroll-contain" data-editor-pane="">
        {tab === 'analysis' ? (
          report
        ) : (
          <div className="grid min-h-64 place-items-center gap-3 border border-dashed p-6 text-center text-sm text-muted-foreground">
            <p>
              {tab === 'map' ? t`Aici este harta editorului.` : t`Aici este tabelul editorului.`}
              {tab === 'map' && shownName ? ` ${t`Selectat: ${shownName}.`}` : ''}
            </p>
            <button type="button" onClick={() => setTab('analysis')} className="h-9 border border-foreground/25 px-3 text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
              {t`Înapoi la Analiză`}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function ReportVariant() {
  const search = useSearch({ strict: false }) as Search
  const navigate = useNavigate()
  const mode: Mode = search.mode === 'editor' ? 'editor' : 'public'
  const [settings, setSettings] = useState<AnalysisReportSettings>(DEFAULT_REPORT_SETTINGS)
  const state: ReportState = {
    reader: parseReportSearch(search),
    // The search-merge rule: every key is returned, the report's own set.
    write: (next) =>
      void navigate({
        to: '.',
        search: (previous: Record<string, unknown>) => withReportSearch(previous, { ...parseReportSearch(previous), ...next }),
        resetScroll: false,
        replace: true,
      }),
    settings,
    setSettings,
    alt: isOn(search.alt),
  }
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <SwitchBar mode={mode} alt={state.alt} />
      {mode === 'editor' ? <EditorFrame state={state} /> : <PublicFrame state={state} />}
    </div>
  )
}
