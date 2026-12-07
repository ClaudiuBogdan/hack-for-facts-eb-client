import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MapViewerDescription } from '@/features/map-viewer/components/map-viewer-description'
import { MapViewerDetails } from '@/features/map-viewer/components/map-viewer-details'
import { MapViewerLegend, MapViewerSourceLine } from '@/features/map-viewer/components/map-viewer-legend'
import { MapViewerOptionsSheet } from '@/features/map-viewer/components/map-viewer-options-sheet'
import { Controls, PAGE_MAP_HEIGHT, ValuesFailed, ViewerBodyArea, useViewerState } from './viewer-look.shell'

/**
 * A2, the owner's A with their first round of changes (7 Dec):
 *
 * - Phone (below `md`): one line, the title and an options button; the drawer (a bottom sheet) holds the Map | Table
 *   switch, the series, the whole description and the source line. The map follows at once, its legend compact under it.
 * - From `md`: the title, the description clamped to three lines with „Show more", the control row on the right.
 * - From 1024 px the details are a card over the map's right side: the map keeps its width and its view. Below, the
 *   sheet. In the table view (no map to float over) they stay a column beside the table.
 * - A tap selects and opens the sheet, without the tooltip on top of it.
 */

export function PageShellA2({ publicId, description: descriptionOverride }: Readonly<{ publicId: string; description?: string }>) {
  const state = useViewerState(publicId, undefined)
  const { model, body, view, selected, setSelected } = state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const description = descriptionOverride ?? model.description
  const onMap = view === 'map'
  const close = () => setSelected(null)

  const overlay = (
    <>
      {onMap && body === 'viewer' ? (
        <MapViewerLegend
          model={model}
          rowBelowMd
          className="border-t px-4 py-2.5 md:absolute md:bottom-3 md:left-3 md:w-64 md:rounded-md md:border md:bg-background/95 md:p-3 md:shadow-sm"
        />
      ) : null}
      {onMap && selected ? <MapViewerDetails model={model} selected={selected} onClose={close} placement="overlay" /> : null}
    </>
  )

  return (
    <div className="flex flex-col">
      <header className="flex items-center gap-2 border-b py-1.5 pr-2 pl-4 md:items-start md:gap-6 md:px-6 md:py-4">
        <div className="min-w-0 flex-1">
          {model.title ? (
            <h1 className="truncate text-base font-semibold tracking-tight md:text-xl">{model.title}</h1>
          ) : (
            <Skeleton className="h-6 w-48 max-w-full md:h-7 md:w-64" />
          )}
          <MapViewerDescription markdown={description} className="mt-1 hidden max-w-3xl md:block" />
        </div>
        <Controls state={state} options={undefined} className="hidden shrink-0 md:flex" />
        <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 md:hidden" aria-label={t`Options`} onClick={() => setDrawerOpen(true)}>
          <SlidersHorizontal className="size-5" aria-hidden="true" />
        </Button>
      </header>

      <div className="flex flex-col lg:flex-row">
        <div className="min-w-0 flex-1">
          <ViewerBodyArea state={state} mode="page" height={PAGE_MAP_HEIGHT} overlay={overlay} tableClassName="px-4 py-3 md:px-6" />
        </div>
        {!onMap && selected ? (
          <div className="relative lg:w-80 lg:shrink-0">
            <MapViewerDetails model={model} selected={selected} onClose={close} className="lg:absolute lg:inset-0 lg:w-auto" />
          </div>
        ) : null}
      </div>
      {body === 'viewer' && model.status === 'error' ? <ValuesFailed className="border-t px-4 py-2 md:px-6" /> : null}
      {/* On a phone the source line is in the drawer. */}
      <MapViewerSourceLine model={model} className="hidden border-t px-6 py-2 md:flex" />

      {/* The title row stays; the body scrolls: switch, series, the whole description, the source line. */}
      <MapViewerOptionsSheet open={drawerOpen} onOpenChange={setDrawerOpen} title={model.title || t`Options`}>
        <div className="space-y-4">
          {/* A choice closes the sheet: the reader sees the map, table or series it gives. */}
          <Controls state={state} options={undefined} layout="sheet" onChanged={() => setDrawerOpen(false)} />
          <MapViewerDescription markdown={description} clamp={false} className="border-t pt-4" />
          <MapViewerSourceLine model={model} className="border-t pt-3" />
        </div>
      </MapViewerOptionsSheet>
    </div>
  )
}
