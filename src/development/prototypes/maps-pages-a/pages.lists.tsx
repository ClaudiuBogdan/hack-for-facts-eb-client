import { useState, type ReactNode } from 'react'
import { Copy, ExternalLink, History, MapPlus, MoreHorizontal, Pencil, RefreshCcw, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { compareRo, formatCount, formatFull, formatWhen, plural, type LocalDraft, type MapItem, type SeriesItem } from './pages.data'
import { DotLoader, PAGE_COLUMN, SectionHead, VisibilityMark } from './pages.head'
import { nextId, nowIso, ProtoLink, removeWithUndo, useGo, useProtoSearch, useSetSearch, useStore, type DataState } from './pages.store'

// ————— Shared list parts —————

const PAGE_SIZE = 20

/** The row's grid: a title that takes the rest, then fixed columns from `md`; a phone keeps title + "⋯". */
const ROW_BASE = 'relative grid items-center gap-x-4 px-3 py-2.5 sm:px-4'

function ListHeader({ columns, className, rightFrom = 2 }: Readonly<{ columns: readonly string[]; className: string; rightFrom?: number }>) {
  return (
    <div aria-hidden="true" className={cn(ROW_BASE, className, 'hidden border-b py-2 text-xs text-muted-foreground md:grid')}>
      {columns.map((column, index) => (
        <span key={column || index} className={index >= rightFrom && index < columns.length - 1 ? 'text-right' : undefined}>
          {column}
        </span>
      ))}
    </div>
  )
}

/** The meta pieces: a "·" line on a phone, columns from `md` (`md:contents` lifts them into the row's grid). */
function Meta({ items }: Readonly<{ items: readonly { readonly key: string; readonly node: ReactNode; readonly align?: 'right' }[] }>) {
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground md:contents md:text-sm">
      {items.map((item, index) => (
        <span key={item.key} className={cn('inline-flex items-center gap-1.5 md:whitespace-nowrap', item.align === 'right' && 'md:justify-end md:tabular-nums')}>
          {index > 0 ? (
            <span aria-hidden="true" className="md:hidden">
              ·
            </span>
          ) : null}
          {item.node}
        </span>
      ))}
    </div>
  )
}

/** The row is the link (its title stretches over the row); the "⋯" sits above it, always visible (R13-C2, R13-I6). */
function RowTitle({ children, to, sub }: Readonly<{ children: ReactNode; to: Parameters<typeof ProtoLink>[0]['to']; sub?: ReactNode }>) {
  return (
    <div className="min-w-0">
      <ProtoLink
        to={to}
        className="line-clamp-2 text-sm font-medium text-foreground after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring md:line-clamp-1"
      >
        {children}
      </ProtoLink>
      {sub}
    </div>
  )
}

function RowMenu({ label, children, defaultOpen }: Readonly<{ label: string; children: ReactNode; defaultOpen?: boolean }>) {
  return (
    <DropdownMenu defaultOpen={defaultOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} className="relative z-10 size-11 justify-self-end text-muted-foreground hover:text-foreground md:size-9">
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ListSearch({ placeholder }: Readonly<{ placeholder: string }>) {
  const { q } = useProtoSearch()
  const setSearch = useSetSearch()
  return (
    <label className="relative block w-full sm:w-64">
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input type="search" defaultValue={q ?? ''} placeholder={placeholder} onChange={(event) => setSearch({ q: event.target.value || undefined })} className="h-9 pl-8 text-base sm:text-sm" />
    </label>
  )
}

function ListFailure({ what, onRetry }: Readonly<{ what: string; onRetry: () => void }>) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium">Nu am putut încărca {what}.</p>
        <p className="text-sm text-muted-foreground">Încearcă din nou; dacă tot nu merge, revino puțin mai târziu.</p>
      </div>
      <Button type="button" variant="outline" onClick={onRetry}>
        <RefreshCcw aria-hidden="true" />
        Încearcă din nou
      </Button>
    </div>
  )
}

