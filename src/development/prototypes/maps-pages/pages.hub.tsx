import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Copy, ExternalLink, Eye, Globe, History, Lock, MapPlus, MoreHorizontal, Pencil, Plus, RefreshCcw, Search, Trash2, Upload } from 'lucide-react'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { TOTAL_UATS, VISIBILITY_NAMES, compareNames, foldText, formatAge, formatCount, hash, plural, type LocalDraft, type MapSummary, type SeriesSummary, type SeriesVisibility } from './pages.model'
import { ScreenLink, text, useGo, usePatchSearch, useProtoSearch, type DemoState } from './pages.nav'
import { holdDelete } from './pages.held-delete'
import { Dot, DotLoader, IconAction, MENU_TOUCH, TOUCH, VisibilityMark, When } from './pages.parts'
import { InUseDialog } from './pages.dialogs'
import { useStore, type ListKey } from './pages.store'

/**
 * The hub: `/maps/editor` and `/maps/datasets` render this one page, and the path is the tab (RATIONALE.md, „Routes”).
 * A one-line head whose title *is* the switch (Hărți · Serii de date, with counts), the tab's one primary action, then a
 * compact table whose rows are links and whose actions are always there. The data-series tab adds its scope (mine /
 * public) and the unsaved drafts kept in this browser.
 */

const PAGE = 20
const WRAP = 'mx-auto w-full max-w-6xl px-4 sm:px-6'

type Tab = 'maps' | 'series'
type Sort = 'updated' | 'name'

interface PendingDelete {
  readonly kind: 'map' | 'series' | 'draft'
  readonly id: string
  readonly title: string
  /** What the item holds, said in the confirmation; null when it holds nothing (no confirmation, the undo is enough). */
  readonly detail: string | null
}

