import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  History,
  Map as MapIcon,
  MapPlus,
  MessageSquarePlus,
  MessageSquareText,
  MoreHorizontal,
  Redo2,
  Search,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { COUNTIES, formatCount, formatFull, formatWhen, isBadValue, NOW_ISO, plural, UATS, type SeriesItem, type SeriesVisibility, type Uat } from './pages.data'
import { BackCrumb, CrumbSeparator, DotLoader, IconAction, ItemBar, PAGE_COLUMN, VISIBILITY_HINT, VISIBILITY_NAME, VisibilityMark, VisibilityShape } from './pages.head'
import { ConfirmDelete, InUseDialog, useSeriesActions, valueCount } from './pages.lists'
import { nextId, nowIso, removeWithUndo, useGo, useProtoSearch, useSetSearch, useStore, type DataState, type ProtoSearch } from './pages.store'

// ————— The working copy —————

interface Working {
  readonly title: string
  readonly unit: string
  readonly description: string
  readonly markdown: string
  readonly visibility: SeriesVisibility
  readonly values: Readonly<Record<string, string>>
  readonly notes: Readonly<Record<string, string>>
}

const EMPTY: Working = { title: '', unit: '', description: '', markdown: '', visibility: 'private', values: {}, notes: {} }

function differences(a: Working, b: Working): number {
  let count = 0
  for (const key of ['title', 'unit', 'description', 'markdown', 'visibility'] as const) if (a[key] !== b[key]) count += 1
  for (const record of ['values', 'notes'] as const) {
    const keys = new Set([...Object.keys(a[record]), ...Object.keys(b[record])])
    for (const key of keys) if ((a[record][key] ?? '') !== (b[record][key] ?? '')) count += 1
  }
  return count
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('ro')

const slug = (text: string) => fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'serie-de-date'

// ————— Pieces of the bar —————

function TitleField({
  value,
  onChange,
  onFocus,
  invalid,
  readOnly,
  inputRef,
}: Readonly<{ value: string; onChange: (value: string) => void; onFocus: () => void; invalid: boolean; readOnly: boolean; inputRef: RefObject<HTMLInputElement | null> }>) {
  if (readOnly) return <h1 className="min-w-0 truncate text-base font-semibold tracking-tight md:text-lg">{value}</h1>
  return (
    <>
      <h1 className="sr-only">{value || 'Serie nouă'}</h1>
      <input
        ref={inputRef}
        value={value}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Titlul seriei"
        aria-label="Titlul seriei"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? 'title-error' : undefined}
        className={cn(
          'h-9 min-w-0 max-w-full flex-initial truncate rounded-md border border-transparent bg-transparent px-1.5 text-base font-semibold tracking-tight [field-sizing:content] placeholder:font-normal placeholder:text-muted-foreground placeholder-shown:border-dashed placeholder-shown:border-input hover:border-input focus-visible:border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-w-40 md:text-lg',
          invalid && 'border-destructive hover:border-destructive',
        )}
      />
    </>
  )
}

function VisibilityOptions({ value, onChange, lockedPrivate }: Readonly<{ value: SeriesVisibility; onChange: (value: SeriesVisibility) => void; lockedPrivate: boolean }>) {
  return (
    <div role="radiogroup" aria-label="Vizibilitate" className="flex flex-col gap-0.5">
      {(['private', 'unlisted', 'public'] as const).map((option) => {
        const disabled = option === 'private' && lockedPrivate
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            disabled={disabled}
            onClick={() => onChange(option)}
            className={cn(
              'flex items-start gap-2.5 rounded-md px-2 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60',
              value === option && 'bg-muted',
            )}
          >
            <VisibilityShape visibility={option} className="mt-1" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{VISIBILITY_NAME[option]}</span>
              <span className="block text-xs text-muted-foreground">{disabled ? 'O hartă publică o folosește, deci nu poate fi privată.' : VISIBILITY_HINT[option]}</span>
            </span>
            {value === option ? <Check className="mt-0.5 size-4" aria-hidden="true" /> : null}
          </button>
        )
      })}
    </div>
  )
}

