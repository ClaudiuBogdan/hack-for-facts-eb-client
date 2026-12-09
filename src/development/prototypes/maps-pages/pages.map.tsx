import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useCanGoBack } from '@tanstack/react-router'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  FileDown,
  FileUp,
  History,
  Layers,
  Link2,
  MoreHorizontal,
  PanelLeftOpen,
  PanelRightOpen,
  Pencil,
  Redo2,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react'
import { ErrorScene, SCENE_BUTTON, SCENE_PICTURE } from '@/components/errors/error-scene'
import { PageCharacter } from '@/components/errors/page-character'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { DeleteDialog, LeaveDialog } from './pages.dialogs'
import { MapPanel, SEGMENT, SEGMENT_OFF, SEGMENT_ON, TRACK, VIEWS } from './pages.map-panel'
import { PLACES, PlacePanel, type PlaceId } from './pages.map-place'
import { countChanges, initialState, type EditorState, type ViewKind } from './pages.map-state'
import { formatAge, type MapSummary, type MapVisibility } from './pages.model'
import { ScreenLink, isOn, text, useGo, useProtoSearch } from './pages.nav'
import { Dot, IconAction, MENU_TOUCH, SaveMark, TOUCH, VisibilityMark } from './pages.parts'
import { useStore } from './pages.store'

/**
 * The map editor (R13, 9 Dec). The series keep today's cards (the owner likes them) and are still edited in the panel,
 * never on the series page. What changes:
 *
 * - One bar over the whole page, the series page's: „‹ Hărți”, the title (opens Detalii), visibility and save state,
 *   undo/redo, the public map, „⋯” and Save. Save leaves the map (no floating rainbow pill) and says „Salvată” when
 *   there is nothing to save.
 * - „Setări hartă” is gone: visibility and the public link go to Detalii, versions and the configuration file to „⋯”,
 *   the county outlines to the map's layers, beside roads and the population grid.
 * - The left panel is redesigned (`pages.map-panel.tsx`) and folds away on wide screens; a place opens its details on
 *   the right (`pages.map-place.tsx`).
 */

const FIELD = 'text-base sm:text-sm'

export function MapEditorScreen() {
  const { search } = useProtoSearch()
  const store = useStore()
  const map = store.findMap(text(search.id))
  if (!map) return <MissingScene kind="map" />
  return <MapEditor key={map.id} map={map} />
}