export function Hub({ tab }: Readonly<{ tab: Tab }>) {
  const { search, state } = useProtoSearch()
  const store = useStore()
  const go = useGo()
  const many = state === 'many'
  const empty = state === 'empty'
  const settled = state !== 'loading' && state !== 'error'
  const fixtures = empty ? 'none' : many ? 'many' : 'normal'
  const maps = store.listMaps(fixtures)
  const series = store.listSeries(fixtures)
  const drafts = store.listDrafts(fixtures)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [inUse, setInUse] = useState<SeriesSummary | null>(null)
  const scope = search.scope === 'public' ? 'public' : 'mine'

  // Decision 3: a count shows only once its list has answered in this visit (a cached query); never a request for it.
  const shownList: ListKey = tab === 'maps' ? 'maps' : scope === 'public' ? 'public' : 'series'
  useEffect(() => {
    if (settled) store.markSeen(shownList)
  }, [settled, shownList, store])
  const countOf = (list: ListKey, count: number) => (settled && (list === shownList || store.hasSeen(list)) ? count : null)

  /** Decision 2: gone from the list at once, the DELETE held while the notice shows (`pages.held-delete.ts`). */
  const announceDelete = (item: PendingDelete) => {
    store.remove(item.id)
    const what = item.kind === 'map' ? 'Harta' : item.kind === 'series' ? 'Seria' : 'Ciorna'
    holdDelete({ id: item.id, notice: `${what} „${item.title}” a fost ștearsă.`, send: () => undefined, restore: () => store.restore(item.id) })
  }
  /** A series that maps use cannot go (the server refuses): say which maps instead (from A). Confirm only what holds
   * something; every delete gets the undo notice (the owner's rule). */
  const requestDelete = (item: PendingDelete) => {
    const series = item.kind === 'series' ? store.findSeries(item.id) : undefined
    if (series && series.referenceCount > 0) setInUse(series)
    else if (item.detail === null) announceDelete(item)
    else setPendingDelete(item)
  }

  const newSeries = () => go('series-new', { draftId: store.newDraftId() })
  const newMap = () => go('map', { id: store.newMap(), fresh: 1 })

  return (
    <div className="pb-16">
      <header className={cn(WRAP, 'pt-4 md:pt-6')}>
        <div className="flex items-end justify-between gap-3 border-b">
          <nav aria-label="Hărți și serii de date" className="-mb-px flex min-w-0 items-end gap-5 sm:gap-8">
            <HubTab active={tab === 'maps'} screen="maps" label="Hărți" count={countOf('maps', maps.length)} />
            <HubTab active={tab === 'series'} screen="series" label="Serii de date" count={countOf('series', series.length)} />
          </nav>
          <div className="pb-2">
            <Button onClick={tab === 'maps' ? newMap : newSeries} aria-label={tab === 'maps' ? 'Hartă nouă' : 'Serie nouă'} className="size-11 gap-1.5 px-0 sm:h-9 sm:w-auto sm:px-4">
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{tab === 'maps' ? 'Hartă nouă' : 'Serie nouă'}</span>
            </Button>
          </div>
        </div>
      </header>

      <div className={cn(WRAP, 'pt-4')}>
        {tab === 'maps' ? (
          <MapsTab state={state} maps={maps} onNew={newMap} onDelete={requestDelete} />
        ) : (
          <SeriesTab state={state} scope={scope} series={series} drafts={drafts} publicCount={countOf('public', store.listShared(empty ? 'none' : 'normal').length)} onNew={newSeries} onDelete={requestDelete} />
        )}
      </div>

      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => (open ? undefined : setPendingDelete(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingDelete?.kind === 'map' ? 'Ștergi harta?' : pendingDelete?.kind === 'series' ? 'Ștergi seria de date?' : 'Renunți la ciornă?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              „{pendingDelete?.title}” {pendingDelete?.detail}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={TOUCH}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className={cn(TOUCH, 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
              onClick={() => {
                if (pendingDelete) announceDelete(pendingDelete)
                setPendingDelete(null)
              }}
            >
              {pendingDelete?.kind === 'draft' ? 'Renunță la ciornă' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <InUseDialog series={inUse} maps={inUse ? store.mapsUsing(inUse.id) : []} onClose={() => setInUse(null)} />
    </div>
  )
}

/** A tab of the head (decision 7): links, the active one inside the page's H1 with `aria-current="page"`, the other with
 * an underline on hover. The H1 is a real box, not `display: contents`, which drops the heading role in some browsers. */
function HubTab({ active, screen, label, count }: Readonly<{ active: boolean; screen: Tab; label: string; count: number | null }>) {
  const link = (
    <ScreenLink
      screen={screen}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'inline-flex min-h-11 items-end gap-1.5 rounded-t-sm border-b-2 pb-2 text-xl font-semibold tracking-tight whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-2xl',
        active ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground',
      )}
    >
      {label}
      {count !== null ? (
        <span
          className={cn(
            'inline-flex h-5 min-w-5 items-center justify-center self-center rounded-full px-1.5 text-xs font-medium tracking-normal tabular-nums transition-colors',
            active ? 'bg-foreground/10 text-foreground' : 'bg-muted text-muted-foreground',
          )}
        >
          {formatCount(count)}
        </span>
      ) : null}
    </ScreenLink>
  )
  return active ? <h1 className="flex">{link}</h1> : link
}

// ---------------------------------------------------------------------------------------------------------------------
// Shared table pieces

function useListControls<T extends { readonly title: string; readonly updatedAt: string }>(items: readonly T[]) {
  const { search } = useProtoSearch()
  const query = text(search.q)
  const sort: Sort = search.sort === 'name' ? 'name' : 'updated'
  const shown = typeof search.n === 'number' && search.n > PAGE ? search.n : PAGE
  const folded = foldText(query.trim())
  const matched = items
    .filter((item) => folded === '' || foldText(item.title).includes(folded))
    .sort((first, second) => (sort === 'name' ? compareNames(first.title, second.title) : second.updatedAt.localeCompare(first.updatedAt)))
  return { query, sort, shown, matched, visible: matched.slice(0, shown) }
}

/** The filter field: only past eight rows (the owner's list rule), and the same height before and after it appears. */
function ListSearch({ label, query }: Readonly<{ label: string; query: string }>) {
  const patch = usePatchSearch()
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search"
        aria-label={label}
        placeholder="Caută după nume"
        value={query}
        onChange={(event) => patch({ q: event.currentTarget.value || undefined, n: undefined })}
        className="h-11 pl-9 text-base sm:h-9 sm:text-sm"
      />
    </div>
  )
}