function SaveControl({ mode, dirty, savedAt, uses, onSave }: Readonly<{ mode: 'new' | 'saved'; dirty: number; savedAt: string; uses: number; onSave: () => void }>) {
  const clean = mode === 'saved' && dirty === 0
  const status =
    mode === 'new' ? (
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-full border border-dashed border-muted-foreground" />
        Ciornă, doar în acest browser
      </span>
    ) : dirty > 0 ? (
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-full bg-status-partial-fg" />
        {plural(dirty, 'modificare nesalvată', 'modificări nesalvate', 'de modificări nesalvate')}
      </span>
    ) : null
  const button = clean ? (
    <Button type="button" variant="ghost" aria-disabled="true" aria-label="Salvată" className="pointer-events-none h-10 w-10 px-0 text-muted-foreground md:h-9 md:w-auto md:px-3">
      <Check aria-hidden="true" />
      <span className="hidden md:inline">Salvată</span>
      <time dateTime={savedAt} title={formatFull(savedAt)} className="hidden font-normal lg:inline">
        {formatWhen(savedAt)}
      </time>
    </Button>
  ) : (
    <Button type="button" onClick={onSave} className="relative h-9 px-3.5">
      Salvează
      {mode === 'saved' ? <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-status-partial-fg md:hidden" aria-hidden="true" /> : null}
    </Button>
  )
  return (
    <div className="flex items-center gap-3">
      {status ? (
        <span role="status" className="hidden text-sm whitespace-nowrap text-muted-foreground lg:inline">
          {status}
        </span>
      ) : null}
      {uses > 0 && dirty > 0 ? (
        <Tooltip>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent>{uses === 1 ? 'Se schimbă și în harta care o folosește.' : `Se schimbă și în cele ${plural(uses, 'hartă', 'hărți', 'de hărți')} care o folosesc.`}</TooltipContent>
        </Tooltip>
      ) : (
        button
      )}
    </div>
  )
}

// ————— Dialogs —————

function NoteDialog({ uat, note, onSave, onClose }: Readonly<{ uat: Uat | null; note: string; onSave: (note: string) => void; onClose: () => void }>) {
  const [text, setText] = useState(note)
  return (
    <Dialog
      open={uat !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={() => setText(note)}>
        <DialogHeader>
          <DialogTitle>Notă · {uat?.name}</DialogTitle>
          <DialogDescription>
            {uat?.county}, SIRUTA {uat?.siruta}. Nota apare în fișa UAT-ului pe hartă.
          </DialogDescription>
        </DialogHeader>
        <Textarea value={text} onChange={(event) => setText(event.target.value)} rows={4} aria-label={`Notă pentru ${uat?.name ?? ''}`} placeholder="De exemplu: sursa valorii sau o corectură" className="text-base sm:text-sm" />
        <p className="text-xs text-muted-foreground">Poți folosi Markdown: **îngroșat**, [link](https://…).</p>
        <DialogFooter className="gap-2">
          {note ? (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto text-destructive hover:text-destructive"
              onClick={() => {
                onSave('')
                onClose()
              }}
            >
              Șterge nota
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            Anulează
          </Button>
          <Button
            type="button"
            onClick={() => {
              onSave(text.trim())
              onClose()
            }}
          >
            Salvează nota
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ImportDialog({ open, onOpenChange, onImport }: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void; onImport: (pairs: Record<string, string>) => void }>) {
  const [text, setText] = useState('')
  const parsed = text
    .split('\n')
    .map((line) => line.split(/[\t;]/).map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 2 && cells[0])
  const bySiruta = new Map(UATS.map((uat) => [uat.siruta, uat]))
  const byName = new Map(UATS.map((uat) => [fold(uat.name), uat]))
  const found = parsed.map(([key = '', value = '']) => ({ uat: bySiruta.get(key) ?? byName.get(fold(key)), value })).filter((row) => row.uat)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importă valori</DialogTitle>
          <DialogDescription>Lipește două coloane dintr-un tabel: SIRUTA sau numele UAT-ului, apoi valoarea. Sau alege un fișier CSV ori Excel.</DialogDescription>
        </DialogHeader>
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          aria-label="Valori de importat"
          placeholder={'54975\t812,4\nAlba Iulia\t1.204,0'}
          className="text-base sm:text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <Button type="button" variant="outline" size="sm" onClick={() => toast('Aici s-ar deschide alegerea fișierului (CSV, XLSX).')}>
            <Upload aria-hidden="true" />
            Alege un fișier
          </Button>
          <span role="status">{parsed.length === 0 ? 'Nimic lipit încă' : `${formatCount(found.length)} din ${formatCount(parsed.length)} rânduri recunoscute`}</span>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          <Button
            type="button"
            disabled={found.length === 0}
            onClick={() => {
              onImport(Object.fromEntries(found.map((row) => [row.uat?.siruta ?? '', row.value])))
              setText('')
              onOpenChange(false)
            }}
          >
            Importă {found.length > 0 ? formatCount(found.length) : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HistoryDialog({ open, onOpenChange, current, onRestore }: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void; current: Working; onRestore: (working: Working) => void }>) {
  const count = valueCount(current)
  const entries = [
    { when: new Date(Date.parse(NOW_ISO) - 25 * 60_000).toISOString(), note: 'Înainte de import', drop: Math.min(12, count) },
    { when: new Date(Date.parse(NOW_ISO) - 26 * 3_600_000).toISOString(), note: 'Înainte de salvare', drop: Math.min(40, count) },
    { when: new Date(Date.parse(NOW_ISO) - 5 * 86_400_000).toISOString(), note: 'Înainte de salvare', drop: Math.min(120, count) },
  ]
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Istoric în acest browser</DialogTitle>
          <DialogDescription>Copii făcute automat înainte de fiecare salvare și de fiecare import. Rămân doar pe acest dispozitiv.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-md border">
          {entries.map((entry) => (
            <li key={entry.when} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <span className="min-w-0 text-sm">
                <time dateTime={entry.when} title={formatFull(entry.when)} className="block">
                  {formatWhen(entry.when)}
                </time>
                <span className="block text-xs text-muted-foreground">
                  {entry.note} · {plural(count - entry.drop, 'valoare', 'valori', 'de valori')}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9"
                onClick={() => {
                  const values = Object.fromEntries(Object.entries(current.values).slice(entry.drop))
                  onRestore({ ...current, values })
                  onOpenChange(false)
                }}
              >
                Restaurează
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function LeaveDialog({ open, title, changes, onStay, onDiscard, onSave }: Readonly<{ open: boolean; title: string; changes: number; onStay: () => void; onDiscard: () => void; onSave: () => void }>) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onStay()
      }}
    >
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Pleci fără să salvezi?</AlertDialogTitle>
          <AlertDialogDescription>
            Ai {plural(changes, 'modificare nesalvată', 'modificări nesalvate', 'de modificări nesalvate')} în „{title}”. Dacă pleci fără să salvezi, {changes === 1 ? 'o pierzi' : 'le pierzi'}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel>Rămâi</AlertDialogCancel>
          <Button type="button" variant="outline" onClick={onDiscard}>
            Pleacă fără să salvezi
          </Button>
          <Button type="button" onClick={onSave}>
            Salvează și pleacă
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// ————— The values: one list, a grid row from `md`, a card below it (R13-C3) —————

const GRID_COLUMNS = 'md:grid md:grid-cols-[minmax(0,1fr)_10rem_5.5rem_10rem_2.75rem] md:items-center md:gap-x-4'

function ValueRow({
  uat,
  value,
  note,
  readOnly,
  onFocusValue,
  onValue,
  onNote,
}: Readonly<{
  uat: Uat
  value: string
  note: string
  readOnly: boolean
  onFocusValue: () => void
  onValue: (value: string) => void
  onNote: () => void
}>) {
  const bad = value !== '' && isBadValue(value)
  const label = `Valoare pentru ${uat.name}, ${uat.county}`
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)_6rem_2.75rem] items-center gap-x-2 px-3 py-2 md:px-4 md:py-1', GRID_COLUMNS)}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium md:font-normal">
          {uat.name}
          <span className="ml-1.5 text-xs font-normal text-muted-foreground">{uat.type === 'Comună' ? '' : uat.type}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground md:hidden">
          {uat.county} · <span className="tabular-nums">{uat.siruta}</span>
        </p>
      </div>
      <span className="hidden truncate text-sm text-muted-foreground md:block">{uat.county}</span>
      <span className="hidden text-right text-xs tabular-nums text-muted-foreground md:block">{uat.siruta}</span>
      {readOnly ? (
        <span className="text-right text-sm tabular-nums">{value || '—'}</span>
      ) : (
        <div>
          <Input
            value={value}
            inputMode="decimal"
            aria-label={label}
            aria-invalid={bad || undefined}
            onFocus={onFocusValue}
            onChange={(event) => onValue(event.target.value)}
            className={cn('h-10 text-right text-base tabular-nums md:h-8 md:text-sm', bad && 'border-destructive focus-visible:ring-destructive')}
          />
        </div>
      )}
      {readOnly && !note ? (
        <span />
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onNote}
              aria-label={note ? `Notă pentru ${uat.name}: ${note}` : `Adaugă o notă pentru ${uat.name}`}
              className={cn('size-11 justify-self-end md:size-8', note ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {note ? <MessageSquareText aria-hidden="true" /> : <MessageSquarePlus aria-hidden="true" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">{note || 'Adaugă o notă'}</TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

function ValuesList({
  rows,
  working,
  readOnly,
  onFocusValue,
  onValue,
  onNote,
  scrollToRef,
}: Readonly<{
  rows: readonly Uat[]
  working: Working
  readOnly: boolean
  onFocusValue: () => void
  onValue: (siruta: string, value: string) => void
  onNote: (uat: Uat) => void
  scrollToRef: RefObject<((index: number) => void) | null>
}>) {
  const listRef = useRef<HTMLDivElement>(null)
  const [margin, setMargin] = useState(0)
  // The list's place on the page moves when Details opens or a message shows above it: measured again on each resize.
  useLayoutEffect(() => {
    const element = listRef.current
    if (!element) return
    const measure = () => setMargin(Math.round(element.getBoundingClientRect().top + window.scrollY))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [])
  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => 58,
    overscan: 8,
    scrollMargin: margin,
    initialRect: { width: 1280, height: 900 },
  })
  scrollToRef.current = (index) => virtualizer.scrollToIndex(index, { align: 'center' })
  const items = virtualizer.getVirtualItems()
  return (
    <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {items.map((item) => {
        const uat = rows[item.index]
        if (!uat) return null
        return (
          <div
            key={uat.siruta}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className="absolute inset-x-0 top-0 border-b"
            style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
          >
            <ValueRow
              uat={uat}
              value={working.values[uat.siruta] ?? ''}
              note={working.notes[uat.siruta] ?? ''}
              readOnly={readOnly}
              onFocusValue={onFocusValue}
              onValue={(value) => onValue(uat.siruta, value)}
              onNote={() => onNote(uat)}
            />
          </div>
        )
      })}
    </div>
  )
}

// ————— The page —————

type Source = { readonly mode: 'new'; readonly id: string; readonly working: Working; readonly savedAt: string } | { readonly mode: 'saved'; readonly series: SeriesItem; readonly working: Working; readonly savedAt: string }

function workingOf(series: SeriesItem): Working {
  return { title: series.title, unit: series.unit, description: series.description, markdown: '', visibility: series.visibility, values: series.values, notes: series.notes }
}

export function SeriesEditorScreen({ mode, state }: Readonly<{ mode: 'new' | 'saved'; state: DataState }>) {
  const { series, drafts } = useStore()
  const { id = '' } = useProtoSearch()
  if (mode === 'saved') {
    const item = series.find((entry) => entry.id === id)
    if (!item) return null
    return <SeriesEditor key={item.id} source={{ mode: 'saved', series: item, working: workingOf(item), savedAt: item.updatedAt }} state={state} />
  }
  return <NewSeries key={id || 'nou'} id={id} drafts={drafts} state={state} />
}

function NewSeries({ id, drafts, state }: Readonly<{ id: string; drafts: ReturnType<typeof useStore>['drafts']; state: DataState }>) {
  const [draftId] = useState(() => id || nextId('draft'))
  const [draft] = useState(() => drafts.find((entry) => entry.id === draftId))
  const working: Working = draft ? { ...EMPTY, title: draft.title, unit: draft.unit, description: draft.description, values: draft.values, notes: draft.notes } : EMPTY
  return <SeriesEditor source={{ mode: 'new', id: draftId, working, savedAt: draft?.updatedAt ?? nowIso() }} state={state} />
}

function SeriesEditor({ source, state }: Readonly<{ source: Source; state: DataState }>) {
  const store = useStore()
  const go = useGo()
  const setSearch = useSetSearch()
  const search = useProtoSearch()
  const actions = useSeriesActions()
  const mine = source.mode === 'new' || source.series.mine
  const readOnly = !mine
  const [baseline, setBaseline] = useState<Working>(source.mode === 'saved' ? source.working : EMPTY)
  const [working, setWorking] = useState<Working>(source.working)
  const [savedAt, setSavedAt] = useState(source.savedAt)
  const [past, setPast] = useState<readonly Working[]>([])
  const [future, setFuture] = useState<readonly Working[]>([])
  const editStart = useRef<Working | null>(null)
  const [titleInvalid, setTitleInvalid] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const [noteFor, setNoteFor] = useState<Uat | null>(search.deschis === 'nota' ? (UATS.find((uat) => uat.siruta === '54975') ?? null) : null)
  const [importOpen, setImportOpen] = useState(search.deschis === 'import')
  const [historyOpen, setHistoryOpen] = useState(search.deschis === 'istoric')
  const [visibilityOpen, setVisibilityOpen] = useState(search.deschis === 'vizibilitate')
  const [visibilityDialogOpen, setVisibilityDialogOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(source.mode === 'new' || search.deschis === 'detalii')
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [inUse, setInUse] = useState<SeriesItem | null>(null)
  const scrollToRef = useRef<((index: number) => void) | null>(null)
  /** Values edited in this visit stay in the list under „Doar completate" even when emptied, so a row never vanishes mid-edit. */
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set())

  const dirty = source.mode === 'saved' ? differences(working, baseline) : 0
  const filledCount = Object.values(working.values).filter((value) => value.trim() !== '').length
  const uses = source.mode === 'saved' ? source.series.referenceCount : 0
  const usedByPublicMap = source.mode === 'saved' && store.maps.some((map) => map.state === 'public' && map.seriesIds.includes(source.series.id))
  const title = working.title || 'Serie fără titlu'

  // A new series is kept in this browser on every change, so leaving or reloading loses nothing (R13-C4).
  const persistDraft = (next: Working) => {
    if (source.mode !== 'new') return
    store.setDrafts((all) => {
      const entry = { id: source.id, title: next.title, unit: next.unit, description: next.description, updatedAt: nowIso(), values: next.values, notes: next.notes }
      return all.some((draft) => draft.id === source.id) ? all.map((draft) => (draft.id === source.id ? entry : draft)) : [entry, ...all]
    })
  }

  /** One undo step per change (a field typed into counts once, from focus to the next field). */
  const apply = (next: Working, { step = true }: { step?: boolean } = {}) => {
    if (step) {
      setPast((list) => [...list.slice(-99), working])
      setFuture([])
    }
    setWorking(next)
    persistDraft(next)
    if (titleInvalid && next.title.trim()) setTitleInvalid(false)
  }
  // A notice's action runs later: it reaches the current `apply` through this ref, never a closure from the past.
  const latest = useRef({ apply })
  latest.current = { apply }
  const typeInto = (next: Working) => {
    if (editStart.current) {
      const before = editStart.current
      editStart.current = null
      setPast((list) => [...list.slice(-99), before])
      setFuture([])
    }
    apply(next, { step: false })
  }
  const undo = () => {
    const previous = past[past.length - 1]
    if (!previous) return
    setPast(past.slice(0, -1))
    setFuture([working, ...future])
    setWorking(previous)
    persistDraft(previous)
  }
  const redo = () => {
    const next = future[0]
    if (!next) return
    setFuture(future.slice(1))
    setPast([...past, working])
    setWorking(next)
    persistDraft(next)
  }

  const save = (after?: () => void): boolean => {
    if (!working.title.trim()) {
      setTitleInvalid(true)
      titleRef.current?.focus()
      return false
    }
    if (working.unit === '' && source.mode === 'new') setDetailsOpen(true)
    if (source.mode === 'saved') {
      store.setSeries((all) => all.map((item) => (item.id === source.series.id ? { ...item, ...working, updatedAt: nowIso() } : item)))
      setBaseline(working)
      setSavedAt(nowIso())
      after?.()
      return true
    }
    const id = nextId('ser')
    store.setSeries((all) => [{ id, ...working, mine: true, referenceCount: 0, updatedAt: nowIso() }, ...all])
    store.setDrafts((all) => all.filter((draft) => draft.id !== source.id))
    toast(`Ai salvat „${working.title.trim()}”.`)
    if (after) after()
    else void go({ screen: 'serie', id }, { guarded: false, replace: true })
    return true
  }

  // Leaving: a saved series with changes asks; a new one is already kept in this browser, so it just says where.
  useEffect(() => {
    store.guardRef.current = (proceed) => {
      if (source.mode === 'saved' && dirty > 0) {
        setPendingLeave(() => proceed)
        return true
      }
      if (source.mode === 'new' && (working.title || filledCount > 0)) {
        proceed()
        toast(`„${title}” rămâne în acest browser, la Serii de date › Nesalvate.`)
        return true
      }
      return false
    }
    return () => {
      store.guardRef.current = null
    }
  })

  // Reload and tab close: the browser's own question, only while a saved series has unsaved changes.
  useEffect(() => {
    if (dirty === 0) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  // Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z outside a text field (inside one, the field's own undo works) (R13-M10).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const listTo: ProtoSearch = search.din ? { screen: 'editor', id: search.din } : { screen: 'serii', lista: readOnly ? 'publice' : undefined }
  const fromMap = search.din ? store.maps.find((map) => map.id === search.din) : undefined
  const back = fromMap ? { label: fromMap.title, icon: <MapIcon className="hidden size-3.5 md:block" aria-hidden="true" /> } : { label: 'Serii de date', icon: undefined }

  const onDelete = () => {
    if (source.mode === 'new') {
      const draft = store.drafts.find((entry) => entry.id === source.id)
      store.guardRef.current = null
      void go({ screen: 'serii' }, { guarded: false }).then(() => {
        if (draft) removeWithUndo({ item: draft, set: store.setDrafts, message: `Ai renunțat la ciorna „${title}”.` })
      })
      return
    }
    if (source.series.referenceCount > 0) setInUse(source.series)
    else if (filledCount > 0) setConfirmDelete(true)
    else deleteNow()
  }
  const deleteNow = () => {
    if (source.mode !== 'saved') return
    store.guardRef.current = null
    const item = source.series
    // Leave first: removing the series while its page is still shown would flash the 404 scene.
    void go({ screen: 'serii' }, { guarded: false }).then(() => removeWithUndo({ item, set: store.setSeries, message: `Ai șters seria „${item.title}”.` }))
  }

  // ——— rows under the filters (all in the address, R13-I16) ———
  const onlyFilled = search.completate === undefined ? source.mode === 'saved' && filledCount > 0 : search.completate === '1'
  const query = fold(search.q ?? '')
  const rows = UATS.filter(
    (uat) => (!onlyFilled || (working.values[uat.siruta] ?? '') !== '' || touched.has(uat.siruta)) && (!search.judet || uat.county === search.judet) && (!query || fold(uat.name).includes(query) || uat.siruta.startsWith(query)),
  )
  const badSirutas = Object.entries(working.values)
    .filter(([, value]) => value !== '' && isBadValue(value))
    .map(([siruta]) => siruta)

  const exportAs = (format: 'csv' | 'json') => toast(`S-ar descărca „${slug(title)}.${format}”, cu ${plural(filledCount, 'valoare', 'valori', 'de valori')}.`)

  const desktopTools = readOnly ? (
    <>
      <Button type="button" variant="outline" className="hidden h-9 md:inline-flex" onClick={() => source.mode === 'saved' && actions.startMap(source.series)}>
        <MapPlus aria-hidden="true" />
        Folosește într-o hartă nouă
      </Button>
      <Button type="button" className="h-9" onClick={() => source.mode === 'saved' && actions.copy(source.series)}>
        <Copy aria-hidden="true" />
        Fă o copie
      </Button>
    </>
  ) : (
    <>
      <div className="hidden items-center md:flex">
        <IconAction label="Anulează (Ctrl+Z)" onClick={undo} disabled={past.length === 0}>
          <Undo2 aria-hidden="true" />
        </IconAction>
        <IconAction label="Refă (Ctrl+Shift+Z)" onClick={redo} disabled={future.length === 0}>
          <Redo2 aria-hidden="true" />
        </IconAction>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
        <IconAction label="Importă valori" onClick={() => setImportOpen(true)}>
          <Upload aria-hidden="true" />
        </IconAction>
        <DropdownMenu modal={false}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Exportă" className="size-9 text-muted-foreground hover:text-foreground">
                  <Download aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Exportă</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Exportă {plural(filledCount, 'valoare', 'valori', 'de valori')}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => exportAs('csv')}>CSV, pentru Excel</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportAs('json')}>JSON</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <IconAction label="Istoric în acest browser" onClick={() => setHistoryOpen(true)}>
          <History aria-hidden="true" />
        </IconAction>
      </div>
      <OverflowMenu
        source={source}
        defaultOpen={search.deschis === 'meniu'}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        visibility={working.visibility}
        onUndo={undo}
        onRedo={redo}
        onImport={() => setImportOpen(true)}
        onExport={exportAs}
        onHistory={() => setHistoryOpen(true)}
        onVisibility={() => setVisibilityDialogOpen(true)}
        onUseInMap={() => {
          if (source.mode === 'saved') actions.startMap(source.series)
          else toast('Salvează seria întâi; apoi o poți pune pe o hartă.')
        }}
        onCopy={() => source.mode === 'saved' && actions.copy(source.series)}
        onDelete={onDelete}
      />
      <SaveControl mode={source.mode} dirty={dirty} savedAt={savedAt} uses={uses} onSave={() => save()} />
    </>
  )

  const visibilityControl = readOnly ? (
    <VisibilityMark visibility={working.visibility} className="hidden shrink-0 md:inline-flex" />
  ) : (
    <Popover open={visibilityOpen} onOpenChange={setVisibilityOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Vizibilitate: ${VISIBILITY_NAME[working.visibility]}`}
          className="hidden h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm text-foreground/80 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
        >
          <VisibilityShape visibility={working.visibility} />
          {VISIBILITY_NAME[working.visibility]}
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-1.5">
        <VisibilityOptions
          value={working.visibility}
          lockedPrivate={usedByPublicMap}
          onChange={(visibility) => {
            apply({ ...working, visibility })
            setVisibilityOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )

  const bar = (
    <ItemBar
      left={
        <>
          <BackCrumb to={listTo} label={back.label} icon={back.icon} />
          <CrumbSeparator />
          {state === 'incarcare' ? <span className="h-5 w-56 animate-pulse rounded bg-muted" /> : <TitleField
              value={working.title}
              onFocus={() => {
                editStart.current = working
              }}
              onChange={(value) => typeInto({ ...working, title: value })}
              invalid={titleInvalid}
              readOnly={readOnly}
              inputRef={titleRef}
            />}
          {state === 'incarcare' ? null : visibilityControl}
        </>
      }
      right={state === 'incarcare' || state === 'eroare' ? undefined : desktopTools}
      below={
        titleInvalid ? (
          <p id="title-error" role="alert" className="text-sm text-destructive">
            Dă-i un titlu seriei, apoi salvează.
          </p>
        ) : undefined
      }
    />
  )

  if (state === 'incarcare' || state === 'eroare') {
    return (
      <div>
        {bar}
        <div className={cn(PAGE_COLUMN, 'py-6')}>
          {state === 'incarcare' ? (
            <DotLoader label="Se încarcă seria și lista UAT-urilor" />
          ) : (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">Nu am putut încărca seria.</p>
                <p className="text-sm text-muted-foreground">Încearcă din nou; dacă tot nu merge, revino puțin mai târziu.</p>
              </div>
              <Button type="button" variant="outline" onClick={() => setSearch({ stare: undefined })}>
                Încearcă din nou
              </Button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      {bar}

      <div className={cn(PAGE_COLUMN, 'pt-3 pb-10 sm:pt-4')}>
        <Details
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          working={working}
          readOnly={readOnly}
          uses={uses}
          onChange={typeInto}
          onFocusField={() => {
            editStart.current = working
          }}
        />

        <section aria-label="Valori" className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <nav aria-label="Vedere" className="inline-flex rounded-lg bg-muted p-0.5">
              {(
                [
                  ['tabel', 'Tabel'],
                  ['harta', 'Hartă'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={(search.vedere ?? 'tabel') === key}
                  onClick={() => setSearch({ vedere: key === 'harta' ? 'harta' : undefined })}
                  className={cn(
                    'h-8 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    (search.vedere ?? 'tabel') === key ? 'bg-background font-medium shadow-2xs' : 'text-foreground/75 hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </nav>
            <p className="text-sm tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">{formatCount(filledCount)}</span> din {formatCount(UATS.length)} UAT-uri completate
            </p>
          </div>

          {search.vedere === 'harta' ? (
            <div className="mt-3 flex aspect-[4/3] items-center justify-center rounded-lg border bg-muted/40 p-6 text-center text-sm text-muted-foreground sm:aspect-[16/7]">
              Previzualizarea pe hartă a celor {formatCount(filledCount)} valori (neschimbată în acest prototip). Anulează și Refă din bară merg și aici.
            </div>
          ) : (
            <>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <label className="relative block sm:w-64">
                  <span className="sr-only">Caută un UAT după nume sau SIRUTA</span>
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input type="search" defaultValue={search.q ?? ''} onChange={(event) => setSearch({ q: event.target.value || undefined })} placeholder="Caută un UAT sau un SIRUTA" className="h-10 pl-8 text-base sm:h-9 sm:text-sm" />
                </label>
                <div className="flex items-center gap-3">
                  <label className="min-w-0 flex-1 sm:flex-initial">
                    <span className="sr-only">Județ</span>
                    <select
                      value={search.judet ?? ''}
                      onChange={(event) => setSearch({ judet: event.target.value || undefined })}
                      className="h-10 w-full rounded-md border border-input bg-background px-2.5 text-base shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:h-9 sm:w-44 sm:text-sm"
                    >
                      <option value="">Toate județele</option>
                      {COUNTIES.map((county) => (
                        <option key={county} value={county}>
                          {county}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm">
                    <Switch checked={onlyFilled} onCheckedChange={(checked) => setSearch({ completate: checked ? '1' : '0' })} />
                    Doar completate
                  </label>
                </div>
                {badSirutas.length > 0 ? (
                  <button
                    type="button"
                    className="text-left text-sm text-destructive underline-offset-2 hover:underline sm:ml-auto"
                    onClick={() => {
                      const index = rows.findIndex((uat) => uat.siruta === badSirutas[0])
                      if (index >= 0) scrollToRef.current?.(index)
                    }}
                  >
                    {plural(badSirutas.length, 'valoare nu e număr', 'valori nu sunt numere', 'de valori nu sunt numere')} · arată-mi
                  </button>
                ) : null}
              </div>

              <div className="mt-3 rounded-lg border">
                <div aria-hidden="true" className={cn('sticky top-14 z-10 hidden rounded-t-lg border-b bg-background/95 px-4 py-2 text-xs text-muted-foreground backdrop-blur', GRID_COLUMNS)}>
                  <span>UAT</span>
                  <span>Județ</span>
                  <span className="text-right">SIRUTA</span>
                  <span className="text-right">Valoare{working.unit ? ` (${working.unit})` : ''}</span>
                  <span className="text-right">Notă</span>
                </div>
                {rows.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {onlyFilled && filledCount === 0 ? 'Nicio valoare încă. Oprește „Doar completate” ca să vezi toate UAT-urile.' : 'Niciun UAT nu se potrivește cu filtrele.'}
                  </p>
                ) : (
                  <ValuesList
                    rows={rows}
                    working={working}
                    readOnly={readOnly}
                    scrollToRef={scrollToRef}
                    onFocusValue={() => {
                      editStart.current = working
                    }}
                    onValue={(siruta, value) => {
                      if (!touched.has(siruta)) setTouched(new Set([...touched, siruta]))
                      const values = { ...working.values }
                      if (value === '') delete values[siruta]
                      else values[siruta] = value
                      typeInto({ ...working, values })
                    }}
                    onNote={(uat) => setNoteFor(uat)}
                  />
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <NoteDialog
        uat={noteFor}
        note={noteFor ? (working.notes[noteFor.siruta] ?? '') : ''}
        onClose={() => setNoteFor(null)}
        onSave={(note) => {
          if (!noteFor) return
          const notes = { ...working.notes }
          if (note) notes[noteFor.siruta] = note
          else delete notes[noteFor.siruta]
          apply({ ...working, notes })
        }}
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={(pairs) => {
          const before = working
          apply({ ...working, values: { ...working.values, ...pairs } })
          toast(`Ai importat ${plural(Object.keys(pairs).length, 'valoare', 'valori', 'de valori')}.`, { action: { label: 'Anulează', onClick: () => latest.current.apply(before) } })
        }}
      />
      <HistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} current={working} onRestore={(next) => apply(next)} />
      <Dialog open={visibilityDialogOpen} onOpenChange={setVisibilityDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Vizibilitate</DialogTitle>
            <DialogDescription className="sr-only">Cine vede seria</DialogDescription>
          </DialogHeader>
          <VisibilityOptions
            value={working.visibility}
            lockedPrivate={usedByPublicMap}
            onChange={(visibility) => {
              apply({ ...working, visibility })
              setVisibilityDialogOpen(false)
            }}
          />
        </DialogContent>
      </Dialog>
      <LeaveDialog
        open={pendingLeave !== null || search.deschis === 'pleci'}
        title={title}
        changes={Math.max(dirty, 1)}
        onStay={() => {
          setPendingLeave(null)
          if (search.deschis === 'pleci') setSearch({ deschis: undefined })
        }}
        onDiscard={() => {
          const proceed = pendingLeave
          setPendingLeave(null)
          store.guardRef.current = null
          if (proceed) proceed()
          else void go(listTo, { guarded: false })
        }}
        onSave={() => {
          const proceed = pendingLeave
          setPendingLeave(null)
          save(() => {
            store.guardRef.current = null
            if (proceed) proceed()
            else void go(listTo, { guarded: false })
          })
        }}
      />
      <ConfirmDelete
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Ștergi seria „${title}”?`}
        body={<p>Are {plural(filledCount, 'valoare', 'valori', 'de valori')}. Nicio hartă nu o folosește.</p>}
        action="Șterge seria"
        onConfirm={deleteNow}
      />
      <InUseDialog item={inUse} onClose={() => setInUse(null)} />
    </div>
  )
}

function OverflowMenu({
  source,
  defaultOpen,
  canUndo,
  canRedo,
  visibility,
  onUndo,
  onRedo,
  onImport,
  onExport,
  onHistory,
  onVisibility,
  onUseInMap,
  onCopy,
  onDelete,
}: Readonly<{
  source: Source
  defaultOpen: boolean
  canUndo: boolean
  canRedo: boolean
  visibility: SeriesVisibility
  onUndo: () => void
  onRedo: () => void
  onImport: () => void
  onExport: (format: 'csv' | 'json') => void
  onHistory: () => void
  onVisibility: () => void
  onUseInMap: () => void
  onCopy: () => void
  onDelete: () => void
}>) {
  const saved = source.mode === 'saved'
  return (
    <DropdownMenu defaultOpen={defaultOpen} modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Mai multe acțiuni" className="size-10 text-muted-foreground hover:text-foreground md:size-9">
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Mai multe acțiuni</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-64">
        {/* On a phone the bar keeps only back, title, Save and this menu; the rest of the bar moves here. */}
        <div className="md:hidden">
          <DropdownMenuItem onSelect={onUndo} disabled={!canUndo}>
            <Undo2 aria-hidden="true" />
            Anulează
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onRedo} disabled={!canRedo}>
            <Redo2 aria-hidden="true" />
            Refă
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onVisibility}>
            <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
              <VisibilityShape visibility={visibility} />
            </span>
            Vizibilitate: {VISIBILITY_NAME[visibility]}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onImport}>
            <Upload aria-hidden="true" />
            Importă valori
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport('csv')}>
            <Download aria-hidden="true" />
            Exportă CSV
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onExport('json')}>
            <Download aria-hidden="true" />
            Exportă JSON
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onHistory}>
            <History aria-hidden="true" />
            Istoric în acest browser
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </div>
        <DropdownMenuItem onSelect={onUseInMap}>
          <MapPlus aria-hidden="true" />
          Folosește într-o hartă nouă
        </DropdownMenuItem>
        {saved ? (
          <DropdownMenuItem onSelect={onCopy}>
            <Copy aria-hidden="true" />
            Fă o copie
          </DropdownMenuItem>
        ) : null}
        {saved && source.series.visibility !== 'private' ? (
          <DropdownMenuItem onSelect={() => toast('Pagina publică a seriei s-ar deschide într-o filă nouă.')}>
            <ExternalLink aria-hidden="true" />
            Vezi pagina publică
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
          <Trash2 aria-hidden="true" />
          {saved ? 'Șterge seria' : 'Renunță la ciornă'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Unit, description and the method note: open on a new series, one summary line on a saved one. */
function Details({
  open,
  onOpenChange,
  working,
  readOnly,
  uses,
  onChange,
  onFocusField,
}: Readonly<{ open: boolean; onOpenChange: (open: boolean) => void; working: Working; readOnly: boolean; uses: number; onChange: (next: Working) => void; onFocusField: () => void }>) {
  const summary: ReactNode[] = [
    <VisibilityMark key="vis" visibility={working.visibility} className="text-xs md:hidden" />,
    working.unit ? <span key="unit">{working.unit}</span> : <span key="unit" className="italic">fără unitate</span>,
    uses > 0 ? <span key="uses">în {plural(uses, 'hartă', 'hărți', 'de hărți')}</span> : null,
    working.description ? (
      <span key="desc" className="min-w-0 truncate">
        {working.description}
      </span>
    ) : null,
  ].filter(Boolean)
  return (
    <section aria-label="Detalii" className="rounded-lg border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4"
      >
        <span className="text-sm font-medium">Detalii</span>
        {open ? null : (
          <span className="flex min-w-0 flex-1 items-center gap-x-1.5 overflow-hidden text-xs whitespace-nowrap text-muted-foreground sm:text-sm">
            {summary.map((node, index) => (
              <span key={index} className={cn('inline-flex items-center gap-1.5', index === summary.length - 1 ? 'min-w-0' : 'shrink-0', index === 0 && 'md:hidden')}>
                {index > 0 ? <span aria-hidden="true" className={cn(index === 1 && 'md:hidden')}>·</span> : null}
                {node}
              </span>
            ))}
          </span>
        )}
        <ChevronDown className={cn('ml-auto size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open ? (
        <div className="grid gap-4 border-t px-3 py-4 sm:px-4 md:grid-cols-[12rem_minmax(0,1fr)]">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Unitate</span>
            <Input value={working.unit} readOnly={readOnly} onFocus={onFocusField} onChange={(event) => onChange({ ...working, unit: event.target.value })} placeholder="de exemplu: lei/locuitor" className="text-base sm:text-sm" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Descriere</span>
            <Textarea
              value={working.description}
              readOnly={readOnly}
              onFocus={onFocusField}
              onChange={(event) => onChange({ ...working, description: event.target.value })}
              rows={2}
              placeholder="Ce măsoară seria, în una-două propoziții"
              className="min-h-0 text-base sm:text-sm"
            />
          </label>
          <label className="block md:col-start-2">
            <span className="mb-1.5 block text-sm font-medium">
              Metodă și surse <span className="font-normal text-muted-foreground">(Markdown, opțional)</span>
            </span>
            <Textarea
              value={working.markdown}
              readOnly={readOnly}
              onFocus={onFocusField}
              onChange={(event) => onChange({ ...working, markdown: event.target.value })}
              rows={3}
              placeholder="De unde vin valorile și cum au fost calculate"
              className="text-base sm:text-sm"
            />
          </label>
        </div>
      ) : null}
    </section>
  )
}
