import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MapViewerAboutDialog, type MapViewerAboutAt } from '@/features/map-viewer/components/map-viewer-about-dialog'
import { MapViewerDescription, MapViewerDescriptionLine } from '@/features/map-viewer/components/map-viewer-description'
import { MapViewerDetails } from '@/features/map-viewer/components/map-viewer-details'
import { MapViewerLegend, MapViewerSourceLine } from '@/features/map-viewer/components/map-viewer-legend'
import { MapViewerOptionsSheet } from '@/features/map-viewer/components/map-viewer-options-sheet'
import { MapViewerOverlayFrame } from '@/features/map-viewer/components/map-viewer-overlay-frame'
import { MapViewerTable } from '@/features/map-viewer/components/map-viewer-table'
import { MapViewerMapLazy, MapViewerMapPlace } from '@/features/map-viewer/map/map-viewer-map-lazy'
import { cn } from '@/lib/utils'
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
 * - Top right from `md`, the Map | Table switch and the series; the details under them, scrolling inside the room left.
 * - Bottom left the legend card, whose last line (from `md`) is the source and the Notes marker (it opens the same dialog,
 *   at the notes). Not bottom right: the app's Feedback button sits there on every page. In the table view the card
 *   keeps the source line alone. On a phone the source is in the options sheet.
 * - On a phone the frame is no taller than Romania at its width plus the chip and the legend (measured; until then,
 *   `75vw + 9.5rem`), so no empty band of map is left under Romania.
 * - Romania is fitted into the room the cards leave (`fitPaddingFromCards`), again when they change size, until the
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

export function PageShellA3({ publicId, description: descriptionOverride }: Readonly<{ publicId: string; description?: string }>) {
  const state = useViewerState(publicId, undefined)
  const { model, body, view, selected, setSelected } = state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [about, setAbout] = useState<AboutOpen | null>(null)
  const description = descriptionOverride ?? model.description
  const onMap = view === 'map'
  const viewer = body === 'viewer'
  const close = () => setSelected(null)

  const head = (
    <div className={cn(CARD, 'flex items-center gap-1 py-1 pr-1 pl-3 md:block md:px-4 md:py-3')}>
      {model.title ? (
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight md:line-clamp-2 md:text-base md:leading-snug md:whitespace-normal">{model.title}</h1>
      ) : (
        <Skeleton className="h-5 w-40 max-w-full md:h-6 md:w-56" />
      )}
      {description ? (
        <MapViewerDescriptionLine markdown={description} onMore={(opener) => setAbout({ at: 'top', opener })} className="mt-1 hidden md:flex" />
      ) : null}
      {viewer && model.status === 'error' ? <ValuesFailed className="mt-1 hidden text-xs md:flex" /> : null}
      <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0 md:hidden" aria-label={t`Options`} onClick={() => setDrawerOpen(true)}>
        <SlidersHorizontal className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )

  const details = selected ? <MapViewerDetails model={model} selected={selected} onClose={close} placement="overlay" className={DETAILS_CARD} /> : null

  return (
    <>
      <MapViewerOverlayFrame
        className={cn(FRAME_HEIGHT, PHONE_FRAME_ESTIMATE)}
        phoneFitsContent
        head={head}
        controls={<Controls state={state} options={undefined} size="compact" className={cn(CARD, 'gap-1.5 p-1.5 sm:gap-1.5')} />}
        details={details}
        legend={
          viewer ? (
            <div className={cn(CARD, 'px-3 py-2 md:p-3', !onMap && 'hidden md:block md:py-1.5')}>
              {onMap ? <MapViewerLegend model={model} rowBelowMd titleClassName="text-xs" /> : null}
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
                <MapViewerMapLazy model={model} height={PAGE_MAP_HEIGHT} fill fitPadding={fitPadding} selected={selected} onSelect={setSelected} tapTooltip={false} />
              ) : (
                // The table's scroll box starts under the top cards (its rows never pass behind them) and stays beside the
                // details card from 1024 px.
                <div className="h-full bg-background">
                  <div className={cn('absolute inset-x-0 bottom-0 overflow-auto overscroll-contain px-3 pb-12 md:px-4', selected && 'lg:pr-96')} style={{ top: topClear }}>
                    <MapViewerTable model={model} mode="page" height={PAGE_MAP_HEIGHT} selected={selected} onSelect={setSelected} />
                  </div>
                </div>
              )}
            </>
          )
        }}
      />

      <MapViewerAboutDialog model={model} description={description} at={about?.at ?? null} opener={about?.opener} onClose={() => setAbout(null)} />

      {/* A2's sheet: the title row stays; the body scrolls: switch, series, the whole description, the source line. */}
      <MapViewerOptionsSheet open={drawerOpen} onOpenChange={setDrawerOpen} title={model.title || t`Options`}>
        <div className="space-y-4">
          <Controls state={state} options={undefined} layout="sheet" onChanged={() => setDrawerOpen(false)} />
          <MapViewerDescription markdown={description} clamp={false} className="border-t pt-4" />
          <MapViewerSourceLine model={model} className="border-t pt-3" />
        </div>
      </MapViewerOptionsSheet>
    </>
  )
}