function MapEditor({ map }: Readonly<{ map: MapSummary }>) {
  const { search } = useProtoSearch()
  const store = useStore()
  const go = useGo()
  const [saved, setSaved] = useState(() => initialState(map, isOn(search.fresh)))
  const [state, setState] = useState(() => {
    const start = initialState(map, isOn(search.fresh))
    // `dirty=1`: one change waiting, for the screenshots.
    return isOn(search.dirty) ? { ...start, series: start.series.map((item, index) => (index === 1 ? { ...item, enabled: false } : item)) } : start
  })
  const [past, setPast] = useState<readonly EditorState[]>([])
  const [future, setFuture] = useState<readonly EditorState[]>([])
  const [view, setView] = useState<ViewKind>('map')
  const [detailsOpen, setDetailsOpen] = useState(isOn(search.details))
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(isOn(search.leave))
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [place, setPlace] = useState<PlaceId | null>(isOn(search.place) ? 'cluj' : null)
  // Wide screens only: the panel folds away so the map, table or analysis gets the width (`panel=0` for the screenshots).
  const [panelOpen, setPanelOpen] = useState(search.panel !== 0 && search.panel !== '0')

  const changes = countChanges(state, saved)
  const warnings = map.id === 'm-metro' ? 3 : 0

  const change = (patch: Partial<EditorState>) => {
    setPast((current) => [...current.slice(-49), state])
    setFuture([])
    setState({ ...state, ...patch })
  }
  const undo = () => {
    const previous = past[past.length - 1]
    if (!previous) return
    setPast(past.slice(0, -1))
    setFuture([state, ...future])
    setState(previous)
  }
  const redo = () => {
    const next = future[0]
    if (!next) return
    setFuture(future.slice(1))
    setPast([...past, state])
    setState(next)
  }
  const save = (then?: () => void) => {
    setSaving(true)
    window.setTimeout(() => {
      setSaving(false)
      setSaved(state)
      if (state.title !== map.title) store.renameMap(map.id, state.title)
      if (state.visibility !== map.state) store.setMapVisibility(map.id, state.visibility)
      toast.success('Harta e salvată')
      then?.()
    }, 700)
  }
  const publicId = state.visibility === 'public' ? (map.publicId ?? `P${map.id}`) : null
  const copyPublicLink = () => toast.success('Linkul hărții publice e copiat')

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-3rem)]">
      <EditorBar
        title={state.title}
        visibility={state.visibility}
        changes={changes}
        saving={saving}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        publicId={publicId}
        onBack={(event) => {
          if (changes === 0) return
          event.preventDefault()
          setLeaveOpen(true)
        }}
        onDetails={() => setDetailsOpen(true)}
        onUndo={undo}
        onRedo={redo}
        onSave={() => save()}
        menu={
          <>
            <DropdownMenuItem onSelect={() => setDetailsOpen(true)}>
              <PanelRightOpen className="size-4" aria-hidden="true" />
              Detalii
            </DropdownMenuItem>
            <div className="md:hidden">
              <DropdownMenuItem onSelect={undo} disabled={past.length === 0}>
                <Undo2 className="size-4" aria-hidden="true" />
                Anulează ultima modificare
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={redo} disabled={future.length === 0}>
                <Redo2 className="size-4" aria-hidden="true" />
                Refă
              </DropdownMenuItem>
            </div>
            <DropdownMenuItem onSelect={() => setVersionsOpen(true)}>
              <History className="size-4" aria-hidden="true" />
              Versiuni
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {publicId ? (
              <>
                <DropdownMenuItem asChild className="md:hidden">
                  <a href={`/maps/public/${publicId}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    Deschide harta publică
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={copyPublicLink}>
                  <Link2 className="size-4" aria-hidden="true" />
                  Copiază linkul public
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuItem
              onSelect={() => {
                const id = store.copyMap(map)
                toast.success('Copia e gata', { action: { label: 'Deschide', onClick: () => go('map', { id }) } })
              }}
            >
              <Copy className="size-4" aria-hidden="true" />
              Creează o copie
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toast.success('Configurația e descărcată')}>
              <FileDown className="size-4" aria-hidden="true" />
              Exportă configurația
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toast('Alege un fișier .json exportat dintr-o hartă')}>
              <FileUp className="size-4" aria-hidden="true" />
              Importă o configurație
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2 className="size-4" aria-hidden="true" />
              Șterge harta
            </DropdownMenuItem>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <MapPanel state={state} view={view} open={panelOpen} warnings={warnings} onView={setView} onFold={() => setPanelOpen(false)} change={change} />

        <MapArea view={view} state={state} panelOpen={panelOpen} place={place} onPlace={setPlace} onOpenPanel={() => setPanelOpen(true)} onView={setView} onCountyLines={(countyLines) => change({ countyLines })} />
      </div>

      <MapDetailsSheet
        open={detailsOpen}
        state={state}
        publicId={publicId}
        onOpenChange={setDetailsOpen}
        onChange={change}
        onCopyLink={copyPublicLink}
      />
      <VersionsDialog open={versionsOpen} snapshotCount={map.snapshotCount} onClose={() => setVersionsOpen(false)} />
      <LeaveDialog
        open={leaveOpen}
        title={state.title}
        changes={Math.max(changes, 1)}
        onStay={() => setLeaveOpen(false)}
        onDiscard={() => go('maps')}
        onSaveAndLeave={() => save(() => go('maps'))}
      />
      <DeleteDialog
        open={deleteOpen}
        title={state.title}
        question="Ștergi harta?"
        detail={publicId ? 'nu va mai fi nici la adresa ei publică. Seriile tale de date rămân.' : 'dispare cu toate versiunile ei. Seriile tale de date rămân.'}
        action="Șterge harta"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false)
          store.remove(map.id)
          toast.success('Harta e ștearsă')
          go('maps')
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// The bar

function EditorBar({
  title,
  visibility,
  changes,
  saving,
  canUndo,
  canRedo,
  publicId,
  menu,
  onBack,
  onDetails,
  onUndo,
  onRedo,
  onSave,
}: Readonly<{
  title: string
  visibility: MapVisibility
  changes: number
  saving: boolean
  canUndo: boolean
  canRedo: boolean
  publicId: string | null
  menu: ReactNode
  onBack: (event: React.MouseEvent<HTMLAnchorElement>) => void
  onDetails: () => void
  onUndo: () => void
  onRedo: () => void
  onSave: () => void
}>) {
  const saveState = saving ? 'saving' : changes > 0 ? 'dirty' : null
  return (
    <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="flex min-h-14 items-center gap-1 py-1 pr-2 pl-1 sm:pr-4 sm:pl-2 md:h-14 md:py-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" className="h-11 min-w-11 shrink-0 gap-1 px-2 text-muted-foreground hover:text-foreground md:h-9 md:min-w-0 md:pr-3">
              <ScreenLink screen="maps" aria-label="Înapoi la Hărți" onClick={onBack}>
                <ChevronLeft className="size-5 md:size-4" aria-hidden="true" />
                <span className="hidden text-sm md:inline">Hărți</span>
              </ScreenLink>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Înapoi la Hărți</TooltipContent>
        </Tooltip>

        <div className="relative min-w-0 flex-1 pl-1">
          <h1 className="flex min-w-0 items-center gap-1.5 text-base font-semibold md:text-lg">
            <button
              type="button"
              onClick={onDetails}
              aria-haspopup="dialog"
              className={cn(
                'line-clamp-1 min-w-0 rounded-sm text-left underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring md:block md:truncate',
                !title && 'text-muted-foreground',
              )}
            >
              {title || 'Hartă fără titlu'}
            </button>
            <Pencil className="hidden size-3.5 shrink-0 text-muted-foreground md:block" aria-hidden="true" />
          </h1>
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <VisibilityMark visibility={visibility} className={saveState ? 'hidden sm:inline-flex' : undefined} />
            {saveState ? (
              <>
                <span className="hidden sm:inline">
                  <Dot />
                </span>
                <SaveMark state={saveState} short className="min-w-0 truncate sm:hidden" />
                <SaveMark state={saveState} className="hidden sm:inline-flex" />
              </>
            ) : null}
          </div>
        </div>

        <div className="hidden items-center md:flex">
          <IconAction label="Anulează ultima modificare" tooltip="Anulează (Ctrl+Z)" onClick={onUndo} disabled={!canUndo}>
            <Undo2 className="size-4" aria-hidden="true" />
          </IconAction>
          <IconAction label="Refă" tooltip="Refă (Ctrl+Shift+Z)" onClick={onRedo} disabled={!canRedo}>
            <Redo2 className="size-4" aria-hidden="true" />
          </IconAction>
          {publicId ? (
            <IconAction label={`Deschide harta publică „${title}”`} tooltip="Deschide harta publică" asChild>
              <a href={`/maps/public/${publicId}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </IconAction>
          ) : null}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label="Mai multe acțiuni" tooltip="Mai multe">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
            {menu}
          </DropdownMenuContent>
        </DropdownMenu>

        {saveState === null ? (
          <p className="ml-1 hidden h-9 items-center gap-1.5 px-2 text-sm text-muted-foreground md:inline-flex">
            <Check className="size-4" aria-hidden="true" />
            Salvată
          </p>
        ) : (
          <Button onClick={onSave} disabled={saving} className="ml-1 h-11 px-4 md:h-9">
            {saving ? 'Se salvează…' : 'Salvează'}
          </Button>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// The map side

function MapArea({
  view,
  state,
  panelOpen,
  place,
  onPlace,
  onOpenPanel,
  onView,
  onCountyLines,
}: Readonly<{
  view: ViewKind
  state: EditorState
  panelOpen: boolean
  place: PlaceId | null
  onPlace: (place: PlaceId | null) => void
  onOpenPanel: () => void
  onView: (view: ViewKind) => void
  onCountyLines: (on: boolean) => void
}>) {
  const active = state.series.find((item) => item.id === state.activeSeriesId)
  return (
    <div className="relative flex min-h-[60vh] flex-1 items-center justify-center bg-muted/40 p-6 text-center text-sm text-muted-foreground lg:min-h-0">
      {panelOpen ? null : (
        // The folded panel: the way back and the view switch, so Tabel and Analiză stay one click away at full width.
        <div className="absolute top-3 left-3 z-10 hidden items-center gap-1 rounded-lg border bg-background p-1 shadow-sm lg:flex">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" className="h-8 gap-1.5 px-2 font-normal" aria-controls="maps-map-panel" aria-expanded={false} onClick={onOpenPanel}>
                <PanelLeftOpen className="size-4" aria-hidden="true" />
                Panou
              </Button>
            </TooltipTrigger>
            <TooltipContent>Arată panoul</TooltipContent>
          </Tooltip>
          <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
          <div role="group" aria-label="Ce arată pagina" className="flex gap-0.5">
            {VIEWS.map(([key, label, Icon]) => (
              <IconAction key={key} label={label} aria-pressed={view === key} onClick={() => onView(key)} className={cn('md:size-8', view === key && 'bg-muted text-foreground')}>
                <Icon className="size-4" aria-hidden="true" />
              </IconAction>
            ))}
          </div>
        </div>
      )}
      {view === 'map' ? (
        <>
          <div className={cn('absolute top-3 right-3 flex flex-col gap-1.5', place && 'lg:right-[372px]')}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" className="size-11 bg-background shadow-sm md:size-9" aria-label="Caută un loc pe hartă" onClick={() => toast('Căutarea pe hartă (neschimbată)')}>
                  <Search className="size-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">Caută un loc</TooltipContent>
            </Tooltip>
            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="icon" className="size-11 bg-background shadow-sm md:size-9" aria-label="Straturi">
                      <Layers className="size-4" aria-hidden="true" />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="left">Straturi</TooltipContent>
              </Tooltip>
              <PopoverContent align="end" side="bottom" className="w-60 p-2 text-sm">
                <LayerSwitch label="Contururile județelor" checked={state.countyLines} disabled={state.boundaries === 'County'} onChange={onCountyLines} />
                <LayerSwitch label="Drumuri" checked={false} onChange={() => toast('Drumuri (neschimbat)')} />
                <LayerSwitch label="Grila populației" checked={false} onChange={() => toast('Grila populației (neschimbată)')} />
              </PopoverContent>
            </Popover>
          </div>
          <div className="grid justify-items-center gap-2">
            <span>Harta (neschimbată în acest prototip)</span>
            {/* Two stand-ins for UATs on the map: a click on one opens or replaces the details; anywhere else closes them. */}
            <div className="absolute top-20 left-4 flex flex-col items-start gap-2">
              {(Object.keys(PLACES) as PlaceId[]).map((id) => (
                <Button key={id} data-uat="" variant="outline" aria-pressed={place === id} className={cn('h-9 bg-background font-normal', place === id && 'border-primary')} onClick={() => onPlace(id)}>
                  {PLACES[id].name}
                </Button>
              ))}
            </div>
          </div>
          {active ? (
            <div className="absolute bottom-4 left-4 w-64 rounded-md border bg-background p-3 text-left text-xs shadow-sm">
              <p className="mb-2 font-medium text-foreground">{active.title}</p>
              <div className="h-2 rounded-full bg-[linear-gradient(90deg,#fff7bc,#d7301f)]" aria-hidden="true" />
              <div className="mt-1.5 flex justify-between tabular-nums">
                <span>2,3 mld.</span>
                <span>3,5 mld.</span>
              </div>
            </div>
          ) : (
            <p className="absolute inset-x-0 bottom-6 mx-auto w-fit rounded-md border bg-background px-3 py-2 text-sm shadow-sm">Alege o serie din panou ca s-o vezi pe hartă.</p>
          )}
        </>
      ) : (
        <span>{view === 'table' ? 'Tabelul' : 'Analiza'} (neschimbat în acest prototip)</span>
      )}
      {place && view === 'map' ? <PlacePanel placeId={place} state={state} onClose={() => onPlace(null)} /> : null}
    </div>
  )
}

function LayerSwitch({ label, checked, disabled, onChange }: Readonly<{ label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }>) {
  return (
    <label className={cn('flex min-h-11 items-center justify-between gap-3 rounded-md px-2 sm:min-h-9', disabled ? 'text-muted-foreground' : 'cursor-pointer hover:bg-muted/60')}>
      {label}
      <Switch checked={checked && !disabled} disabled={disabled} onCheckedChange={onChange} />
    </label>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Detalii and Versiuni

const MAP_VISIBILITY: ReadonlyArray<readonly [MapVisibility, string]> = [
  ['private', 'Doar tu o vezi și o editezi.'],
  ['public', 'Oricine are linkul o vede; doar tu o editezi.'],
]

/** „Detalii”: title, description and who sees the map, the series page's sheet; changes apply as typed and Save keeps them. */
function MapDetailsSheet({
  open,
  state,
  publicId,
  onOpenChange,
  onChange,
  onCopyLink,
}: Readonly<{ open: boolean; state: EditorState; publicId: string | null; onOpenChange: (open: boolean) => void; onChange: (patch: Partial<EditorState>) => void; onCopyLink: () => void }>) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md" closeClassName="top-3 right-3 size-11 inline-flex items-center justify-center sm:size-8">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>Detalii</SheetTitle>
          <SheetDescription className="sr-only">Titlul, descrierea și cine vede harta.</SheetDescription>
        </SheetHeader>
        <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-5">
          <div className="grid gap-1.5">
            <label htmlFor="maps-map-title" className="text-sm font-medium">
              Titlu
            </label>
            <Input id="maps-map-title" value={state.title} onChange={(event) => onChange({ title: event.currentTarget.value })} className={cn(FIELD, 'h-11 sm:h-9')} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="maps-map-description" className="text-sm font-medium">
              Descriere
            </label>
            <Textarea id="maps-map-description" rows={4} placeholder="Ce arată harta și de unde vin datele." value={state.description} onChange={(event) => onChange({ description: event.currentTarget.value })} className={FIELD} />
          </div>
          <fieldset className="grid gap-0.5">
            <legend className="mb-1 text-sm font-medium">Cine o vede</legend>
            {MAP_VISIBILITY.map(([key, meaning]) => (
              <label key={key} className="-mx-2 flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-muted/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <input type="radio" name="maps-map-visibility" value={key} checked={state.visibility === key} onChange={() => onChange({ visibility: key })} className="mt-1 size-4 accent-primary dark:scheme-dark" />
                <span className="grid gap-0.5">
                  <VisibilityMark visibility={key} className="text-sm font-medium" />
                  <span className="text-xs text-muted-foreground">{meaning}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {publicId ? (
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Linkul public</span>
              <div className="flex gap-2">
                <Input readOnly value={`transparenta.eu/maps/public/${publicId}`} aria-label="Linkul public" className={cn(FIELD, 'h-11 bg-muted/50 sm:h-9')} />
                <Button variant="outline" className={TOUCH} onClick={onCopyLink}>
                  Copiază
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        <div className="border-t px-5 py-3">
          <Button className="h-11 w-full sm:h-9" onClick={() => onOpenChange(false)}>
            Gata
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** One „Versiuni” for both kinds, the saved ones first; today they live in „Setări hartă” and in a dashed panel button. */
function VersionsDialog({ open, snapshotCount, onClose }: Readonly<{ open: boolean; snapshotCount: number; onClose: () => void }>) {
  const [kind, setKind] = useState<'saved' | 'local'>('saved')
  const saved = Array.from({ length: Math.min(snapshotCount, 5) }, (_, index) => ({ at: new Date(Date.UTC(2026, 11, 8 - index * 2, 12 - index, 10)).toISOString(), state: index % 3 === 0 ? 'public' : 'private' }) as const)
  const local = [{ at: '2026-12-08T15:40:00Z' }, { at: '2026-12-08T11:05:00Z' }]
  const rows = kind === 'saved' ? saved : local
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Versiuni</DialogTitle>
          <DialogDescription>{kind === 'saved' ? 'Fiecare salvare păstrează o versiune. Revii la una și o salvezi din nou.' : 'Le ține doar acest browser, ca plasă de siguranță.'}</DialogDescription>
        </DialogHeader>
        <div role="group" aria-label="Felul versiunilor" className={cn(TRACK, 'w-fit grid-cols-2')}>
          {(
            [
              ['saved', 'Salvate'],
              ['local', 'În acest browser'],
            ] as const
          ).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)} className={cn(SEGMENT, 'sm:h-7', kind === key ? SEGMENT_ON : SEGMENT_OFF)}>
              {label}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nicio versiune încă.</p>
        ) : (
          <ul className="-mx-2 max-h-72 divide-y overflow-y-auto">
            {rows.map((row, index) => (
              <li key={row.at} className="flex items-center gap-3 px-2 py-2">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{formatAge(row.at)}</p>
                  <p className="text-xs text-muted-foreground">{'state' in row ? <VisibilityMark visibility={row.state} /> : index === 0 ? 'automat' : 'păstrată de tine'}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11 sm:h-8"
                  onClick={() => {
                    toast.success('Ai revenit la versiunea aleasă. Salvează ca s-o păstrezi.')
                    onClose()
                  }}
                >
                  Revino la ea
                </Button>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="ghost" className={TOUCH} onClick={onClose}>
            Închide
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
