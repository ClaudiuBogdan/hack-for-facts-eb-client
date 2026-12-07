import { useMemo, useRef, useState } from 'react'
import type { MapViewerSettingsState } from '@/features/map-viewer/components/map-viewer-settings-search'
import type { MapViewerScrimStrength, MapViewerTitleLook } from '@/features/map-viewer/components/map-viewer-title-card'
import { DEFAULT_MAP_VIEWER_DISPLAY, type MapViewerTarget } from '@/features/map-viewer/map/map-viewer-layers'
import type { MapViewerPageView } from '@/features/map-viewer/page/map-viewer-page-search'
import { MapViewerPageShell } from '@/features/map-viewer/page/map-viewer-public-page'
import { useMapViewerPage } from '@/features/map-viewer/page/use-map-viewer-page'
import { withDarkPalette } from './viewer-look.dark'
import { useViewerTop } from './viewer-look.top'

/**
 * A3, the look the owner approved (rounds 2 to 7, 7 Dec), now the public page's own (`MapViewerPageShell`, Task 9):
 * this variant composes it with the prototype's options, so the prototype shows what the page shows.
 *
 * - `&card=1|2`: the title look (`editorial`, the owner's choice and the default; `refined`, a card).
 * - `&scrim=soft`: round 3's lighter scrim. `&dark=1`: the map and its legend in a dark palette, to judge the title's
 *   contrast. `&longdesc=1`: a long sample description.
 * - The view and the selection are the prototype's own state; the settings are in the address, as on the page. The
 *   page's own Analysis view and actions are not here.
 * - The frame's top is measured here (`useViewerTop`): it sits under the harness's bars, in a page the app shell does not
 *   size. The public page sizes it with CSS (a flex column the window's height).
 */

/** The window's height less the measured top and, below `md`, the bottom dock. */
const HARNESS_FRAME =
  'h-[calc(100dvh_-_var(--viewer-top,0px)_-_var(--viewer-bottom,0px))] min-h-90 [--viewer-bottom:calc(4.5rem_+_env(safe-area-inset-bottom))] md:min-h-130 md:[--viewer-bottom:0px]'

const IGNORE_SETTINGS = (): void => {}

export function PageShellA3({
  publicId,
  description,
  titleLook = 'editorial',
  scrim = 'strong',
  dark = false,
  settings = { seriesId: undefined, display: DEFAULT_MAP_VIEWER_DISPLAY },
  onSettingsChange = IGNORE_SETTINGS,
}: Readonly<{
  publicId: string
  description?: string
  titleLook?: MapViewerTitleLook
  scrim?: MapViewerScrimStrength
  dark?: boolean
  /** The settings panel's choices, from the page address; `onSettingsChange` writes them back. */
  settings?: MapViewerSettingsState
  onSettingsChange?: (settings: MapViewerSettingsState) => void
}>) {
  const { model, body } = useMapViewerPage(publicId, settings.seriesId)
  const topRef = useRef<HTMLDivElement>(null)
  const topStyle = useViewerTop(topRef)
  const [view, setView] = useState<MapViewerPageView>('map')
  const [selected, setSelected] = useState<MapViewerTarget | null>(null)
  // `&dark=1`: the map and its legend in a dark palette, to judge the title's contrast (prototype only).
  const darkBins = useMemo(() => withDarkPalette(model.bins), [model.bins])
  const mapModel = useMemo(() => (dark ? { ...model, bins: darkBins } : model), [dark, darkBins, model])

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
        titleLook={titleLook}
        scrim={scrim}
        mapModel={mapModel}
        description={description}
        frameClassName={HARNESS_FRAME}
      />
    </div>
  )
}
