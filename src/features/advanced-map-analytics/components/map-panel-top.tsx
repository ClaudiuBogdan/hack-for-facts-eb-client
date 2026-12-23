import { useEffect, useState, type Ref } from 'react'
import { BarChart3, Info, Map as MapIcon, PanelLeftClose, PanelLeftOpen, Table as TableIcon, TriangleAlert, type LucideIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { IconAction } from '@/features/maps-hub/components/maps-parts'
import { cn } from '@/lib/utils'
import type { AdvancedMapAnalyticsActiveView } from '@/schemas/advanced-map-analytics'

const TRACK = 'grid rounded-lg bg-muted p-1 text-sm'
const SEGMENT =
  'inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-8'
const SEGMENT_ON = 'bg-background font-medium text-foreground ring-1 ring-border'
const SEGMENT_OFF = 'text-muted-foreground hover:text-foreground'

/** Hartă, Tabel, Analiză: translated at render, never at import. */
function mapViews(): ReadonlyArray<readonly [AdvancedMapAnalyticsActiveView, string, LucideIcon]> {
  return [
    ['map', t`Map`, MapIcon],
    ['table', t`Table`, TableIcon],
    ['analytics', t`Analytics`, BarChart3],
  ]
}

/** The quiet segmented switch of what the page shows; the same words name the folded bar's icons. */
function MapViewSwitch({
  view,
  onView,
  className,
}: Readonly<{ view: AdvancedMapAnalyticsActiveView; onView: (view: AdvancedMapAnalyticsActiveView) => void; className?: string }>) {
  return (
    <div role="group" aria-label={t`What the page shows`} className={cn(TRACK, 'grid-cols-3', className)}>
      {mapViews().map(([key, label, Icon]) => (
        <button key={key} type="button" aria-pressed={view === key} onClick={() => onView(key)} className={cn(SEGMENT, view === key ? SEGMENT_ON : SEGMENT_OFF)}>
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * The top of the map editor's panel (R13, Task 12): the view switch and, from 1024 px, the button that folds the panel;
 * under them, one line that opens the data's warnings: amber when something is wrong, grey when there are only notes.
 * The title is in the editor's bar.
 */
export function MapPanelTop({
  view,
  onView,
  warningCount,
  noteCount,
  onOpenWarnings,
  panelId,
  onFold,
  foldButtonRef,
}: Readonly<{
  view: AdvancedMapAnalyticsActiveView
  onView: (view: AdvancedMapAnalyticsActiveView) => void
  warningCount: number
  /** Shown only when there are no warnings. */
  noteCount: number
  onOpenWarnings: () => void
  /** The panel's `aside`, which the fold button controls. */
  panelId: string
  /** Without it the panel does not fold (the phone overlay, the preview). */
  onFold?: () => void
  /** The fold button, which takes the focus back when the panel reopens. */
  foldButtonRef?: Ref<HTMLButtonElement>
}>) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-1">
        <MapViewSwitch view={view} onView={onView} className="flex-1" />
        {onFold ? (
          <IconAction ref={foldButtonRef} label={t`Hide the panel`} className="hidden lg:inline-flex" aria-controls={panelId} aria-expanded={true} onClick={onFold}>
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </IconAction>
        ) : null}
      </div>
      {warningCount + noteCount > 0 ? (
        <button
          type="button"
          onClick={(event) => {
            // Safari does not focus a clicked button, and the window gives the focus back to what had it.
            event.currentTarget.focus()
            onOpenWarnings()
          }}
          className={cn(
            '-mx-2 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8',
            warningCount > 0 ? 'text-status-partial-fg' : 'text-muted-foreground'
          )}
        >
          {warningCount > 0 ? <TriangleAlert className="size-4 shrink-0" aria-hidden="true" /> : <Info className="size-4 shrink-0" aria-hidden="true" />}
          {warningCount > 0
            ? plural(warningCount, { one: '# warning about the data', other: '# warnings about the data' })
            : plural(noteCount, { one: '# note about the data', other: '# notes about the data' })}
        </button>
      ) : null}
    </div>
  )
}

/**
 * The folded panel, at the top left of the map side from 1024 px: „Panel” reopens it and the three views stay one click
 * away at full width.
 */
export function MapPanelFoldedBar({
  view,
  onView,
  panelId,
  onOpen,
  openButtonRef,
  className,
}: Readonly<{
  view: AdvancedMapAnalyticsActiveView
  onView: (view: AdvancedMapAnalyticsActiveView) => void
  panelId: string
  onOpen: () => void
  /** „Panel”, which takes the focus when the panel folds. */
  openButtonRef?: Ref<HTMLButtonElement>
  className?: string
}>) {
  return (
    <div data-testid="map-panel-folded-bar" className={cn('absolute z-20 hidden items-center gap-1 rounded-lg border bg-background p-1 shadow-sm lg:flex', className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button ref={openButtonRef} variant="ghost" className="h-8 gap-1.5 px-2 font-normal" aria-controls={panelId} aria-expanded={false} onClick={onOpen}>
            <PanelLeftOpen className="size-4" aria-hidden="true" />
            {t`Panel`}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t`Show the panel`}</TooltipContent>
      </Tooltip>
      <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
      <div role="group" aria-label={t`What the page shows`} className="flex gap-0.5">
        {mapViews().map(([key, label, Icon]) => (
          <IconAction key={key} label={label} aria-pressed={view === key} onClick={() => onView(key)} className={cn('md:size-8', view === key && 'bg-muted text-foreground')}>
            <Icon className="size-4" aria-hidden="true" />
          </IconAction>
        ))}
      </div>
    </div>
  )
}

const PANEL_STORAGE_KEY = 'maps-editor-panel'

/**
 * Whether the map editor's panel is folded, remembered per browser. The server and the first render have it open; the
 * stored choice is read once the page is in the browser.
 */
// The panel's own state, beside the two parts that change it.
// eslint-disable-next-line react-refresh/only-export-components
export function useMapPanelFolded(): readonly [boolean, (folded: boolean) => void] {
  const [folded, setFoldedState] = useState(false)
  useEffect(() => {
    try {
      if (window.localStorage.getItem(PANEL_STORAGE_KEY) === 'folded') setFoldedState(true)
    } catch {
      // Storage refused (private mode, a policy): the panel stays open.
    }
  }, [])
  const setFolded = (next: boolean) => {
    setFoldedState(next)
    try {
      window.localStorage.setItem(PANEL_STORAGE_KEY, next ? 'folded' : 'open')
    } catch {
      // Not remembered; this page still folds.
    }
  }
  return [folded, setFolded]
}