function SortHeader({ label, active, sort, onSort }: Readonly<{ label: string; active: boolean; sort: Sort; onSort: () => void }>) {
  const Arrow = sort === 'name' ? ArrowUp : ArrowDown
  return (
    <button type="button" onClick={onSort} className={cn('inline-flex items-center gap-1 rounded text-left hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', active && 'text-foreground')}>
      {label}
      {active ? (
        <>
          <Arrow className="size-3" aria-hidden="true" />
          <span className="sr-only">(ordonat)</span>
        </>
      ) : null}
    </button>
  )
}

function TableFrame({ columns, head, children, footer }: Readonly<{ columns: string; head: ReactNode; children: ReactNode; footer?: ReactNode }>) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className={cn('hidden h-9 items-center gap-x-3 border-b pr-2 pl-3 text-xs text-muted-foreground md:grid', columns)}>{head}</div>
      <ul className="divide-y">{children}</ul>
      {footer}
    </div>
  )
}

function Row({ columns, children }: Readonly<{ columns: string; children: ReactNode }>) {
  return (
    <li className={cn('group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-2 pr-1 pl-3 transition-colors hover:bg-muted/50 md:h-12 md:gap-x-3 md:py-0 md:pr-2', columns)}>
      {children}
    </li>
  )
}

/** The title is the row's link; its ::after covers the row, the action buttons sit above it. No button inside a link. */
const ROW_LINK =
  'line-clamp-2 text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset md:line-clamp-1 md:block md:truncate'

function Cell({ children, className }: Readonly<{ children: ReactNode; className?: string }>) {
  return <div className={cn('hidden min-w-0 truncate text-sm md:block', className)}>{children}</div>
}

/** The row's facts on a phone. Each fact carries its separator in the gutter to its left; the row is shifted left by
 * that gutter and clipped, so a fact that starts a line (the first, or one that wrapped) shows no stray dot. */
function PhoneMeta({ items }: Readonly<{ items: readonly ReactNode[] }>) {
  return (
    <div className="mt-0.5 overflow-hidden md:hidden">
      <div className="-ml-3 flex flex-wrap items-center text-xs text-muted-foreground">
        {items.map((item, index) => (
          <span key={index} className="relative inline-flex items-center pl-3 whitespace-nowrap">
            <span aria-hidden="true" className="absolute left-1 text-muted-foreground/60">
              ·
            </span>
            {item}
          </span>
        ))}
      </div>
    </div>
  )
}

function Actions({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="relative z-10 flex items-center justify-end gap-0.5">{children}</div>
}

function MoreFooter({ shown, total }: Readonly<{ shown: number; total: number }>) {
  const patch = usePatchSearch()
  if (total <= shown) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
      <span className="tabular-nums">
        {formatCount(shown)} din {formatCount(total)}
      </span>
      <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={() => patch({ n: shown + PAGE })}>
        Arată încă {Math.min(PAGE, total - shown)}
      </Button>
    </div>
  )
}

function ListError({ what }: Readonly<{ what: string }>) {
  const patch = usePatchSearch()
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border px-4 py-10 text-center text-sm">
      <p className="font-medium">Nu am putut încărca {what}.</p>
      <p className="text-muted-foreground">Încearcă din nou; dacă tot nu merge, revino puțin mai târziu.</p>
      <Button variant="outline" className="h-11 gap-2 sm:h-9" onClick={() => patch({ state: undefined })}>
        <RefreshCcw className="size-4" aria-hidden="true" />
        Încearcă din nou
      </Button>
    </div>
  )
}

