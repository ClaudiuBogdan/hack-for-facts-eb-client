import { Link, useLocation } from '@tanstack/react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { MapsListScreen, SeriesListScreen } from './pages.lists'
import { MapEditorScreen } from './pages.map-editor'
import { MissingScreen } from './pages.missing'
import { SeriesEditorScreen } from './pages.series'
import { ProtoStoreProvider, screenSearch, useProtoSearch, useStore, type DataState, type ProtoSearch } from './pages.store'

/**
 * Direction A of the R13 audit: four routes kept, one maps head with the section switch, an item bar with the way
 * back on every item page. The dev switch on top moves between the screens and states; it is not part of the design.
 */

const SCREEN_LINKS: readonly { readonly label: string; readonly to: ProtoSearch }[] = [
  { label: 'Hărți', to: { screen: 'harti' } },
  { label: 'Serii de date', to: { screen: 'serii' } },
  { label: 'Publice', to: { screen: 'serii', lista: 'publice' } },
  { label: 'Serie nouă', to: { screen: 'serie-noua' } },
  { label: 'Ciornă', to: { screen: 'serie-noua', id: 'draft-k4p9' } },
  { label: 'Serie salvată', to: { screen: 'serie', id: 'ser-capital' } },
  { label: 'Serie publică', to: { screen: 'serie', id: 'pub-2' } },
  { label: 'Serie din hartă', to: { screen: 'serie', id: 'ser-capital', din: 'map-capital' } },
  { label: 'Editor hartă', to: { screen: 'editor', id: 'map-capital' } },
  { label: 'Hartă lipsă', to: { screen: 'harta-lipsa' } },
  { label: 'Serie lipsă', to: { screen: 'serie-lipsa' } },
]

const STATE_LABELS: Readonly<Record<DataState, string>> = { ok: 'Normal', gol: 'Gol', incarcare: 'Se încarcă', eroare: 'Eroare', multe: 'Multe rânduri' }

const OPENABLE: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  harti: [
    ['meniu', 'Meniul rândului'],
    ['sterge', 'Ștergere'],
  ],
  serii: [
    ['meniu', 'Meniul rândului'],
    ['sterge', 'Ștergere'],
    ['in-uz', 'Ștergere: folosită'],
  ],
  serie: [
    ['meniu', '⋯'],
    ['vizibilitate', 'Vizibilitate'],
    ['detalii', 'Detalii'],
    ['nota', 'Notă'],
    ['import', 'Import'],
    ['istoric', 'Istoric'],
    ['pleci', 'Pleci?'],
  ],
  'serie-noua': [
    ['meniu', '⋯'],
    ['import', 'Import'],
  ],
  editor: [['meniu', 'Meniul seriei']],
}

const PATH = 'maps-pages-a/pages'

function chip(active: boolean) {
  return cn('rounded border px-2 py-0.5 whitespace-nowrap', active ? 'bg-foreground text-background' : 'hover:bg-muted')
}

function DevSwitch({ search }: Readonly<{ search: ProtoSearch }>) {
  const screen = search.screen ?? 'harti'
  const state = search.stare ?? 'ok'
  const same = (to: ProtoSearch) => to.screen === screen && to.id === search.id && to.lista === search.lista && to.din === search.din
  const openable = OPENABLE[screen] ?? []
  return (
    <div className="border-b bg-muted/40 px-3 py-1.5 text-xs" data-dev-switch="">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 font-medium">Prototip A · date fictive</span>
        {SCREEN_LINKS.map((item) => (
          <Link key={item.label} to="/development/$" params={{ _splat: PATH }} search={((previous: Record<string, unknown>) => screenSearch(previous, item.to)) as never} className={chip(same(item.to))}>
            {item.label}
          </Link>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <span className="mr-1 text-muted-foreground">Stare</span>
        {(Object.keys(STATE_LABELS) as DataState[]).map((key) => (
          <Link
            key={key}
            to="/development/$"
            params={{ _splat: PATH }}
            search={((previous: Record<string, unknown>) => ({ ...previous, stare: key === 'ok' ? undefined : key })) as never}
            className={chip(state === key)}
          >
            {STATE_LABELS[key]}
          </Link>
        ))}
        <span className="mx-1 text-muted-foreground">·</span>
        <Link
          to="/development/$"
          params={{ _splat: PATH }}
          search={((previous: Record<string, unknown>) => ({ ...previous, telefon: search.telefon === '1' ? undefined : '1' })) as never}
          className={chip(search.telefon === '1')}
        >
          Telefon 360
        </Link>
        {openable.length > 0 ? <span className="mx-1 text-muted-foreground">· Deschis</span> : null}
        {openable.map(([key, label]) => (
          <Link
            key={key}
            to="/development/$"
            params={{ _splat: PATH }}
            search={((previous: Record<string, unknown>) => ({ ...previous, deschis: search.deschis === key ? undefined : key })) as never}
            className={chip(search.deschis === key)}
            reloadDocument
          >
            {label}
          </Link>
        ))}
      </div>
    </div>
  )
}

/** "Telefon 360": the same address in a 360 × 780 frame, so the breakpoints and the portals are the phone's own. */
function PhoneFrame() {
  const location = useLocation()
  const params = new URLSearchParams(location.searchStr)
  params.delete('telefon')
  params.set('cadru', '1')
  return (
    <div className="flex justify-center bg-muted/40 py-6">
      <iframe title="Telefon, 360 × 780" src={`${location.pathname}?${params.toString()}`} width={360} height={780} className="rounded-xl border bg-background shadow-sm" />
    </div>
  )
}

function Screen({ search }: Readonly<{ search: ProtoSearch }>) {
  const { maps, series } = useStore()
  const state = search.stare ?? 'ok'
  switch (search.screen ?? 'harti') {
    case 'harti':
      return <MapsListScreen state={state} />
    case 'serii':
      return <SeriesListScreen state={state} />
    case 'serie-noua':
      return <SeriesEditorScreen mode="new" state={state} />
    case 'serie':
      return series.some((item) => item.id === search.id) ? <SeriesEditorScreen mode="saved" state={state} /> : <MissingScreen kind="series" />
    case 'editor': {
      const map = maps.find((item) => item.id === search.id)
      if (map) return <MapEditorScreen map={map} />
      if (search.id === 'nou') return <MapEditorScreen map={{ id: 'nou', title: 'Hartă fără titlu', state: 'private', publicId: null, snapshotCount: 0, updatedAt: '2026-12-08T18:00:00.000Z', seriesIds: [] }} />
      return <MissingScreen kind="map" />
    }
    case 'harta-lipsa':
      return <MissingScreen kind="map" />
    case 'serie-lipsa':
      return <MissingScreen kind="series" />
  }
}

export function PagesVariant() {
  const search = useProtoSearch()
  const raw = useLocation().searchStr
  const framed = new URLSearchParams(raw).get('cadru') === '1'
  return (
    <TooltipProvider delayDuration={300}>
      {framed ? null : <DevSwitch search={search} />}
      {search.telefon === '1' && !framed ? (
        <PhoneFrame />
      ) : (
        <ProtoStoreProvider key={search.stare === 'multe' ? 'multe' : 'seed'} many={search.stare === 'multe'}>
          <div data-proto-root="">
            <Screen search={search} />
          </div>
        </ProtoStoreProvider>
      )}
    </TooltipProvider>
  )
}
