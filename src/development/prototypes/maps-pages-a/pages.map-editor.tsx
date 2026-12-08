import { ChartColumn, Database, ExternalLink, Map as MapIcon, MoreHorizontal, Pencil, Plus, Table as TableIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { MapItem } from './pages.data'
import { BackCrumb, IconAction } from './pages.head'
import { useGo, useProtoSearch, useStore } from './pages.store'

/**
 * The map editor, only for its way in and out: a one-line nav row above the editor's tabs, inside the 430 px panel.
 * Everything under it (tabs, title, sections) is a sketch of today's editor, kept so the row is judged in place.
 */

const TABS = [
  { key: 'map', label: 'Hartă', icon: MapIcon },
  { key: 'table', label: 'Tabel', icon: TableIcon },
  { key: 'analysis', label: 'Analiză', icon: ChartColumn },
] as const

function SeriesLayer({ map, seriesId, menuOpen }: Readonly<{ map: MapItem; seriesId: string; menuOpen: boolean }>) {
  const { series, setMaps } = useStore()
  const go = useGo()
  const item = series.find((entry) => entry.id === seriesId)
  if (!item) return null
  return (
    <li className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
      <Database className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.title}</p>
        <p className="truncate text-xs text-muted-foreground">{item.unit || 'fără unitate'} · serie de date încărcată</p>
      </div>
      <Switch defaultChecked aria-label={`Arată „${item.title}” pe hartă`} />
      <DropdownMenu defaultOpen={menuOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={`Acțiuni pentru „${item.title}”`} className="size-9 text-muted-foreground">
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {item.mine ? (
            <DropdownMenuItem onSelect={() => go({ screen: 'serie', id: item.id, din: map.id })}>
              <Pencil aria-hidden="true" />
              Editează seria de date
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => toast('Setările stratului (culori, intervale) rămân ca azi.')}>Setările stratului</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setMaps((maps) => maps.map((entry) => (entry.id === map.id ? { ...entry, seriesIds: entry.seriesIds.filter((id) => id !== seriesId) } : entry)))}
          >
            Scoate de pe hartă
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

export function MapEditorScreen({ map }: Readonly<{ map: MapItem }>) {
  const { deschis } = useProtoSearch()
  const isNew = map.snapshotCount === 0
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col md:flex-row">
      <aside className="w-full shrink-0 border-b md:w-[430px] md:border-r md:border-b-0">
        {/* The new row: the way back to the list, and the public map when there is one. */}
        <nav aria-label="Navigare hartă" className="flex h-12 items-center gap-2 border-b px-3">
          <BackCrumb to={{ screen: 'harti' }} label="Hărți" alwaysLabel />
          {map.state === 'public' ? (
            <IconAction label="Vezi harta publică (filă nouă)" className="ml-auto" onClick={() => toast('Harta publică s-ar deschide într-o filă nouă.')}>
              <ExternalLink aria-hidden="true" />
            </IconAction>
          ) : null}
        </nav>

        {/* Today's editor head, unchanged: tabs, then the title. */}
        <div className="px-4 pt-1">
          <div role="tablist" aria-label="Vedere" className="grid grid-cols-3 border-b">
            {TABS.map((tab, index) => (
              <span
                key={tab.key}
                role="tab"
                aria-selected={index === 0}
                className={cn('flex h-11 items-center justify-center gap-2 text-sm', index === 0 ? 'border-b-2 border-foreground font-medium' : 'text-muted-foreground')}
              >
                <tab.icon className="size-4" aria-hidden="true" />
                {tab.label}
              </span>
            ))}
          </div>
          <div className="flex items-start gap-2 pt-4">
            <h1 className="min-w-0 flex-1 text-xl font-bold tracking-tight break-words">{map.title}</h1>
            <Button type="button" variant="ghost" size="icon" aria-label="Editează titlul și descrierea" className="-mt-0.5 -mr-2 size-8 text-muted-foreground">
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{isNew ? 'Adaugă o descriere' : 'Hartă de lucru pentru redacție.'}</p>

          <section aria-labelledby="layers-title" className="mt-6 pb-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="layers-title" className="text-lg font-semibold tracking-tight">
                Serie de date
              </h2>
              <Button type="button" variant="ghost" size="icon" aria-label="Adaugă o serie de date" className="size-8 text-muted-foreground">
                <Plus aria-hidden="true" />
              </Button>
            </div>
            {map.seriesIds.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">Nicio serie încă.</p>
            ) : (
              <ul className="space-y-2">
                {map.seriesIds.map((seriesId, index) => (
                  <SeriesLayer key={seriesId} map={map} seriesId={seriesId} menuOpen={deschis === 'meniu' && index === 0} />
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>
      <div aria-hidden="true" className="flex min-h-72 flex-1 items-center justify-center bg-muted/50 text-sm text-muted-foreground">
        Harta (neschimbată)
      </div>
    </div>
  )
}
