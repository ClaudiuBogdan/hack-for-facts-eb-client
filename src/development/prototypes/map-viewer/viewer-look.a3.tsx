import { useId, useMemo, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { MapViewerAboutDialog, type MapViewerAboutAt } from '@/features/map-viewer/components/map-viewer-about-dialog'
import { MapViewerDescription } from '@/features/map-viewer/components/map-viewer-description'
import { MapViewerDetails } from '@/features/map-viewer/components/map-viewer-details'
import { MapViewerLegend, MapViewerSourceLine } from '@/features/map-viewer/components/map-viewer-legend'
import { MapViewerOptionsSheet } from '@/features/map-viewer/components/map-viewer-options-sheet'
import { MapViewerOverlayFrame } from '@/features/map-viewer/components/map-viewer-overlay-frame'
import { MapViewerSettings, MapViewerSettingsButton, MapViewerSettingsPanel } from '@/features/map-viewer/components/map-viewer-settings-panel'
import type { MapViewerSettingsState } from '@/features/map-viewer/components/map-viewer-settings-search'
import { MapViewerTable } from '@/features/map-viewer/components/map-viewer-table'
import { MapViewerTitleCard, type MapViewerScrimStrength, type MapViewerTitleLook } from '@/features/map-viewer/components/map-viewer-title-card'
import { mapViewerTitleMeta } from '@/features/map-viewer/components/map-viewer-title-meta'
import { MapViewerMapLazy, MapViewerMapPlace } from '@/features/map-viewer/map/map-viewer-map-lazy'
import { DEFAULT_MAP_VIEWER_DISPLAY } from '@/features/map-viewer/map/map-viewer-layers'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { withDarkPalette } from './viewer-look.dark'
import { Controls, PAGE_MAP_HEIGHT, SelectionScopeWatch, ValuesFailed, useViewerState } from './viewer-look.shell'

/**
 * A3, the owner's round 2 (7 Dec): the map as big as the page allows, everything else floating on it.
 *
 * - The map fills the content column, edge to edge, and the window's height below the page's top (`--viewer-top`, 0
 *   on the real page, which has no top bar; the prototype sets the harness's chrome) and, on a phone, above the bottom
 *   dock (4.5rem and the safe area, the app shell's own reserve). At least 520 px high from `md`, 360 below.
 * - Top left, the title card: the title (two lines at most) and the description as one plain line, „More" opening
 *   „About this map" (the whole description, the source and the notes). On a phone, a chip: the title on one line and
 *   the options button, whose sheet is A2's.
 * - Top right from `md`, the Map | Table switch and the settings button, each floating on its own (no card; owner round
 *   3); the details under them, scrolling inside the room left.
 * - The settings (owner round 5): from `md` a panel the frame's full height on its right side, over the map (which does
 *   not move or refit), with the series, the group sets (read-only), the outlines and labels switches and „About". While
 *   it is open the details are its first section, and the controls sit left of it. On a phone the same settings are in
 *   the options sheet, under Map | Table. The choices are in the address (`series`, `outlines`, `labels`).
 * - The title block in two looks (owner round 3, `&card=1|2`): `editorial`, the text on a scrim, the owner's choice and
 *   the default (round 4); `refined`, a card. `&scrim=soft` gives round 3's lighter scrim; `&dark=1` paints the map
 *   dark to judge the title's contrast.
 * - Bottom left the legend card, whose last line (from `md`) is the source and the Notes marker (it opens the same dialog,
 *   at the notes). Not bottom right: the app's Feedback button sits there on every page. In the table view the card
 *   keeps the source line alone. On a phone the source is in the options sheet.
 * - On a phone the frame is no taller than Romania at its width plus the chip and the legend (measured; until then,
 *   `75vw + 9.5rem`), so no empty band of map is left under Romania.
 * - From `md` Romania is fitted to the whole frame, centred, 24 px from every edge (32 px past 1440 px); the cards float
 *   over the corners around it and never move it (owner, Live fix 5). On a phone it sits between the chip and the
 *   legend, centred across. It is fitted again when the frame changes size, until the
 *   reader moves the map. The table fills the same frame under the same cards, so a switch of view moves no control.
 */

/** A card floating on the map: a light, slightly see-through ground and a soft shadow. */
const CARD = 'rounded-lg bg-background/90 shadow-md ring-1 ring-foreground/5 backdrop-blur'
/** The details' own card, placed by the frame's column (under the controls) rather than on the map's corner. */
const DETAILS_CARD = 'static max-h-none min-h-0 w-full max-w-none rounded-lg border-0 bg-background/95 p-3 shadow-md ring-1 ring-foreground/5 backdrop-blur'
/**
 * The window's height less the page's top and, below `md`, the bottom dock. The prototype sets `--viewer-top`; the
 * minimum keeps a short window's map usable.
 */
const FRAME_HEIGHT =
  'h-[calc(100dvh_-_var(--viewer-top,0px)_-_var(--viewer-bottom,0px))] min-h-90 [--viewer-bottom:calc(4.5rem_+_env(safe-area-inset-bottom))] md:min-h-130 md:[--viewer-bottom:0px]'
/**
 * A phone frame's height before its cards are measured: Romania at three quarters of the width, plus about a chip
 * (44 px), a legend (70 px) and their margins (40 px). The frame then measures them (`phoneFrameMaxHeight`).
 */
const PHONE_FRAME_ESTIMATE = 'max-md:max-h-[calc(75vw_+_9.5rem)]'

interface AboutOpen {
  readonly at: MapViewerAboutAt
  readonly opener: HTMLElement
}

export function PageShellA3({
  publicId,
  description: descriptionOverride,
  titleLook = 'editorial',
  scrim = 'strong',
  dark = false,
  settings = { seriesId: undefined, display: DEFAULT_MAP_VIEWER_DISPLAY },
  onSettingsChange,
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
  // The series comes from the address; the floating picker gives way to the settings.
  const state = useViewerState(publicId, { seriesSwitch: false }, settings.seriesId)
  const { model, body, view, selected, setSelected } = state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  // The panel exists from `md` only (the phone has the sheet): a window made narrow closes it.
  const wide = useMediaQuery('(min-width: 768px)')
  const panelOpen = settingsOpen && wide && body === 'viewer'
  const [about, setAbout] = useState<AboutOpen | null>(null)
  // `&dark=1`: the map and its legend in a dark palette, to judge the title's contrast (prototype only).
  const darkBins = useMemo(() => withDarkPalette(model.bins), [model.bins])
  const painted = dark ? { ...model, bins: darkBins } : model
  const description = descriptionOverride ?? model.description
  const onMap = view === 'map'
  const viewer = body === 'viewer'
  const close = () => setSelected(null)
  const settingsProps = {
    model,
    display: settings.display,
    onSeriesChange: (seriesId: string) => onSettingsChange?.({ ...settings, seriesId }),
    onDisplayChange: (display: MapViewerSettingsState['display']) => onSettingsChange?.({ ...settings, display }),
  }

  const head = (
    <MapViewerTitleCard
      look={titleLook}
      // Over the map only: in the table view the scrim's fade would wash out the table's controls.
      scrim={onMap ? scrim : 'none'}
      title={model.title}
      description={description}
      meta={viewer ? mapViewerTitleMeta(model) : undefined}
      onMore={(opener) => setAbout({ at: 'top', opener })}
      onOptions={() => setDrawerOpen(true)}
    >
      {viewer && model.status === 'error' ? <ValuesFailed className="mt-1 hidden text-xs md:flex" /> : null}
    </MapViewerTitleCard>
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

  return (
    <>
      <MapViewerOverlayFrame
        className={cn(FRAME_HEIGHT, PHONE_FRAME_ESTIMATE)}
        phoneFitsContent
        head={head}
        controls={
          <div className="flex items-center gap-2">
            <Controls state={state} options={{ seriesSwitch: false }} size="compact" floating className="gap-2 sm:gap-2" />
            {body === 'viewer' ? (
              <MapViewerSettingsButton ref={settingsButton} open={panelOpen} panelId={panelId} onToggle={() => setSettingsOpen(!panelOpen)} />
            ) : null}
          </div>
        }
        details={details}
        panel={panel}
        legend={
          viewer ? (
            <div className={cn(CARD, 'px-3 py-2 md:p-3', !onMap && 'hidden md:block md:py-1.5')}>
              {onMap ? <MapViewerLegend model={painted} rowBelowMd titleClassName="text-xs" /> : null}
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
              <SelectionScopeWatch model={model} clear={setSelected} />
              {onMap ? (
                <MapViewerMapLazy
                  model={painted}
                  height={PAGE_MAP_HEIGHT}
                  fill
                  fitPadding={fitPadding}
                  display={settings.display}
                  selected={selected}
                  onSelect={setSelected}
                  tapTooltip={false}
                />
              ) : (
                // The table's scroll box starts under the top cards (its rows never pass behind them) and stays beside the
                // details card from 1024 px.
                <div className="h-full bg-background">
                  <div
                    className={cn('absolute inset-x-0 bottom-0 overflow-auto overscroll-contain px-3 pb-12 md:px-4', selected && 'lg:pr-96', panelOpen && 'md:pr-93 lg:pr-93')}
                    style={{ top: topClear }}
                  >
                    <MapViewerTable model={model} mode="page" height={PAGE_MAP_HEIGHT} selected={selected} onSelect={setSelected} />
                  </div>
                </div>
              )}
            </>
          )
        }}
      />

      <MapViewerAboutDialog model={model} description={description} at={about?.at ?? null} opener={about?.opener} onClose={() => setAbout(null)} />

      {/* The phone's one sheet: Map | Table, the settings (as the panel's), the whole description, the source line. */}
      <MapViewerOptionsSheet open={drawerOpen} onOpenChange={setDrawerOpen} title={model.title || t`Options`}>
        <div className="space-y-4">
          <Controls state={state} options={{ seriesSwitch: false }} layout="sheet" onChanged={() => setDrawerOpen(false)} />
          {viewer ? <MapViewerSettings {...settingsProps} /> : null}
          <MapViewerDescription markdown={description} clamp={false} className="border-t pt-4" />
          <MapViewerSourceLine model={model} className="border-t pt-3" />
        </div>
      </MapViewerOptionsSheet>
    </>
  )
}
