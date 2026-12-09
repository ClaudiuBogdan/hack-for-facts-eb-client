import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { toast } from 'sonner'
import { Check, ChevronLeft, ClipboardCopy, Copy, Download, ExternalLink, FileDown, History, MapPlus, MoreHorizontal, PanelRightOpen, Redo2, Trash2, Undo2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { DeleteDialog, DetailsSheet, HistoryDialog, ImportDialog, InUseDialog, LeaveDialog, NoteDialog, type LocalVersion } from './pages.dialogs'
import { MapPlaceholder, ValuesBar, ValuesGrid, invalidLabel, useVisibleRows, type GridFilters } from './pages.grid'
import { holdDelete } from './pages.held-delete'
import { MissingScene } from './pages.map'
import {
  EMPTY_CONTENT,
  NOW,
  initialContent,
  formatCount,
  plural,
  toDirectory,
  type LocalDraft,
  type RowNote,
  type SeriesContent,
  type SeriesSummary,
  type Uat,
} from './pages.model'
import { ScreenLink, isOn, text, useGo, usePatchSearch, useProtoSearch, type Screen } from './pages.nav'
import { isInvalidValue } from './pages.number'
import { Dot, DotLoader, IconAction, MENU_TOUCH, SaveMark, VisibilityMark, type SaveState } from './pages.parts'
import { useStore } from './pages.store'

/**
 * The data-series item page, new (`/maps/datasets/new?draftId=`) and saved (`/maps/datasets/$id`): one sticky bar,
 * then the values with the page's whole width. The bar, left to right: the way back (to the list, or to the map you
 * came from), the series' title as the H1 (it opens „Detalii”), a line with its visibility, where it is used and
 * whether it is saved; then icon actions (undo, redo, details, import, export, local versions), „⋯”, and Save, the one
 * primary. Below 768 px the bar keeps back, title, „⋯” and Save; the rest moves into „⋯”.
 */

type DirectoryRows = ReadonlyArray<readonly [string, string, string, string, string]>
let directoryPromise: Promise<readonly Uat[]> | undefined
/** The UAT directory, as the API's 3,186 rows: loaded once, after the page's frame is drawn. */
function loadDirectory() {
  directoryPromise ??= import('./uats.fixture.json').then((module) => toDirectory(module.default as unknown as DirectoryRows))
  return directoryPromise
}

interface BackTarget {
  readonly screen: Screen
  readonly params?: Readonly<Record<string, unknown>>
  readonly label: string
  readonly short: string
}

function useBackTarget(): BackTarget {
  const { search } = useProtoSearch()
  const store = useStore()
  const from = text(search.from)
  const map = from ? store.findMap(from) : undefined
  return map
    ? { screen: 'map', params: { id: map.id }, label: `Înapoi la harta „${map.title}”`, short: map.title }
    : { screen: 'series', label: 'Înapoi la Serii de date', short: 'Serii de date' }
}

export function SeriesScreen({ mode }: Readonly<{ mode: 'new' | 'edit' }>) {
  const { search, state } = useProtoSearch()
  const store = useStore()
  const back = useBackTarget()
  const id = text(search.id)
  const draftId = text(search.draftId) || 'd-nou'
  const summary = mode === 'edit' ? store.findSeries(id) : undefined
  if (mode === 'edit' && (!summary || summary.shared)) return <MissingScene kind="series" />
  const draft = mode === 'new' ? store.findDraft(draftId) : undefined
  const frameTitle = mode === 'edit' ? (summary?.title ?? '') : (draft?.title ?? '')

  const loading = <EditorFrameLoading title={frameTitle} back={back} />
  if (state === 'loading') return loading
  if (state === 'error') return <EditorFrameFailed title={frameTitle} back={back} />
  return (
    <Suspense fallback={loading}>
      <WithDirectory>
        {(directory) => <SeriesEditor key={mode === 'edit' ? id : draftId} mode={mode} id={id} draftId={draftId} summary={summary ?? null} draft={draft ?? null} directory={directory} back={back} />}
      </WithDirectory>
    </Suspense>
  )
}

function WithDirectory({ children }: Readonly<{ children: (directory: readonly Uat[]) => React.ReactNode }>) {
  const directory = use(loadDirectory())
  return <>{children(directory)}</>
}

function BarShell({ back, children, onBack }: Readonly<{ back: BackTarget; children: React.ReactNode; onBack?: (event: MouseEvent<HTMLAnchorElement>) => void }>) {
  return (
    <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="flex min-h-14 items-center gap-1 py-1 md:h-14 md:py-0 pr-2 pl-1 sm:pr-4 sm:pl-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="ghost" className="h-11 min-w-11 shrink-0 gap-1 px-2 text-muted-foreground hover:text-foreground md:h-9 md:min-w-0 md:pr-3">
              <ScreenLink screen={back.screen} params={back.params} aria-label={back.label} onClick={onBack}>
                <ChevronLeft className="size-5 md:size-4" aria-hidden="true" />
                <span className="hidden max-w-40 truncate text-sm md:inline">{back.short}</span>
              </ScreenLink>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{back.label}</TooltipContent>
        </Tooltip>
        <span aria-hidden="true" className="mr-1 hidden h-6 w-px bg-border md:block" />
        {children}
      </div>
    </div>
  )
}

function EditorFrameLoading({ title, back }: Readonly<{ title: string; back: BackTarget }>) {
  return (
    <>
      <BarShell back={back}>
        <div className="min-w-0 flex-1 pl-1">
          <p className="truncate text-base font-semibold md:text-lg">{title || 'Serie nouă'}</p>
        </div>
      </BarShell>
      <DotLoader label="Se încarcă lista UAT-urilor" className="py-24" />
    </>
  )
}

function EditorFrameFailed({ title, back }: Readonly<{ title: string; back: BackTarget }>) {
  const patch = usePatchSearch()
  return (
    <>
      <BarShell back={back}>
        <div className="min-w-0 flex-1 pl-1">
          <p className="truncate text-base font-semibold md:text-lg">{title || 'Serie nouă'}</p>
        </div>
      </BarShell>
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center text-sm">
        <p className="font-medium">Nu am putut încărca seria.</p>
        <p className="text-muted-foreground">Ce ai lucrat și nu ai salvat e păstrat în acest browser. Încearcă din nou; dacă tot nu merge, revino puțin mai târziu.</p>
        <Button className="h-11 sm:h-9" onClick={() => patch({ state: undefined })}>
          Încearcă din nou
        </Button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------------

function countChanges(current: SeriesContent, saved: SeriesContent): number {
  let count = 0
  for (const key of new Set([...Object.keys(current.values), ...Object.keys(saved.values)])) if (current.values[key] !== saved.values[key]) count += 1
  for (const key of new Set([...Object.keys(current.notes), ...Object.keys(saved.notes)])) if (current.notes[key] !== saved.notes[key]) count += 1
  for (const field of ['title', 'unit', 'description', 'markdown', 'visibility'] as const) if (current[field] !== saved[field]) count += 1
  return count
}

function withDemoEdits(content: SeriesContent, directory: readonly Uat[], dirty: boolean, invalid: boolean): SeriesContent {
  if (!dirty && !invalid) return content
  const values = { ...content.values }
  const filled = directory.filter((uat) => values[uat.siruta] !== undefined)
  if (dirty) {
    filled.slice(0, 3).forEach((uat, index) => {
      values[uat.siruta] = `${index + 1}${index === 0 ? '05,5' : '12'}`
    })
  }
  if (invalid) {
    values[filled[5]?.siruta ?? directory[5].siruta] = '12,5,3'
    values[filled[40]?.siruta ?? directory[40].siruta] = 'n/a'
  }
  return { ...content, values }
}

function slug(title: string) {
  return (
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'serie-de-date'
  )
}

function SeriesEditor({
  mode,
  id,
  draftId,
  summary,
  draft,
  directory,
  back,
}: Readonly<{
  mode: 'new' | 'edit'
  id: string
  draftId: string
  summary: SeriesSummary | null
  draft: LocalDraft | null
  directory: readonly Uat[]
  back: BackTarget
}>) {
  const { search } = useProtoSearch()
  const store = useStore()
  const go = useGo()
  const patch = usePatchSearch()

  // What is saved: the server's copy for a saved series, nothing for a new one, so a draft restored after a reload still
  // reads as unsaved and still warns (R13-C4 a).
  const [baseline, setBaseline] = useState<SeriesContent>(() =>
    summary ? (store.content(summary.id) ?? initialContent({ ...summary, directory })) : EMPTY_CONTENT,
  )
  const [content, setContent] = useState<SeriesContent>(() => {
    const start =
      mode === 'edit'
        ? baseline
        : (store.content(draftId) ??
          (draft
            ? initialContent({
                id: draft.copyOf ?? draftId,
                title: draft.title,
                unit: draft.unit,
                description: '',
                visibility: 'private',
                rowCount: draft.rowCount,
                directory,
              })
            : EMPTY_CONTENT))
    return withDemoEdits(start, directory, isOn(search.dirty), isOn(search.invalid))
  })
  const [past, setPast] = useState<readonly SeriesContent[]>([])
  const [future, setFuture] = useState<readonly SeriesContent[]>([])
  const [filledKeys, setFilledKeys] = useState<ReadonlySet<string>>(() => new Set(Object.keys(content.values)))
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [titleError, setTitleError] = useState<string | null>(null)
  const [noteFor, setNoteFor] = useState<Uat | null>(null)
  const [importOpen, setImportOpen] = useState(() => isOn(search.import))
  const [historyOpen, setHistoryOpen] = useState(false)
  const [leaveTo, setLeaveTo] = useState<BackTarget | null>(() => (isOn(search.leave) ? back : null))
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [inUseOpen, setInUseOpen] = useState(false)
  const [jumpTo, setJumpTo] = useState<string | null>(null)
  const [versions, setVersions] = useState<readonly LocalVersion[]>(() => [
    { at: new Date(Date.parse(NOW) - 6 * 60_000).toISOString(), content, kind: 'auto' },
    { at: new Date(Date.parse(NOW) - 2 * 3_600_000).toISOString(), content: baseline, kind: 'auto' },
    { at: new Date(Date.parse(NOW) - 26 * 3_600_000).toISOString(), content: baseline, kind: 'manual' },
  ])
  const editStart = useRef<SeriesContent | null>(null)

  const filledCount = Object.keys(content.values).length
  const invalid = useMemo(() => directory.filter((uat) => isInvalidValue(content.values[uat.siruta])).map((uat) => uat.siruta), [content.values, directory])
  const changes = mode === 'edit' ? countChanges(content, baseline) : 0
  const used = summary?.referenceCount ?? 0
  const hasDraftContent = content.title.trim() !== '' || filledCount > 0
  const title = content.title.trim()
  const counties = useMemo(() => [...new Set(directory.map((uat) => uat.county))].sort((first, second) => first.localeCompare(second, 'ro')), [directory])

  // Decision 6, decided once when the page opens: a saved series with values opens on its values. A new series or a
  // draft opens on all 3,186 rows, where the next value is typed.
  const [filledDefault] = useState(() => mode === 'edit' && Object.keys(content.values).length > 0)
  const filters: GridFilters = useMemo(
    () => ({
      query: text(search.vq),
      county: text(search.county),
      filledOnly: search.filled === undefined ? filledDefault : isOn(search.filled),
    }),
    [search.vq, search.county, search.filled, filledDefault],
  )
  const rows = useVisibleRows({ directory, filters, filledKeys })
  const view = search.valuesView === 'map' ? 'map' : 'table'

  const saveState: SaveState | null = saving ? 'saving' : failed ? 'failed' : mode === 'new' ? (hasDraftContent ? 'draft' : 'draft-empty') : changes > 0 ? 'dirty' : null

  // ---- edits

  const apply = useCallback(
    (next: SeriesContent, options?: { readonly history?: boolean }) => {
      if (options?.history !== false) {
        setPast((list) => [...list.slice(-49), content])
        setFuture([])
      }
      setContent(next)
      setFailed(false)
      if (mode === 'new') store.keepDraft(draftId, next)
    },
    [content, mode, store, draftId],
  )

  const commitValue = useCallback(
    (siruta: string, value: string) => {
      const values = { ...content.values }
      if (value.trim() === '') delete values[siruta]
      else values[siruta] = value
      apply({ ...content, values })
    },
    [apply, content],
  )

  const undo = () => {
    const previous = past[past.length - 1]
    if (!previous) return
    setPast(past.slice(0, -1))
    setFuture([content, ...future])
    setContent(previous)
    setFilledKeys(new Set(Object.keys(previous.values)))
    if (mode === 'new') store.keepDraft(draftId, previous)
  }
  const redo = () => {
    const next = future[0]
    if (!next) return
    setFuture(future.slice(1))
    setPast([...past, content])
    setContent(next)
    setFilledKeys(new Set(Object.keys(next.values)))
    if (mode === 'new') store.keepDraft(draftId, next)
  }

  const setFilters = (next: Partial<GridFilters>) => {
    if (next.filledOnly) setFilledKeys(new Set(Object.keys(content.values)))
    patch({
      ...(next.query !== undefined ? { vq: next.query || undefined } : {}),
      ...(next.county !== undefined ? { county: next.county || undefined } : {}),
      ...(next.filledOnly !== undefined ? { filled: next.filledOnly === filledDefault ? undefined : next.filledOnly ? 1 : 0 } : {}),
    })
  }

  const jumpToInvalid = () => {
    const first = invalid[0]
    if (!first) return
    setFilledKeys(new Set(Object.keys(content.values)))
    if (!rows.some((uat) => uat.siruta === first)) patch({ vq: undefined, county: undefined, valuesView: undefined })
    else if (view === 'map') patch({ valuesView: undefined })
    setJumpTo(first)
  }
  const onJumped = useCallback(() => setJumpTo(null), [])

  // ---- save, leave, delete

  const openDetails = (open: boolean) => patch({ details: open ? 1 : undefined })

  const save = (after?: () => void) => {
    if (title === '') {
      setTitleError('Scrie un titlu: după el găsești seria în liste și în hărți.')
      openDetails(true)
      return
    }
    if (invalid.length > 0) {
      toast.error(`Nu se poate salva: ${invalidLabel(invalid.length)}.`, { action: { label: 'Arată-mi', onClick: jumpToInvalid } })
      jumpToInvalid()
      return
    }
    setSaving(true)
    window.setTimeout(() => {
      setSaving(false)
      if (isOn(search.fail)) {
        setFailed(true)
        toast.error('Nu s-a salvat: serverul nu a răspuns. Modificările tale sunt încă aici.', { action: { label: 'Încearcă din nou', onClick: () => save(after) } })
        return
      }
      if (mode === 'new') {
        const savedId = store.saveDraft(draftId, content)
        toast(`Seria „${title}” e salvată.`, { action: { label: 'Folosește într-o hartă', onClick: () => go('map', { id: store.newMap([savedId]), fresh: 1 }) } })
        go('series-edit', { id: savedId, from: search.from }, { replace: true })
        return
      }
      store.saveSeries(id, content)
      setBaseline(content)
      toast(used > 0 ? `Salvată. ${used === 1 ? 'Harta care o folosește arată' : `Cele ${used} hărți care o folosesc arată`} deja valorile noi.` : 'Salvată.')
      after?.()
    }, 700)
  }

  const leave = (target: BackTarget) => {
    if (mode === 'new' && hasDraftContent) toast(`Ciorna „${title || 'Serie fără titlu'}” rămâne în acest browser, în Serii de date.`)
    go(target.screen, target.params)
  }
  const onBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (mode === 'edit' && changes > 0) {
      event.preventDefault()
      setLeaveTo(back)
      return
    }
    if (mode === 'new' && hasDraftContent) toast(`Ciorna „${title || 'Serie fără titlu'}” rămâne în acest browser, în Serii de date.`)
  }
  const goElsewhere = (target: BackTarget) => (mode === 'edit' && changes > 0 ? setLeaveTo(target) : leave(target))

  /** Decision 2: to the list at once, the DELETE held while the notice shows; moving to the list does not send it. */
  const deleteNow = () => {
    const removedId = mode === 'edit' ? id : draftId
    store.remove(removedId)
    go('series', undefined)
    holdDelete({
      id: removedId,
      notice: mode === 'edit' ? `Seria „${title}” a fost ștearsă.` : `Ciorna „${title || 'Serie fără titlu'}” a fost ștearsă.`,
      send: () => undefined,
      restore: () => store.restore(removedId),
    })
  }
  const requestDelete = () => {
    if (used > 0) setInUseOpen(true)
    else if (filledCount > 0) setDeleteOpen(true)
    else deleteNow()
  }

  const useInNewMap = () => {
    if (!summary) return
    goElsewhere({ screen: 'map', params: { id: store.newMap([summary.id]), fresh: 1 }, label: 'Hartă nouă', short: 'Hartă' })
  }
  const copy = () => {
    if (!summary) return
    const copyId = store.copySeriesToDraft({ ...summary, rowCount: filledCount }, content)
    go('series-new', { draftId: copyId })
  }

  const exportCsv = () => {
    const lines = ['siruta;uat;judet;valoare;nota', ...directory.filter((uat) => content.values[uat.siruta] !== undefined).map((uat) => [uat.siruta, uat.name, uat.county, content.values[uat.siruta], content.notes[uat.siruta]?.text ?? ''].join(';'))]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${slug(title)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  const exportJson = () => {
    const rowsOut = directory.filter((uat) => content.values[uat.siruta] !== undefined).map((uat) => ({ sirutaCode: uat.siruta, valueNumber: content.values[uat.siruta], valueJson: content.notes[uat.siruta] ?? null }))
    const blob = new Blob([JSON.stringify({ title, unit: content.unit, rows: rowsOut }, null, 2)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${slug(title)}.json`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  const copyShown = () => {
    const lines = rows.map((uat) => [uat.siruta, uat.name, uat.county, content.values[uat.siruta] ?? ''].join('\t'))
    void navigator.clipboard?.writeText(lines.join('\n'))
    toast(`Am copiat ${plural(rows.length, 'rând', 'rânduri')} (cele afișate acum), ca tabel.`)
  }

  // Decision 1: a saved series with changes also warns on reload and tab close (the browser's own question). A new series
  // never does: every edit is already kept in this browser.
  const warnOnUnload = mode === 'edit' && changes > 0
  useEffect(() => {
    if (!warnOnUnload) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [warnOnUnload])

  // Ctrl/⌘+S saves; Ctrl/⌘+Z and ⇧+Z undo and redo outside a text field (a field keeps its own undo), R13-M10.
  const keys = useRef({ save, undo, redo })
  keys.current = { save, undo, redo }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key === 's') {
        event.preventDefault()
        keys.current.save()
        return
      }
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        keys.current.undo()
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault()
        keys.current.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const visibility = content.visibility
  const shared = summary !== null && summary.publicId !== null && visibility !== 'private'

  return (
    <div className="pb-10">
      <BarShell back={back} onBack={onBack}>
        {/* The title opens „Detalii”; its ::after covers the title and the line under it, a 44 px target on a phone. */}
        <div className="relative min-w-0 flex-1 py-1 pl-1">
          <h1 className="text-sm leading-tight font-semibold md:truncate md:text-lg">
            <button
              type="button"
              onClick={() => openDetails(true)}
              aria-haspopup="dialog"
              aria-describedby="maps-title-hint"
              className={cn(
                'line-clamp-2 max-w-full rounded-sm text-left underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring md:block md:truncate',
                !title && 'text-muted-foreground',
              )}
            >
              {title || (mode === 'new' ? 'Serie nouă' : 'Serie fără titlu')}
            </button>
            <span id="maps-title-hint" className="sr-only">
              Deschide detaliile: titlu, unitate, descriere, cine o vede.
            </span>
          </h1>
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {/* On a phone, while there is something to save, the save state takes the line (visibility is in Detalii). */}
            <VisibilityMark visibility={visibility} className={saveState ? 'hidden sm:inline-flex' : undefined} />
            {mode === 'edit' ? (
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <Dot />
                {used === 0 ? 'în nicio hartă' : `în ${plural(used, 'hartă', 'hărți')}`}
              </span>
            ) : null}
            {saveState === null ? (
              <span className="inline-flex items-center gap-1.5 md:hidden">
                <Dot />
                <SaveMark state="saved" />
              </span>
            ) : null}
            {saveState ? (
              <>
                <span className="hidden sm:inline">
                  <Dot />
                </span>
                <SaveMark state={saveState} short className="min-w-0 truncate sm:hidden" />
                <SaveMark state={saveState} className="hidden sm:inline-flex" />
                {saveState === 'draft' ? <span className="hidden truncate lg:inline">· doar în acest browser</span> : null}
              </>
            ) : null}
          </div>
        </div>

        <div className="hidden items-center md:flex">
          <IconAction label="Anulează ultima modificare" tooltip="Anulează (Ctrl+Z)" onClick={undo} disabled={past.length === 0}>
            <Undo2 className="size-4" aria-hidden="true" />
          </IconAction>
          <IconAction label="Refă" tooltip="Refă (Ctrl+Shift+Z)" onClick={redo} disabled={future.length === 0}>
            <Redo2 className="size-4" aria-hidden="true" />
          </IconAction>
          <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
          <IconAction label="Detalii" tooltip="Detalii: titlu, unitate, descriere, vizibilitate" onClick={() => openDetails(true)}>
            <PanelRightOpen className="size-4" aria-hidden="true" />
          </IconAction>
          <IconAction label="Importă valori" tooltip="Importă valori (lipește sau din fișier)" onClick={() => setImportOpen(true)}>
            <Upload className="size-4" aria-hidden="true" />
          </IconAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconAction label="Exportă" tooltip="Exportă">
                <Download className="size-4" aria-hidden="true" />
              </IconAction>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
              <ExportItems onCsv={exportCsv} onJson={exportJson} onCopy={copyShown} shown={rows.length} filled={filledCount} />
            </DropdownMenuContent>
          </DropdownMenu>
          <IconAction label="Versiuni în acest browser" onClick={() => setHistoryOpen(true)}>
            <History className="size-4" aria-hidden="true" />
          </IconAction>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label="Mai multe acțiuni" tooltip="Mai multe">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
            <div className="md:hidden">
              <DropdownMenuItem onSelect={() => openDetails(true)}>
                <PanelRightOpen className="size-4" aria-hidden="true" />
                Detalii
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={undo} disabled={past.length === 0}>
                <Undo2 className="size-4" aria-hidden="true" />
                Anulează ultima modificare
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={redo} disabled={future.length === 0}>
                <Redo2 className="size-4" aria-hidden="true" />
                Refă
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                <Upload className="size-4" aria-hidden="true" />
                Importă valori
              </DropdownMenuItem>
              <ExportItems onCsv={exportCsv} onJson={exportJson} onCopy={copyShown} shown={rows.length} filled={filledCount} />
              <DropdownMenuItem onSelect={() => setHistoryOpen(true)}>
                <History className="size-4" aria-hidden="true" />
                Versiuni în acest browser
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </div>
            {mode === 'edit' ? (
              <>
                <DropdownMenuItem onSelect={useInNewMap}>
                  <MapPlus className="size-4" aria-hidden="true" />
                  Folosește într-o hartă nouă
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={copy}>
                  <Copy className="size-4" aria-hidden="true" />
                  Creează o copie
                </DropdownMenuItem>
                {shared ? (
                  <DropdownMenuItem asChild>
                    <a href={`/maps/datasets/public/${summary.publicId}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="size-4" aria-hidden="true" />
                      Deschide pagina publică
                    </a>
                  </DropdownMenuItem>
                ) : null}
              </>
            ) : (
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Salveaz-o ca s-o folosești într-o hartă.</DropdownMenuLabel>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={requestDelete}>
              <Trash2 className="size-4" aria-hidden="true" />
              {mode === 'edit' ? 'Șterge seria' : 'Renunță la ciornă'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {saveState === null ? (
          <Button variant="outline" disabled className="ml-1 hidden h-9 gap-1.5 px-3 disabled:opacity-100 md:inline-flex">
            <Check className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">Salvată</span>
          </Button>
        ) : (
          <Button onClick={() => save()} disabled={saving} className="ml-1 h-11 px-4 md:h-9">
            {saving ? 'Se salvează…' : 'Salvează'}
          </Button>
        )}
      </BarShell>

      <ValuesBar
        view={view}
        filters={filters}
        counties={counties}
        filledCount={filledCount}
        invalidCount={invalid.length}
        onView={(next) => patch({ valuesView: next === 'map' ? 'map' : undefined })}
        onFilters={setFilters}
        onJumpToInvalid={jumpToInvalid}
      />

      {view === 'table' ? (
        <ValuesGrid
          rows={rows}
          values={content.values}
          notes={content.notes}
          unit={content.unit}
          filters={filters}
          jumpTo={jumpTo}
          onJumped={onJumped}
          onCommit={commitValue}
          onNote={setNoteFor}
          onSearchAll={() => setFilters({ filledOnly: false })}
        />
      ) : (
        <MapPlaceholder filledCount={filledCount} unit={content.unit} />
      )}

      <DetailsSheet
        open={isOn(search.details)}
        content={content}
        summary={summary}
        lockedPrivate={summary !== null && store.usedByPublicMap(summary.id)}
        titleError={title === '' ? titleError : null}
        onOpenChange={openDetails}
        onChange={(change) => {
          const next = { ...content, ...change }
          setContent(next)
          setFailed(false)
          if (mode === 'new') store.keepDraft(draftId, next)
        }}
        onEditStart={() => {
          editStart.current ??= content
        }}
        onEditEnd={() => {
          const start = editStart.current
          editStart.current = null
          if (start && start !== content) {
            setPast((list) => [...list.slice(-49), start])
            setFuture([])
          }
        }}
      />
      <NoteDialog
        uat={noteFor}
        note={noteFor ? content.notes[noteFor.siruta] : undefined}
        onClose={() => setNoteFor(null)}
        onApply={(siruta, note: RowNote | null) => {
          const notes = { ...content.notes }
          if (note) notes[siruta] = note
          else delete notes[siruta]
          apply({ ...content, notes })
        }}
      />
      <ImportDialog
        open={importOpen}
        directory={directory}
        filledCount={filledCount}
        onClose={() => setImportOpen(false)}
        onImport={(imported, overwrite) => {
          const values = { ...content.values }
          let count = 0
          for (const [siruta, value] of imported) {
            if (!overwrite && values[siruta] !== undefined) continue
            values[siruta] = value
            count += 1
          }
          const next = { ...content, values }
          apply(next)
          setFilledKeys(new Set(Object.keys(values)))
          toast(`Am importat ${plural(count, 'valoare', 'valori')}.`, { action: { label: 'Anulează', onClick: () => keys.current.undo() } })
        }}
      />
      <HistoryDialog
        open={historyOpen}
        versions={versions}
        onClose={() => setHistoryOpen(false)}
        onKeep={() => setVersions([{ at: new Date().toISOString(), content, kind: 'manual' }, ...versions])}
        onRestore={(version) => {
          apply(version.content)
          setFilledKeys(new Set(Object.keys(version.content.values)))
          toast('Am revenit la versiunea aleasă.', { action: { label: 'Anulează', onClick: () => keys.current.undo() } })
        }}
      />
      <LeaveDialog
        open={leaveTo !== null}
        title={title || 'Serie fără titlu'}
        changes={changes}
        onStay={() => setLeaveTo(null)}
        onDiscard={() => {
          const target = leaveTo
          setLeaveTo(null)
          if (target) go(target.screen, target.params)
        }}
        onSaveAndLeave={() => {
          const target = leaveTo
          setLeaveTo(null)
          save(() => target && go(target.screen, target.params))
        }}
      />
      <DeleteDialog
        open={deleteOpen}
        title={title || 'Serie fără titlu'}
        question={mode === 'edit' ? 'Ștergi seria de date?' : 'Renunți la ciornă?'}
        detail={
          mode === 'edit'
            ? `are ${plural(filledCount, 'valoare', 'valori')}.`
            : `are ${plural(filledCount, 'valoare', 'valori')}, păstrate doar în acest browser.`
        }
        action={mode === 'edit' ? 'Șterge' : 'Renunță la ciornă'}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false)
          deleteNow()
        }}
      />
      <InUseDialog
        series={inUseOpen && summary ? summary : null}
        maps={summary ? store.mapsUsing(summary.id) : []}
        onClose={() => setInUseOpen(false)}
        onOpenMap={(event, map) => {
          // A map link from a series with unsaved changes asks first, like every other way out (decision 1).
          if (changes === 0) return
          event.preventDefault()
          setInUseOpen(false)
          setLeaveTo({ screen: 'map', params: { id: map.id }, label: map.title, short: map.title })
        }}
      />
    </div>
  )
}

function ExportItems({ onCsv, onJson, onCopy, shown, filled }: Readonly<{ onCsv: () => void; onJson: () => void; onCopy: () => void; shown: number; filled: number }>) {
  return (
    <>
      <DropdownMenuItem onSelect={onCsv} disabled={filled === 0}>
        <FileDown className="size-4" aria-hidden="true" />
        Descarcă CSV ({plural(filled, 'valoare', 'valori')})
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onJson} disabled={filled === 0}>
        <FileDown className="size-4" aria-hidden="true" />
        Descarcă JSON
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onCopy} disabled={shown === 0}>
        <ClipboardCopy className="size-4" aria-hidden="true" />
        Copiază rândurile afișate ({formatCount(shown)})
      </DropdownMenuItem>
    </>
  )
}
