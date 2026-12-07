import { useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Maximize, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { MAP_VIEWER_ZOOM_IDLE, type MapViewerZoomHandle } from '../map/map-viewer-zoom'

/**
 * The map's zoom buttons (owner, 7 Dec): zoom in, zoom out, the whole country. One square group in the floating view
 * switch's skin (the page's ground, a hairline border, a small shadow), hairlines between the buttons; 40 px buttons on a
 * phone (touch), 32 px from `md`, where each has its name as a tooltip.
 *
 * In the server's HTML in place, inert until the map attaches itself (`handle`). A button the map cannot use now (the
 * zoom at its limit, the view already the whole country) is `aria-disabled`, not `disabled`: it keeps the keyboard's
 * focus (a reset pressed with Enter turns itself off and stays focused).
 */

export interface MapViewerZoomControlsProps {
  readonly handle: MapViewerZoomHandle
  /** After the map's reset: the page clears the view it wrote to the address. */
  readonly onReset?: () => void
  readonly className?: string
}

const BUTTON = cn(
  'relative size-10 rounded-none bg-background text-muted-foreground shadow-none md:size-8',
  'hover:bg-background hover:text-foreground focus-visible:z-10',
  'aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:text-muted-foreground',
)

function ZoomButton({
  label,
  enabled,
  onPress,
  divided,
  children,
}: Readonly<{ label: string; enabled: boolean; onPress: (event: MouseEvent<HTMLButtonElement>) => void; divided: boolean; children: ReactNode }>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-disabled={!enabled}
          onClick={(event) => {
            if (enabled) onPress(event)
          }}
          className={cn(BUTTON, divided && 'border-t border-border')}
        >
          {children}
        </Button>
      </TooltipTrigger>
      {/* No tooltip on a phone: there is no hover, and a tap shows the label's work at once. */}
      <TooltipContent side="left" className="hidden md:block">
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function MapViewerZoomControls({ handle, onReset, className }: Readonly<MapViewerZoomControlsProps>) {
  const state = useSyncExternalStore(handle.subscribe, handle.getState, () => MAP_VIEWER_ZOOM_IDLE)
  return (
    <TooltipProvider delayDuration={300}>
      <div data-map-zoom="" className={cn('flex flex-col border border-border bg-background shadow-sm', className)}>
        <ZoomButton label={t`Zoom in`} enabled={state.ready && state.canZoomIn} onPress={(event) => handle.zoomIn(event.nativeEvent)} divided={false}>
          <Plus className="size-4" aria-hidden="true" />
        </ZoomButton>
        <ZoomButton label={t`Zoom out`} enabled={state.ready && state.canZoomOut} onPress={(event) => handle.zoomOut(event.nativeEvent)} divided>
          <Minus className="size-4" aria-hidden="true" />
        </ZoomButton>
        <ZoomButton
          label={t`Show the whole country`}
          enabled={state.ready && state.canReset}
          onPress={() => {
            handle.reset()
            onReset?.()
          }}
          divided
        >
          <Maximize className="size-4" aria-hidden="true" />
        </ZoomButton>
      </div>
    </TooltipProvider>
  )
}