function EmptyList({ title, lede, children }: Readonly<{ title: string; lede: string; children?: ReactNode }>) {
  return (
    <div className="rounded-lg border border-dashed px-4 py-10 text-center sm:px-8">
      <p className="text-base font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-[52ch] text-sm text-muted-foreground">{lede}</p>
      {children ? <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">{children}</div> : null}
    </div>
  )
}

function MoreButton({ shown, total, onMore }: Readonly<{ shown: number; total: number; onMore: () => void }>) {
  if (shown >= total) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t px-3 py-2 text-sm text-muted-foreground sm:px-4">
      <span className="tabular-nums">
        {formatCount(shown)} din {formatCount(total)}
      </span>
      <Button type="button" variant="ghost" size="sm" onClick={onMore}>
        Încarcă încă {formatCount(Math.min(PAGE_SIZE, total - shown))}
      </Button>
    </div>
  )
}

function When({ iso }: Readonly<{ iso: string }>) {
  return (
    <time dateTime={iso} title={formatFull(iso)}>
      {formatWhen(iso)}
    </time>
  )
}

const matches = (title: string, q: string | undefined) => !q || title.toLocaleLowerCase('ro').includes(q.toLocaleLowerCase('ro'))

/** Confirm only a delete that takes content with it (owner's rule); every delete gets the undo notice. */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  body,
  action,
  onConfirm,
}: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void; title: string; body: ReactNode; action: string; onConfirm: () => void }>) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="text-sm text-muted-foreground">{body}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// ————— /maps/editor: my maps —————

const MAP_GRID = 'grid-cols-[minmax(0,1fr)_2.75rem] md:grid-cols-[minmax(0,1fr)_7.5rem_6rem_7rem_2.25rem]'

function versionsLabel(count: number) {
  return count === 0 ? 'nesalvată' : plural(count, 'versiune', 'versiuni', 'de versiuni')
}

