import { useCanGoBack } from '@tanstack/react-router'
import { ArrowLeft, ChartColumn, ChevronLeft, ExternalLink, Eye, Map as MapIcon, MoreHorizontal, Pencil, Plus, Table as TableIcon } from 'lucide-react'
import { ErrorScene, SCENE_BUTTON, SCENE_PICTURE } from '@/components/errors/error-scene'
import { PageCharacter } from '@/components/errors/page-character'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { MapAnalyticsEditorHeader } from '@/features/advanced-map-analytics/components/map-analytics-editor-header'
import { cn } from '@/lib/utils'
import { plural } from './pages.model'
import { ScreenLink, isOn, text, useGo, useProtoSearch } from './pages.nav'
import { IconAction, MENU_TOUCH, VisibilityMark } from './pages.parts'
import { useStore } from './pages.store'

/**
 * The map editor, for its ways in and out only (R13-C1). Above the panel's tabs, one thin row: „‹ Hărți” back to the
 * hub, the map's visibility and, when it is public, its public page. A series in the panel opens in this tab with
 * „Editează seria”, and the series page's back link then returns to this map. The rest of the editor is a sketch.
 */
export function MapHeadScreen() {
  const { search } = useProtoSearch()
  const store = useStore()
  const go = useGo()
  const map = store.findMap(text(search.id))
  if (!map) return <MissingScene kind="map" />
  const fresh = isOn(search.fresh)
  const series = map.seriesIds.map((id) => store.findSeries(id)).filter((item) => item !== undefined)

  return (
    <div className="flex flex-col lg:min-h-[calc(100dvh-6rem)] lg:flex-row">
      <aside aria-label="Panoul hărții" className="w-full shrink-0 border-b lg:w-[430px] lg:border-r lg:border-b-0">
        <div className="flex h-12 items-center gap-1 border-b pr-2 pl-1">
          <Button asChild variant="ghost" className="h-11 gap-1 px-2 text-muted-foreground hover:text-foreground md:h-9">
            <ScreenLink screen="maps" aria-label="Înapoi la Hărți">
              <ChevronLeft className="size-4" aria-hidden="true" />
              <span className="text-sm">Hărți</span>
            </ScreenLink>
          </Button>
          <span className="flex-1" />
          <VisibilityMark visibility={map.state} className="px-1 text-xs text-muted-foreground" />
          {map.state === 'public' ? (
            <IconAction label={`Deschide harta publică „${map.title}”`} tooltip="Deschide harta publică" asChild>
              <a href={`/maps/public/${map.publicId}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </IconAction>
          ) : null}
        </div>
        <div className="grid grid-cols-3 border-b text-sm" aria-hidden="true">
          {[
            ['Hartă', MapIcon],
            ['Tabel', TableIcon],
            ['Analiză', ChartColumn],
          ].map(([label, Icon], index) => {
            const IconComponent = Icon as typeof MapIcon
            return (
              <span key={label as string} className={cn('flex h-11 items-center justify-center gap-1.5 border-b-2', index === 0 ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground')}>
                <IconComponent className="size-4" />
                {label as string}
              </span>
            )
          })}
        </div>
        <div className="grid gap-6 px-4 py-4 sm:px-6">
          <MapAnalyticsEditorHeader
            title={map.title}
            description={fresh ? '' : 'Plăți pe locuitor, pe UAT; zonele metropolitane ca grupuri.'}
            readOnly={false}
            warningCount={0}
            mapViewType="UAT"
            onOpenWarnings={() => undefined}
            onEditAbout={() => undefined}
            onOpenSettings={() => undefined}
            onMapViewTypeChange={() => undefined}
          />
          <section aria-labelledby="maps-map-series" className="grid gap-2">
            <div className="flex items-center justify-between">
              <h2 id="maps-map-series" className="text-lg font-semibold">
                Serii de date
              </h2>
              <IconAction label="Adaugă o serie" tooltip="Adaugă o serie">
                <Plus className="size-4" aria-hidden="true" />
              </IconAction>
            </div>
            {series.length === 0 ? <p className="text-sm text-muted-foreground">Nicio serie încă.</p> : null}
            {series.map((item) => (
              <div key={item.id} className="flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.shared ? 'serie publică' : 'seria ta'} · {plural(item.rowCount, 'valoare', 'valori')}
                    {fresh ? ' · adăugată acum' : ''}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <IconAction label={`Acțiuni pentru seria „${item.title}”`} tooltip="Mai multe acțiuni">
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </IconAction>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className={cn('w-56', MENU_TOUCH)}>
                    {item.shared ? (
                      <DropdownMenuItem asChild>
                        <a href={`/maps/datasets/public/${item.publicId}`}>
                          <Eye className="size-4" aria-hidden="true" />
                          Vezi valorile
                        </a>
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onSelect={() => go('series-edit', { id: item.id, from: map.id })}>
                        <Pencil className="size-4" aria-hidden="true" />
                        Editează seria
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            <ScreenLink screen="series" className="inline-flex min-h-11 w-fit items-center rounded-sm text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8 md:text-xs">
              Toate seriile tale de date
            </ScreenLink>
          </section>
        </div>
      </aside>
      <div className="flex min-h-[50vh] flex-1 items-center justify-center bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        Harta (neschimbată în acest prototip)
      </div>
    </div>
  )
}

/** A map or series that is not there for this reader: the site's 404 scene, with the way back to the right list. */
export function MissingScene({ kind }: Readonly<{ kind: 'map' | 'series' }>) {
  const canGoBack = useCanGoBack()
  return (
    <ErrorScene
      caption="404"
      title={kind === 'map' ? 'Nu găsim harta' : 'Nu găsim seria de date'}
      lede={
        kind === 'map'
          ? 'Poate a fost ștearsă, sau linkul e greșit ori duce la harta altcuiva. Hărțile tale sunt toate în listă.'
          : 'Poate a fost ștearsă, sau linkul e greșit ori duce la seria altcuiva. Seriile tale, și ciornele, sunt toate în listă.'
      }
      picture={<PageCharacter mood="search" label="O filă desenată în pixeli care caută cu o lupă" className={SCENE_PICTURE} />}
      actions={
        <>
          <Button asChild size="lg" className={SCENE_BUTTON}>
            <ScreenLink screen={kind === 'map' ? 'maps' : 'series'}>{kind === 'map' ? 'Mergi la Hărți' : 'Mergi la Serii de date'}</ScreenLink>
          </Button>
          {canGoBack ? (
            <Button variant="outline" size="lg" className={SCENE_BUTTON} onClick={() => window.history.back()}>
              <ArrowLeft aria-hidden="true" />
              Înapoi
            </Button>
          ) : null}
        </>
      }
    />
  )
}