function EmptyState({ title, lede, children }: Readonly<{ title: string; lede: string; children: ReactNode }>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{lede}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">{children}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Hărți

const MAP_COLUMNS = 'md:grid-cols-[minmax(0,1fr)_7.5rem_5rem_8rem_5.5rem]'

function MapsTab({
  state,
  maps,
  onNew,
  onDelete,
}: Readonly<{ state: DemoState; maps: readonly MapSummary[]; onNew: () => void; onDelete: (item: PendingDelete) => void }>) {
  const controls = useListControls(maps)
  const patch = usePatchSearch()
  const [renaming, setRenaming] = useState<MapSummary | null>(null)
  const [versionsOf, setVersionsOf] = useState<MapSummary | null>(null)

  if (state === 'loading') return <DotLoader label="Se încarcă hărțile" />
  if (state === 'error') return <ListError what="hărțile tale" />
  if (maps.length === 0)
    return (
      <EmptyState title="Nu ai încă nicio hartă." lede="O hartă arată una sau mai multe serii de date pe UAT-uri sau pe județe. Rămâne privată până o publici.">
        <Button onClick={onNew} className="h-11 gap-1.5 sm:h-9">
          <Plus className="size-4" aria-hidden="true" />
          Hartă nouă
        </Button>
      </EmptyState>
    )

  return (
    <>
      {maps.length > 8 ? (
        <div className="mb-3">
          <ListSearch label="Caută în hărți" query={controls.query} />
        </div>
      ) : null}
      {controls.matched.length === 0 ? (
        <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">Nicio hartă nu se potrivește cu „{controls.query}”.</p>
      ) : (
        <TableFrame
          columns={MAP_COLUMNS}
          head={
            <>
              <SortHeader label="Nume" active={controls.sort === 'name'} sort="name" onSort={() => patch({ sort: 'name' })} />
              <span>Vizibilitate</span>
              <span>Versiuni</span>
              <SortHeader label="Modificată" active={controls.sort === 'updated'} sort="updated" onSort={() => patch({ sort: undefined })} />
              <span className="sr-only">Acțiuni</span>
            </>
          }
          footer={<MoreFooter shown={controls.visible.length} total={controls.matched.length} />}
        >
          {controls.visible.map((map) => (
            <MapRow key={map.id} map={map} onRename={setRenaming} onVersions={setVersionsOf} onDelete={onDelete} />
          ))}
        </TableFrame>
      )}
      <RenameDialog map={renaming} onClose={() => setRenaming(null)} />
      <VersionsDialog map={versionsOf} onClose={() => setVersionsOf(null)} />
    </>
  )
}

function versionsLabel(count: number) {
  return count === 0 ? 'nicio versiune' : plural(count, 'versiune', 'versiuni')
}

function MapRow({
  map,
  onRename,
  onVersions,
  onDelete,
}: Readonly<{ map: MapSummary; onRename: (map: MapSummary) => void; onVersions: (map: MapSummary) => void; onDelete: (item: PendingDelete) => void }>) {
  const store = useStore()
  const go = useGo()
  const copy = () => {
    const id = store.copyMap(map)
    toast(`Am creat „${map.title} (copie)”.`, { action: { label: 'Deschide', onClick: () => go('map', { id }) } })
  }
  const toggleVisibility = () => {
    const next = map.state === 'public' ? 'private' : 'public'
    store.setMapVisibility(map.id, next)
    toast(next === 'public' ? `„${map.title}” e acum publică.` : `„${map.title}” e acum privată.`, {
      action: { label: 'Anulează', onClick: () => store.setMapVisibility(map.id, map.state) },
    })
  }
  return (
    <Row columns={MAP_COLUMNS}>
      <div className="min-w-0">
        <ScreenLink screen="map" params={{ id: map.id }} className={ROW_LINK}>
          {map.title}
        </ScreenLink>
        <PhoneMeta items={[<VisibilityMark key="v" visibility={map.state} />, versionsLabel(map.snapshotCount), <When key="w" iso={map.updatedAt} />]} />
      </div>
      <Cell>
        <VisibilityMark visibility={map.state} />
      </Cell>
      <Cell className="text-muted-foreground tabular-nums">
        <span title={versionsLabel(map.snapshotCount)}>{map.snapshotCount === 0 ? '–' : formatCount(map.snapshotCount)}</span>
      </Cell>
      <Cell className="text-muted-foreground">
        <When iso={map.updatedAt} />
      </Cell>
      <Actions>
        {map.state === 'public' ? (
          <IconAction label={`Deschide harta publică „${map.title}”`} tooltip="Deschide harta publică" className="hidden md:inline-flex md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100" asChild>
            <a href={`/maps/public/${map.publicId}`} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          </IconAction>
        ) : (
          <span className="hidden size-9 md:block" aria-hidden="true" />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label={`Acțiuni pentru „${map.title}”`} tooltip="Mai multe acțiuni">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
            {map.state === 'public' ? (
              <DropdownMenuItem asChild>
                <a href={`/maps/public/${map.publicId}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  Deschide harta publică
                </a>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => onRename(map)}>
              <Pencil className="size-4" aria-hidden="true" />
              Redenumește
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleVisibility}>
              {map.state === 'public' ? <Lock className="size-4" aria-hidden="true" /> : <Globe className="size-4" aria-hidden="true" />}
              {map.state === 'public' ? 'Fă-o privată' : 'Publică harta'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={copy}>
              <Copy className="size-4" aria-hidden="true" />
              Creează o copie
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onVersions(map)} disabled={map.snapshotCount < 2}>
              <History className="size-4" aria-hidden="true" />
              Copie din altă versiune…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onSelect={() =>
                onDelete({
                  kind: 'map',
                  id: map.id,
                  title: map.title,
                  detail: map.snapshotCount === 0 ? null : `are ${versionsLabel(map.snapshotCount)}${map.state === 'public' ? ' și e publică: linkul public nu va mai merge.' : '.'}`,
                })
              }
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Șterge
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Actions>
    </Row>
  )
}

function RenameDialog({ map, onClose }: Readonly<{ map: MapSummary | null; onClose: () => void }>) {
  const store = useStore()
  return (
    <Dialog open={map !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        {map ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const title = String(new FormData(event.currentTarget).get('title') ?? '').trim()
              if (title !== '') store.renameMap(map.id, title)
              onClose()
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle>Redenumește harta</DialogTitle>
              <DialogDescription className="sr-only">Titlul hărții, așa cum îl văd cei care o deschid.</DialogDescription>
            </DialogHeader>
            <Input name="title" aria-label="Titlu" defaultValue={map.title} autoFocus className="h-11 text-base sm:h-9 sm:text-sm" />
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" className={TOUCH} onClick={onClose}>
                Anulează
              </Button>
              <Button type="submit" className={TOUCH}>
                Salvează titlul
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/** Today's „Clonează instantaneul”: the versions with what tells them apart (when, how many series, visibility). */
function VersionsDialog({ map, onClose }: Readonly<{ map: MapSummary | null; onClose: () => void }>) {
  const store = useStore()
  const go = useGo()
  const versions = map
    ? Array.from({ length: Math.min(map.snapshotCount, 20) }, (_, index) => ({
        number: map.snapshotCount - index,
        at: new Date(Date.parse(map.updatedAt) - (index * 3 + (index === 0 ? 0 : hash(`${map.id}${index}`) % 3)) * 86_400_000).toISOString(),
        series: (hash(`${map.id}:${index}`) % 3) + 1,
        state: index % 3 === 2 ? 'private' : map.state,
      }))
    : []
  return (
    <Dialog open={map !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg" hideCloseButton>
        <DialogHeader>
          <DialogTitle>Copie din altă versiune</DialogTitle>
          <DialogDescription>
            „{map?.title}” · {map ? versionsLabel(map.snapshotCount) : ''}. Copia e o hartă nouă, privată; harta de acum rămâne cum e.
          </DialogDescription>
        </DialogHeader>
        <ul className="-mx-2 max-h-80 divide-y overflow-y-auto">
          {versions.map((version) => (
            <li key={version.number} className="flex items-center gap-3 px-2 py-2">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  Versiunea {version.number}
                  {version.number === map?.snapshotCount ? <span className="font-normal text-muted-foreground"> · cea de acum</span> : null}
                </p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <When iso={version.at} />
                  <Dot />
                  {plural(version.series, 'serie', 'serii')}
                  <Dot />
                  {VISIBILITY_NAMES[version.state]}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-11 sm:h-8"
                onClick={() => {
                  if (!map) return
                  const id = store.copyMap(map)
                  onClose()
                  toast(`Am creat o copie din versiunea ${version.number}.`, { action: { label: 'Deschide', onClick: () => go('map', { id }) } })
                }}
              >
                Copiază
              </Button>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="ghost" className={TOUCH} onClick={onClose}>
            Anulează
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Serii de date

const SERIES_COLUMNS = 'md:grid-cols-[minmax(0,1fr)_7.5rem_5rem_8rem_5.5rem]'

function SeriesTab({
  state,
  scope,
  series,
  drafts,
  publicCount,
  onNew,
  onDelete,
}: Readonly<{
  state: DemoState
  scope: 'mine' | 'public'
  series: readonly SeriesSummary[]
  drafts: readonly LocalDraft[]
  publicCount: number | null
  onNew: () => void
  onDelete: (item: PendingDelete) => void
}>) {
  const store = useStore()
  const go = useGo()
  const shared = store.listShared(state === 'empty' ? 'none' : 'normal')
  const items = scope === 'mine' ? series : shared
  const controls = useListControls(items)
  const patch = usePatchSearch()
  const settled = state !== 'loading' && state !== 'error'
  const showDrafts = scope === 'mine' && drafts.length > 0 && settled

  const body = (() => {
    if (state === 'loading') return <DotLoader label={scope === 'mine' ? 'Se încarcă seriile tale' : 'Se încarcă seriile publice'} />
    if (state === 'error') return <ListError what={scope === 'mine' ? 'seriile tale de date' : 'seriile publice'} />
    if (items.length === 0)
      return scope === 'mine' ? (
        <EmptyState title="Nu ai încă nicio serie de date." lede="O serie are câte o valoare pentru fiecare UAT. Lipești sau importi valorile, apoi o folosești în orice hartă.">
          <Button onClick={onNew} className="h-11 gap-1.5 sm:h-9">
            <Plus className="size-4" aria-hidden="true" />
            Serie nouă
          </Button>
          <Button variant="outline" onClick={() => go('series-new', { draftId: store.newDraftId(), import: 1 })} className="h-11 gap-1.5 sm:h-9">
            <Upload className="size-4" aria-hidden="true" />
            Importă dintr-un fișier
          </Button>
        </EmptyState>
      ) : (
        <EmptyState title="Nu e încă nicio serie publică." lede="Seriile pe care alții le fac publice apar aici; le poți folosi în hărțile tale.">
          <ScreenLink screen="series" className="text-sm underline underline-offset-4">
            Înapoi la seriile tale
          </ScreenLink>
        </EmptyState>
      )
    if (controls.matched.length === 0) return <p className="rounded-lg border px-4 py-8 text-center text-sm text-muted-foreground">Nicio serie nu se potrivește cu „{controls.query}”.</p>
    const columns = SERIES_COLUMNS
    return (
      <TableFrame
        columns={columns}
        head={
          <>
            <SortHeader label="Nume" active={controls.sort === 'name'} sort="name" onSort={() => patch({ sort: 'name' })} />
            <span>{scope === 'mine' ? 'Vizibilitate' : 'Unitate'}</span>
            <span>Valori</span>
            <SortHeader label="Modificată" active={controls.sort === 'updated'} sort="updated" onSort={() => patch({ sort: undefined })} />
            <span className="sr-only">Acțiuni</span>
          </>
        }
        footer={<MoreFooter shown={controls.visible.length} total={controls.matched.length} />}
      >
        {controls.visible.map((item) => (
          <SeriesRow key={item.id} series={item} columns={columns} onDelete={onDelete} />
        ))}
      </TableFrame>
    )
  })()

  return (
    <>
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Seriile tale sau cele publice" className="inline-flex w-fit rounded-lg bg-muted p-1 text-sm">
          {(['mine', 'public'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => patch({ scope: key === 'mine' ? undefined : 'public', q: undefined, n: undefined, sort: undefined })}
              className={cn(
                'inline-flex h-10 items-center gap-1.5 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-7',
                scope === key ? 'bg-background font-medium text-foreground ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {key === 'mine' ? 'Ale mele' : 'Publice'}
              {key === 'public' && publicCount !== null ? <span className="text-xs font-normal text-muted-foreground tabular-nums">{formatCount(publicCount)}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* The drafts sit under the list: past a screenful of series, one quiet line says they are there. */}
          {showDrafts && items.length > 8 ? (
            <button
              type="button"
              onClick={() => {
                const heading = document.getElementById('maps-drafts')
                heading?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                heading?.focus({ preventScroll: true })
              }}
              className="inline-flex min-h-11 w-fit items-center gap-1 rounded text-sm text-muted-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
            >
              {plural(drafts.length, 'ciornă nesalvată', 'ciorne nesalvate')}
              <ArrowDown className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {items.length > 8 && settled ? <ListSearch label={scope === 'mine' ? 'Caută în seriile tale' : 'Caută în seriile publice'} query={controls.query} /> : null}
        </div>
      </div>
      {body}
      {showDrafts ? <DraftsStrip drafts={drafts} onDelete={onDelete} /> : null}
    </>
  )
}

function SeriesRow({ series, columns, onDelete }: Readonly<{ series: SeriesSummary; columns: string; onDelete: (item: PendingDelete) => void }>) {
  const store = useStore()
  const go = useGo()
  const mine = !series.shared
  const useInMap = () => go('map', { id: store.newMap([series.id]), fresh: 1 })
  const copy = () => {
    const id = store.copySeriesToDraft(series, store.content(series.id))
    go('series-new', { draftId: id })
  }
  const lockedPrivate = mine && store.usedByPublicMap(series.id)
  const setVisibility = (visibility: SeriesVisibility) => {
    store.setSeriesVisibility(series.id, visibility)
    toast(`„${series.title}” e acum ${VISIBILITY_NAMES[visibility].toLowerCase()}.`, {
      action: { label: 'Anulează', onClick: () => store.setSeriesVisibility(series.id, series.visibility) },
    })
  }
  const values = `${formatCount(series.rowCount)} din ${formatCount(TOTAL_UATS)}`
  return (
    <Row columns={columns}>
      <div className="min-w-0">
        {mine ? (
          <ScreenLink screen="series-edit" params={{ id: series.id }} className={ROW_LINK}>
            {series.title}
          </ScreenLink>
        ) : (
          <a href={`/maps/datasets/public/${series.publicId}`} className={ROW_LINK}>
            {series.title}
          </a>
        )}
        <PhoneMeta
          items={[
            mine ? <VisibilityMark key="v" visibility={series.visibility} /> : series.unit,
            plural(series.rowCount, 'valoare', 'valori'),
            <When key="w" iso={series.updatedAt} />,
          ]}
        />
      </div>
      <Cell>{mine ? <VisibilityMark visibility={series.visibility} /> : <span className="text-muted-foreground">{series.unit}</span>}</Cell>
      <Cell className="text-muted-foreground tabular-nums">
        <span title={`${values} de UAT-uri au o valoare`}>{formatCount(series.rowCount)}</span>
      </Cell>
      <Cell className="text-muted-foreground">
        <When iso={series.updatedAt} />
      </Cell>
      <Actions>
        <IconAction label={`Folosește „${series.title}” într-o hartă nouă`} tooltip="Folosește într-o hartă nouă" className="hidden md:inline-flex md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100" onClick={useInMap}>
          <MapPlus className="size-4" aria-hidden="true" />
        </IconAction>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label={`Acțiuni pentru „${series.title}”`} tooltip="Mai multe acțiuni">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
            <DropdownMenuItem onSelect={useInMap}>
              <MapPlus className="size-4" aria-hidden="true" />
              Folosește într-o hartă nouă
            </DropdownMenuItem>
            {!mine ? (
              <DropdownMenuItem asChild>
                <a href={`/maps/datasets/public/${series.publicId}`}>
                  <Eye className="size-4" aria-hidden="true" />
                  Vezi valorile
                </a>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={copy}>
              <Copy className="size-4" aria-hidden="true" />
              {mine ? 'Creează o copie' : 'Creează o copie a ta'}
            </DropdownMenuItem>
            {mine ? (
              <>
                {/* A submenu opens sideways, off a 360 px screen: on a phone the three choices sit in the menu itself. */}
                <div className="hidden md:block">
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Globe className="size-4" aria-hidden="true" />
                      Vizibilitate
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuRadioGroup value={series.visibility} onValueChange={(value) => setVisibility(value as SeriesVisibility)}>
                        {(['private', 'unlisted', 'public'] as const).map((key) => (
                          <DropdownMenuRadioItem key={key} value={key} disabled={key === 'private' && lockedPrivate}>
                            {VISIBILITY_NAMES[key]}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                      {lockedPrivate ? (
                        <DropdownMenuLabel className="max-w-56 border-t pt-2 text-xs font-normal text-muted-foreground">O hartă publică o folosește, deci nu poate fi privată.</DropdownMenuLabel>
                      ) : null}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                </div>
                <div className="md:hidden">
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Cine o vede</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={series.visibility} onValueChange={(value) => setVisibility(value as SeriesVisibility)}>
                    {(['private', 'unlisted', 'public'] as const).map((key) => (
                      <DropdownMenuRadioItem key={key} value={key} disabled={key === 'private' && lockedPrivate}>
                        {VISIBILITY_NAMES[key]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  {lockedPrivate ? <DropdownMenuLabel className="max-w-56 pt-0 text-xs font-normal text-muted-foreground">O hartă publică o folosește, deci nu poate fi privată.</DropdownMenuLabel> : null}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() =>
                    onDelete({
                      kind: 'series',
                      id: series.id,
                      title: series.title,
                      detail: series.rowCount === 0 ? null : `are ${plural(series.rowCount, 'valoare', 'valori')}.`,
                    })
                  }
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Șterge
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </Actions>
    </Row>
  )
}

/** New series and copies not yet saved, kept in this browser: reachable again, never lost silently (R13-C4).
 * Under the saved list (the owner, 9 Dec): what is saved comes first. */
function DraftsStrip({ drafts, onDelete }: Readonly<{ drafts: readonly LocalDraft[]; onDelete: (item: PendingDelete) => void }>) {
  const store = useStore()
  return (
    <section aria-labelledby="maps-drafts" className="mt-8">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
        <h2 id="maps-drafts" tabIndex={-1} className="scroll-mt-24 text-sm font-medium outline-none">
          Ciorne nesalvate
        </h2>
        <p className="text-xs text-muted-foreground">Păstrate doar în acest browser, până le salvezi.</p>
      </div>
      <ul className="divide-y divide-dashed rounded-lg border border-dashed">
        {drafts.map((draft) => {
          const title = draft.title.trim() || 'Serie fără titlu'
          const source = draft.copyOf ? store.findSeries(draft.copyOf) : undefined
          return (
            <li key={draft.id} className="flex items-center gap-2 py-1.5 pr-1 pl-3">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm sm:truncate">{title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground sm:truncate">
                  {plural(draft.rowCount, 'valoare', 'valori')} · {formatAge(draft.updatedAt)}
                  {source ? ` · copie a „${source.title}”` : ''}
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="h-11 shrink-0 sm:h-8">
                <ScreenLink screen="series-new" params={{ draftId: draft.id }} aria-label={`Continuă ciorna „${title}”`}>
                  Continuă
                </ScreenLink>
              </Button>
              <IconAction
                label={`Renunță la ciorna „${title}”`}
                tooltip="Renunță la ciornă"
                onClick={() =>
                  onDelete({
                    kind: 'draft',
                    id: draft.id,
                    title,
                    detail: draft.rowCount === 0 ? null : `are ${plural(draft.rowCount, 'valoare', 'valori')}, păstrate doar în acest browser.`,
                  })
                }
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </IconAction>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