function MapRow({
  map,
  menuOpen,
  onRename,
  onCopyVersion,
  onDelete,
}: Readonly<{ map: MapItem; menuOpen?: boolean; onRename: () => void; onCopyVersion: () => void; onDelete: () => void }>) {
  const { setMaps } = useStore()
  const go = useGo()
  const copy = () => {
    const id = nextId('map-copie')
    const title = `${map.title} (copie)`
    setMaps((maps) => [{ ...map, id, title, state: 'private', publicId: null, snapshotCount: 1, updatedAt: nowIso() }, ...maps])
    toast(`Ai făcut o copie: „${title}”, privată.`, { action: { label: 'Deschide', onClick: () => go({ screen: 'editor', id }) } })
  }
  return (
    <li className={cn(ROW_BASE, MAP_GRID, 'transition-colors hover:bg-muted/50')}>
      <RowTitle to={{ screen: 'editor', id: map.id }}>{map.title}</RowTitle>
      <div className="col-start-1 row-start-2 md:hidden">
        <Meta
          items={[
            { key: 'vis', node: <VisibilityMark visibility={map.state} className="text-xs" /> },
            { key: 'ver', node: versionsLabel(map.snapshotCount) },
            { key: 'when', node: <When iso={map.updatedAt} /> },
          ]}
        />
      </div>
      <VisibilityMark visibility={map.state} className="hidden md:inline-flex" />
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground md:block">{map.snapshotCount === 0 ? 'nesalvată' : formatCount(map.snapshotCount)}</span>
      <span className="hidden text-right text-sm text-muted-foreground md:block">
        <When iso={map.updatedAt} />
      </span>
      <div className="col-start-2 row-span-2 row-start-1 md:col-start-auto md:row-span-1 md:row-start-auto">
        <RowMenu label={`Acțiuni pentru „${map.title}”`} defaultOpen={menuOpen}>
          {map.state === 'public' ? (
            <DropdownMenuItem onSelect={() => toast('Harta publică s-ar deschide într-o filă nouă.')}>
              <ExternalLink aria-hidden="true" />
              Vezi harta publică
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={onRename}>
            <Pencil aria-hidden="true" />
            Redenumește
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={copy}>
            <Copy aria-hidden="true" />
            Fă o copie
          </DropdownMenuItem>
          {map.snapshotCount > 1 ? (
            <DropdownMenuItem onSelect={onCopyVersion}>
              <History aria-hidden="true" />
              Copie dintr-o versiune mai veche…
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
            <Trash2 aria-hidden="true" />
            Șterge
          </DropdownMenuItem>
        </RowMenu>
      </div>
    </li>
  )
}

function RenameDialog({ map, onClose }: Readonly<{ map: MapItem | null; onClose: () => void }>) {
  const { setMaps } = useStore()
  const [title, setTitle] = useState('')
  return (
    <Dialog
      open={map !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={() => setTitle(map?.title ?? '')}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!map || !title.trim()) return
            setMaps((maps) => maps.map((entry) => (entry.id === map.id ? { ...entry, title: title.trim() } : entry)))
            onClose()
          }}
        >
          <DialogHeader>
            <DialogTitle>Redenumește harta</DialogTitle>
            <DialogDescription className="sr-only">Titlul hărții</DialogDescription>
          </DialogHeader>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Titlul hărții" className="my-4 text-base sm:text-sm" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Anulează
            </Button>
            <Button type="submit" disabled={!title.trim()}>
              Salvează
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Copie dintr-o versiune mai veche": the versions with their date and note, so they can be told apart (R13-M9). */
function VersionsDialog({ map, onClose }: Readonly<{ map: MapItem | null; onClose: () => void }>) {
  const { setMaps } = useStore()
  // The latest is „Fă o copie” in the row menu; this dialog lists the older ones.
  const versions = map ? Array.from({ length: map.snapshotCount - 1 }, (_, index) => index + 1) : []
  const notes = ['Înainte de schimbarea intervalelor', 'Varianta trimisă la redacție', 'Prima variantă publică', '', 'Cu populația din 2021', '', '']
  return (
    <Dialog
      open={map !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copie dintr-o versiune mai veche</DialogTitle>
          <DialogDescription>Copia e o hartă nouă, privată. „{map?.title}” rămâne cum e.</DialogDescription>
        </DialogHeader>
        <ul className="-mx-2 max-h-80 divide-y overflow-y-auto">
          {versions.map((index) => {
            const iso = new Date(Date.parse(map?.updatedAt ?? nowIso()) - index * 4 * 86_400_000).toISOString()
            return (
              <li key={index}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    if (!map) return
                    const title = `${map.title} (copie)`
                    setMaps((maps) => [{ ...map, id: nextId('map-copie'), title, state: 'private', publicId: null, snapshotCount: 1, updatedAt: nowIso() }, ...maps])
                    toast(`Ai făcut o copie: „${title}”, privată.`)
                    onClose()
                  }}
                >
                  <span className="min-w-0">
                    <span className="block">{`Versiunea ${map ? map.snapshotCount - index : ''}`}</span>
                    {notes[index] ? <span className="block truncate text-xs text-muted-foreground">{notes[index]}</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    <When iso={iso} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Anulează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function MapsListScreen({ state }: Readonly<{ state: DataState }>) {
  const { maps, series, setMaps } = useStore()
  const { q, deschis } = useProtoSearch()
  const go = useGo()
  const setSearch = useSetSearch()
  const [shown, setShown] = useState(PAGE_SIZE)
  const [renaming, setRenaming] = useState<MapItem | null>(null)
  const [versionsOf, setVersionsOf] = useState<MapItem | null>(null)
  const [confirming, setConfirming] = useState<MapItem | null>(() => (deschis === 'sterge' ? (maps[0] ?? null) : null))

  const visible = state === 'gol' ? [] : maps
  const filtered = visible.filter((map) => matches(map.title, q))
  const loaded = state !== 'incarcare' && state !== 'eroare'
  const counts = loaded ? { harti: visible.length, serii: state === 'gol' ? 0 : series.filter((item) => item.mine).length } : {}

  const deleteNow = (map: MapItem) => removeWithUndo({ item: map, set: setMaps, message: `Ai șters harta „${map.title}”.` })

  return (
    <div className={cn(PAGE_COLUMN, 'py-5 sm:py-8')}>
      <SectionHead current="harti" counts={counts} primary={{ label: 'Hartă nouă', onClick: () => go({ screen: 'editor', id: 'nou' }) }} />
      <div className="mt-4 sm:mt-6">
        {state === 'incarcare' ? <DotLoader label="Se încarcă hărțile" /> : null}
        {state === 'eroare' ? <ListFailure what="hărțile tale" onRetry={() => setSearch({ stare: undefined })} /> : null}
        {loaded && visible.length === 0 ? (
          <EmptyList title="Încă nu ai nicio hartă" lede="O hartă pune una sau mai multe serii de date pe UAT-urile sau județele țării. Începe cu o hartă goală.">
            <Button type="button" onClick={() => go({ screen: 'editor', id: 'nou' })}>
              Hartă nouă
            </Button>
          </EmptyList>
        ) : null}
        {loaded && visible.length > 0 ? (
          <>
            {visible.length > 8 ? (
              <div className="mb-3">
                <ListSearch placeholder="Caută o hartă după titlu" />
              </div>
            ) : null}
            <div className="rounded-lg border">
              <ListHeader columns={['Titlu', 'Vizibilitate', 'Versiuni', 'Modificată', '']} className={MAP_GRID} />
              {filtered.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">Nicio hartă nu are „{q}” în titlu.</p> : null}
              <ul className="divide-y">
                {filtered.slice(0, shown).map((map, index) => (
                  <MapRow
                    key={map.id}
                    map={map}
                    menuOpen={deschis === 'meniu' && index === 0}
                    onRename={() => setRenaming(map)}
                    onCopyVersion={() => setVersionsOf(map)}
                    onDelete={() => (map.snapshotCount > 0 ? setConfirming(map) : deleteNow(map))}
                  />
                ))}
              </ul>
              <MoreButton shown={Math.min(shown, filtered.length)} total={filtered.length} onMore={() => setShown((count) => count + PAGE_SIZE)} />
            </div>
          </>
        ) : null}
      </div>
      <RenameDialog map={renaming} onClose={() => setRenaming(null)} />
      <VersionsDialog map={versionsOf} onClose={() => setVersionsOf(null)} />
      <ConfirmDelete
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
        title={`Ștergi harta „${confirming?.title ?? ''}”?`}
        body={
          <p>
            {confirming?.snapshotCount === 1 ? 'Se șterge și singura ei versiune.' : `Se șterg și cele ${confirming ? plural(confirming.snapshotCount, 'versiune', 'versiuni', 'de versiuni') : ''} ale ei.`}
            {confirming?.state === 'public' ? ' Linkul public nu va mai funcționa.' : ''} Seriile de date rămân.
          </p>
        }
        action="Șterge harta"
        onConfirm={() => {
          if (confirming) deleteNow(confirming)
          setConfirming(null)
        }}
      />
    </div>
  )
}

// ————— /maps/datasets: data series —————

const SERIES_GRID = 'grid-cols-[minmax(0,1fr)_2.75rem] md:grid-cols-[minmax(0,1fr)_7.5rem_5.5rem_5rem_7rem_2.25rem]'
const PUBLIC_GRID = 'grid-cols-[minmax(0,1fr)_2.75rem] md:grid-cols-[minmax(0,1fr)_5.5rem_7rem_2.25rem]'

export const valueCount = (series: { readonly values: Readonly<Record<string, string>> }) => Object.keys(series.values).length

export function useSeriesActions() {
  const { setSeries, setMaps } = useStore()
  const go = useGo()
  return {
    copy: (item: SeriesItem) => {
      const id = nextId('ser-copie')
      const title = `${item.title} (copie)`
      setSeries((all) => [{ ...item, id, title, mine: true, visibility: 'private', referenceCount: 0, updatedAt: nowIso() }, ...all])
      toast(`Ai făcut o copie: „${title}”, privată.`, { action: { label: 'Deschide', onClick: () => go({ screen: 'serie', id }) } })
    },
    startMap: (item: SeriesItem) => {
      const id = nextId('map-noua')
      setMaps((maps) => [{ id, title: 'Hartă fără titlu', state: 'private', publicId: null, snapshotCount: 0, updatedAt: nowIso(), seriesIds: [item.id] }, ...maps])
      go({ screen: 'editor', id })
    },
  }
}

function SeriesRow({
  item,
  menuOpen,
  onDelete,
}: Readonly<{ item: SeriesItem; menuOpen?: boolean; onDelete: () => void }>) {
  const actions = useSeriesActions()
  const values = valueCount(item)
  return (
    <li className={cn(ROW_BASE, SERIES_GRID, 'transition-colors hover:bg-muted/50')}>
      <RowTitle to={{ screen: 'serie', id: item.id }}>{item.title}</RowTitle>
      <div className="col-start-1 row-start-2 md:hidden">
        <Meta
          items={[
            { key: 'vis', node: <VisibilityMark visibility={item.visibility} className="text-xs" /> },
            { key: 'val', node: values === 0 ? 'fără valori' : plural(values, 'valoare', 'valori', 'de valori') },
            { key: 'when', node: <When iso={item.updatedAt} /> },
          ]}
        />
      </div>
      <VisibilityMark visibility={item.visibility} className="hidden md:inline-flex" />
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground md:block">{values === 0 ? '—' : formatCount(values)}</span>
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground md:block">{item.referenceCount === 0 ? '—' : formatCount(item.referenceCount)}</span>
      <span className="hidden text-right text-sm text-muted-foreground md:block">
        <When iso={item.updatedAt} />
      </span>
      <div className="col-start-2 row-span-2 row-start-1 md:col-start-auto md:row-span-1 md:row-start-auto">
        <RowMenu label={`Acțiuni pentru „${item.title}”`} defaultOpen={menuOpen}>
          <DropdownMenuItem onSelect={() => actions.startMap(item)}>
            <MapPlus aria-hidden="true" />
            Folosește într-o hartă nouă
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.copy(item)}>
            <Copy aria-hidden="true" />
            Fă o copie
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
            <Trash2 aria-hidden="true" />
            Șterge
          </DropdownMenuItem>
        </RowMenu>
      </div>
    </li>
  )
}

function PublicSeriesRow({ item }: Readonly<{ item: SeriesItem }>) {
  const actions = useSeriesActions()
  const values = valueCount(item)
  return (
    <li className={cn(ROW_BASE, PUBLIC_GRID, 'transition-colors hover:bg-muted/50')}>
      <RowTitle to={{ screen: 'serie', id: item.id }} sub={item.unit ? <span className="hidden text-xs text-muted-foreground md:block">{item.unit}</span> : undefined}>
        {item.title}
      </RowTitle>
      <div className="col-start-1 row-start-2 md:hidden">
        <Meta
          items={[
            ...(item.unit ? [{ key: 'unit', node: item.unit }] : []),
            { key: 'val', node: plural(values, 'valoare', 'valori', 'de valori') },
            { key: 'when', node: <When iso={item.updatedAt} /> },
          ]}
        />
      </div>
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground md:block">{formatCount(values)}</span>
      <span className="hidden text-right text-sm text-muted-foreground md:block">
        <When iso={item.updatedAt} />
      </span>
      <div className="col-start-2 row-span-2 row-start-1 md:col-start-auto md:row-span-1 md:row-start-auto">
        <RowMenu label={`Acțiuni pentru „${item.title}”`}>
          <DropdownMenuItem onSelect={() => actions.startMap(item)}>
            <MapPlus aria-hidden="true" />
            Folosește într-o hartă nouă
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.copy(item)}>
            <Copy aria-hidden="true" />
            Fă o copie în seriile mele
          </DropdownMenuItem>
        </RowMenu>
      </div>
    </li>
  )
}

/** New series live in this browser until their first save; here they are found again (R13-C4). */
function DraftsBlock({ drafts }: Readonly<{ drafts: readonly LocalDraft[] }>) {
  const { setDrafts } = useStore()
  const [confirming, setConfirming] = useState<LocalDraft | null>(null)
  if (drafts.length === 0) return null
  const discard = (draft: LocalDraft) => removeWithUndo({ item: draft, set: setDrafts, message: `Ai renunțat la ciorna „${draft.title || 'Serie fără titlu'}”.` })
  return (
    <section aria-labelledby="drafts-title" className="mb-5">
      <h2 id="drafts-title" className="mb-2 flex items-baseline gap-2 text-sm font-medium">
        Nesalvate
        <span className="text-xs font-normal text-muted-foreground">doar în acest browser, până le salvezi</span>
      </h2>
      <ul className="divide-y rounded-lg border border-dashed">
        {drafts.map((draft) => {
          const values = valueCount(draft)
          return (
            <li key={draft.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:px-4">
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate text-sm font-medium">{draft.title || 'Serie fără titlu'}</p>
                <p className="text-xs text-muted-foreground">
                  {values === 0 ? 'fără valori' : plural(values, 'valoare', 'valori', 'de valori')} · <When iso={draft.updatedAt} />
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => (values > 0 ? setConfirming(draft) : discard(draft))}>
                  Renunță
                </Button>
                <Button asChild variant="outline" size="sm" className="h-9">
                  <ProtoLink to={{ screen: 'serie-noua', id: draft.id }}>Continuă</ProtoLink>
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      <ConfirmDelete
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
        title="Renunți la ciornă?"
        body={
          <p>
            „{confirming?.title || 'Serie fără titlu'}” are {confirming ? plural(valueCount(confirming), 'valoare', 'valori', 'de valori') : ''}{' '}
            {confirming && valueCount(confirming) === 1 ? 'care nu a fost salvată' : 'care nu au fost salvate'}.
          </p>
        }
        action="Renunță la ciornă"
        onConfirm={() => {
          if (confirming) discard(confirming)
          setConfirming(null)
        }}
      />
    </section>
  )
}

/** The server refuses to delete a series that maps still use; say which, instead of offering a delete that fails. */
export function InUseDialog({ item, onClose }: Readonly<{ item: SeriesItem | null; onClose: () => void }>) {
  const { maps } = useStore()
  const using = item ? maps.filter((map) => map.seriesIds.includes(item.id)) : []
  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Seria e folosită în {item ? plural(item.referenceCount, 'hartă', 'hărți', 'de hărți') : ''}</DialogTitle>
          <DialogDescription>{using.length === 1 ? 'Scoate-o din această hartă, apoi o poți șterge.' : 'Scoate-o din aceste hărți, apoi o poți șterge.'}</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-md border">
          {using.map((map) => (
            <li key={map.id}>
              <ProtoLink to={{ screen: 'editor', id: map.id }} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-muted">
                <span className="truncate">{map.title}</span>
                <VisibilityMark visibility={map.state} className="shrink-0 text-xs" />
              </ProtoLink>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Închide
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ListToggle({ current, mine, others }: Readonly<{ current: 'ale-mele' | 'publice'; mine?: number; others?: number }>) {
  const item = (key: 'ale-mele' | 'publice', label: string, count: number | undefined) => (
    <ProtoLink
      to={{ screen: 'serii', lista: key === 'publice' ? 'publice' : undefined }}
      aria-current={current === key ? 'page' : undefined}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        current === key ? 'bg-background font-medium text-foreground shadow-2xs' : 'text-foreground/75 hover:text-foreground',
      )}
    >
      {label}
      {count === undefined ? null : <span className="tabular-nums text-foreground/75">{formatCount(count)}</span>}
    </ProtoLink>
  )
  return (
    <nav aria-label="Ce serii" className="inline-flex shrink-0 rounded-lg bg-muted p-0.5">
      {item('ale-mele', 'Ale mele', mine)}
      {item('publice', 'Publice', others)}
    </nav>
  )
}

export function SeriesListScreen({ state }: Readonly<{ state: DataState }>) {
  const { series, drafts, maps, setSeries } = useStore()
  const { lista, q, deschis } = useProtoSearch()
  const go = useGo()
  const setSearch = useSetSearch()
  const [shown, setShown] = useState(PAGE_SIZE)
  const mine = state === 'gol' ? [] : series.filter((item) => item.mine)
  const others = state === 'gol' ? [] : series.filter((item) => !item.mine).sort((a, b) => compareRo(a.title, b.title))
  const [confirming, setConfirming] = useState<SeriesItem | null>(() => (deschis === 'sterge' ? (mine.find((item) => item.referenceCount === 0 && valueCount(item) > 0) ?? null) : null))
  const [inUse, setInUse] = useState<SeriesItem | null>(() => (deschis === 'in-uz' ? (mine.find((item) => item.referenceCount > 0) ?? null) : null))
  const current = lista === 'publice' ? 'publice' : 'ale-mele'
  const loaded = state !== 'incarcare' && state !== 'eroare'
  const list = current === 'publice' ? others : mine
  const filtered = list.filter((item) => matches(item.title, q))
  const visibleDrafts = state === 'gol' ? [] : drafts

  const newSeries = (openImport?: boolean) => {
    // The draft is kept from its first change on; an untouched "Serie nouă" leaves nothing behind.
    void go({ screen: 'serie-noua', id: nextId('draft'), deschis: openImport ? 'import' : undefined })
  }
  const deleteNow = (item: SeriesItem) => removeWithUndo({ item, set: setSeries, message: `Ai șters seria „${item.title}”.` })
  const onDelete = (item: SeriesItem) => {
    if (item.referenceCount > 0) setInUse(item)
    else if (valueCount(item) > 0) setConfirming(item)
    else deleteNow(item)
  }

  return (
    <div className={cn(PAGE_COLUMN, 'py-5 sm:py-8')}>
      <SectionHead current="serii" counts={loaded ? { harti: state === 'gol' ? 0 : maps.length, serii: mine.length } : {}} primary={{ label: 'Serie nouă', onClick: () => newSeries() }} />
      <div className="mt-4 flex flex-col gap-3 sm:mt-6 sm:flex-row sm:items-center sm:justify-between">
        <ListToggle current={current} mine={loaded ? mine.length : undefined} others={loaded ? others.length : undefined} />
        {loaded && list.length > 8 ? <ListSearch placeholder={current === 'publice' ? 'Caută o serie publică' : 'Caută în seriile tale'} /> : null}
      </div>
      <div className="mt-4">
        {state === 'incarcare' ? <DotLoader label="Se încarcă seriile de date" /> : null}
        {state === 'eroare' ? <ListFailure what={current === 'publice' ? 'seriile publice' : 'seriile tale'} onRetry={() => setSearch({ stare: undefined })} /> : null}
        {loaded && current === 'ale-mele' ? <DraftsBlock drafts={visibleDrafts} /> : null}
        {loaded && list.length === 0 && current === 'ale-mele' ? (
          <EmptyList
            title="Încă nu ai nicio serie de date"
            lede="O serie de date are câte o valoare pentru fiecare UAT. O scrii, o lipești dintr-un tabel sau o imporți dintr-un fișier, apoi o pui pe o hartă."
          >
            <Button type="button" onClick={() => newSeries()}>
              Serie nouă
            </Button>
            <Button type="button" variant="outline" onClick={() => newSeries(true)}>
              Importă un fișier
            </Button>
          </EmptyList>
        ) : null}
        {loaded && list.length === 0 && current === 'publice' ? <EmptyList title="Nicio serie publică deocamdată" lede="Când cineva publică o serie de date, o găsești aici." /> : null}
        {loaded && list.length > 0 ? (
          <div className="rounded-lg border">
            {current === 'ale-mele' ? (
              <ListHeader columns={['Titlu', 'Vizibilitate', 'Valori', 'În hărți', 'Modificată', '']} className={SERIES_GRID} />
            ) : (
              <ListHeader columns={['Titlu', 'Valori', 'Modificată', '']} className={PUBLIC_GRID} rightFrom={1} />
            )}
            {filtered.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">Nicio serie nu are „{q}” în titlu.</p> : null}
            <ul className="divide-y">
              {filtered
                .slice(0, shown)
                .map((item, index) =>
                  current === 'ale-mele' ? (
                    <SeriesRow key={item.id} item={item} menuOpen={deschis === 'meniu' && index === 0} onDelete={() => onDelete(item)} />
                  ) : (
                    <PublicSeriesRow key={item.id} item={item} />
                  ),
                )}
            </ul>
            <MoreButton shown={Math.min(shown, filtered.length)} total={filtered.length} onMore={() => setShown((count) => count + PAGE_SIZE)} />
          </div>
        ) : null}
      </div>
      <ConfirmDelete
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
        title={`Ștergi seria „${confirming?.title ?? ''}”?`}
        body={<p>Are {confirming ? plural(valueCount(confirming), 'valoare', 'valori', 'de valori') : ''}. Nicio hartă nu o folosește.</p>}
        action="Șterge seria"
        onConfirm={() => {
          if (confirming) deleteNow(confirming)
          setConfirming(null)
        }}
      />
      <InUseDialog item={inUse} onClose={() => setInUse(null)} />
    </div>
  )
}
