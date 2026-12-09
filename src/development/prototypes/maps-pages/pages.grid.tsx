import { memo, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { ChevronDown, MessageSquarePlus, Search, StickyNote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { TOTAL_UATS, foldText, formatCount, plural, type RowNote, type Uat } from './pages.model'
import { isInvalidValue, tidyValue } from './pages.number'

/**
 * The values: a bar of filters (Tabel / Hartă, search, county, „Doar completate”), then one row per UAT. At 768 px and
 * up a grid whose columns are the UAT, its county, the value, the note and the SIRUTA code (names first, codes last,
 * R13-M4); below, one compact row per UAT with the value field and the note button beside the name (R13-C3).
 *
 * The page scrolls as one (the window virtualizer, no box inside the page, R13-M17). Each row keeps what is being typed
 * to itself and hands the value up when the field is left or Enter is pressed, so a keystroke redraws one row.
 */

/** The value sits next to the name and the county; the note takes the room that is left, the code closes the row. */
const DESKTOP_COLUMNS = 'md:grid-cols-[minmax(12rem,22rem)_10rem_9rem_minmax(0,1fr)_5rem]'

const subscribePhone = (onChange: () => void) => {
  const query = window.matchMedia('(max-width: 767px)')
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia('(max-width: 767px)').matches,
    () => false,
  )
}

export interface GridFilters {
  readonly query: string
  readonly county: string
  readonly filledOnly: boolean
}

export function ValuesBar({
  view,
  filters,
  counties,
  filledCount,
  invalidCount,
  onView,
  onFilters,
  onJumpToInvalid,
}: Readonly<{
  view: 'table' | 'map'
  filters: GridFilters
  counties: readonly string[]
  filledCount: number
  invalidCount: number
  onView: (view: 'table' | 'map') => void
  onFilters: (patch: Partial<GridFilters>) => void
  onJumpToInvalid: () => void
}>) {
  return (
    <div className="border-b bg-background/95 backdrop-blur md:sticky md:top-14 md:z-20">
      <div className="grid gap-2 px-3 py-2 sm:px-4 md:flex md:h-[3.25rem] md:items-center md:gap-3 md:py-0">
        <div className="flex items-center justify-between gap-2 md:contents">
          <div role="group" aria-label="Vezi valorile ca tabel sau pe hartă" className="inline-flex shrink-0 rounded-lg bg-muted p-1 text-sm">
            {(['table', 'map'] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => onView(key)}
                className={cn(
                  'h-10 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-7',
                  view === key ? 'bg-background font-medium text-foreground ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {key === 'table' ? 'Tabel' : 'Hartă'}
              </button>
            ))}
          </div>
          <label className="flex h-11 shrink-0 cursor-pointer items-center gap-2 text-sm md:order-last md:h-8">
            <Switch checked={filters.filledOnly} onCheckedChange={(checked) => onFilters({ filledOnly: checked })} />
            <span>Doar completate</span>
            <span className="text-xs text-muted-foreground tabular-nums">{formatCount(filledCount)}</span>
          </label>
        </div>
        {view === 'table' ? (
          <div className="flex items-center gap-2 md:min-w-0 md:flex-1">
            <div className="relative min-w-0 flex-1 md:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                aria-label="Caută un UAT după nume sau cod SIRUTA"
                placeholder="Caută UAT"
                value={filters.query}
                onChange={(event) => onFilters({ query: event.currentTarget.value })}
                className="h-11 pl-9 text-base md:h-8 md:text-sm"
              />
            </div>
            {/* A native select (the phone's own picker), drawn like the page's other fields. */}
            <div className="relative shrink-0">
              <select
                aria-label="Județ"
                value={filters.county}
                onChange={(event) => onFilters({ county: event.currentTarget.value })}
                className="h-11 w-40 appearance-none rounded-md border border-input bg-background pr-8 pl-3 text-base font-normal text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-8 md:w-44 md:text-sm dark:scheme-dark"
              >
                <option value="">Toate județele</option>
                {counties.map((county) => (
                  <option key={county} value={county}>
                    {county}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            </div>
          </div>
        ) : (
          <div className="md:flex-1" />
        )}
        {invalidCount > 0 ? (
          <button
            type="button"
            onClick={onJumpToInvalid}
            className="inline-flex h-11 w-fit items-center gap-1.5 rounded px-1 text-sm text-status-blocked-fg underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-8"
          >
            <span aria-hidden="true" className="size-2 rounded-full bg-status-blocked-fg" />
            {invalidLabel(invalidCount)} · arată-mi
          </button>
        ) : null}
      </div>
    </div>
  )
}

/** From A: „1 valoare nu e număr”, „2 valori nu sunt numere”, „20 de valori nu sunt numere”. */
export function invalidLabel(count: number): string {
  return plural(count, 'valoare nu e număr', 'valori nu sunt numere', 'de valori nu sunt numere')
}

export function ValuesGrid({
  rows,
  values,
  notes,
  unit,
  filters,
  jumpTo,
  onJumped,
  onCommit,
  onNote,
  onSearchAll,
}: Readonly<{
  rows: readonly Uat[]
  values: Readonly<Record<string, string>>
  notes: Readonly<Record<string, RowNote>>
  unit: string
  filters: GridFilters
  jumpTo: string | null
  onJumped: () => void
  onCommit: (siruta: string, value: string) => void
  onNote: (uat: Uat) => void
  /** Decision 6: turns „Doar completate” off and keeps the search, so a filled „Victoria” does not hide the empty one. */
  onSearchAll: () => void
}>) {
  const phone = useIsPhone()
  const listRef = useRef<HTMLDivElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)
  // The list's distance from the top of the page, for the window virtualizer: what is above it changes only with the
  // layout (phone or not) and when the list appears.
  const hasRows = rows.length > 0
  useLayoutEffect(() => {
    if (!listRef.current) return
    const top = listRef.current.getBoundingClientRect().top + window.scrollY
    if (Math.abs(top - scrollMargin) > 1) setScrollMargin(top)
  }, [scrollMargin, phone, hasRows])

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => (phone ? 64 : 44),
    overscan: 10,
    scrollMargin,
    // The sticky bars above the rows: 56 (toolbar) + 52 (filters) + 36 (column heads) at 768 px and up, 56 below.
    scrollPaddingStart: phone ? 64 : 152,
    initialRect: { width: 1280, height: 900 },
    useFlushSync: false,
  })

  // Scroll to a row asked for (the first wrong value), then put the cursor in its field.
  useLayoutEffect(() => {
    if (jumpTo === null) return
    const index = rows.findIndex((uat) => uat.siruta === jumpTo)
    if (index < 0) return
    virtualizer.scrollToIndex(index, { align: 'center' })
    const handle = window.setTimeout(() => {
      document.querySelector<HTMLInputElement>(`[data-value-siruta="${jumpTo}"]`)?.focus()
      onJumped()
    }, 120)
    return () => window.clearTimeout(handle)
  }, [jumpTo, rows, virtualizer, onJumped])

  const focusRow = (index: number) => {
    const next = rows[index]
    if (!next) return
    virtualizer.scrollToIndex(index)
    window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-value-siruta="${next.siruta}"]`)?.focus())
  }

  const header = (
    <div className={cn('hidden h-9 items-center gap-x-3 border-b bg-background/95 px-4 text-xs text-muted-foreground backdrop-blur md:sticky md:top-[6.75rem] md:z-10 md:grid', DESKTOP_COLUMNS)}>
      <span>UAT</span>
      <span>Județ</span>
      <span className="pr-3 text-right">Valoare{unit ? ` (${unit})` : ''}</span>
      <span>Notă</span>
      <span className="text-right">SIRUTA</span>
    </div>
  )

  if (rows.length === 0) {
    return (
      <>
        {header}
        <div className="flex flex-col items-center gap-3 px-4 py-14 text-center text-sm">
          {filters.filledOnly ? (
            <>
              <p className="text-muted-foreground">{filters.query || filters.county ? 'Niciun UAT completat nu se potrivește.' : 'Niciun UAT nu are încă o valoare.'}</p>
              <Button variant="outline" className="h-11 md:h-9" onClick={onSearchAll}>
                {filters.query ? `Caută „${filters.query}” în toate cele ${formatCount(TOTAL_UATS)}` : `Arată toate cele ${formatCount(TOTAL_UATS)}`}
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">Niciun UAT nu se potrivește cu „{filters.query}”.</p>
          )}
        </div>
      </>
    )
  }

  const items = virtualizer.getVirtualItems()
  const searchingFilled = filters.filledOnly && (filters.query !== '' || filters.county !== '')
  return (
    <>
      {header}
      {searchingFilled ? (
        // Decision 6: searching under „Doar completate” always offers the other rows, the search kept.
        <div className="flex min-h-11 items-center border-b px-3 text-sm md:px-4">
          <button type="button" onClick={onSearchAll} className="inline-flex min-h-11 items-center rounded-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8">
            {filters.query ? `Caută „${filters.query}” în toate cele ${formatCount(TOTAL_UATS)}` : `Arată toate cele ${formatCount(TOTAL_UATS)}`}
          </button>
        </div>
      ) : null}
      <div className="flex h-9 items-center justify-between border-b px-3 text-xs text-muted-foreground md:hidden">
        <span>UAT</span>
        <span>Valoare{unit ? ` (${unit})` : ''}</span>
      </div>
      <div ref={listRef} role="list" aria-label="Valori pe UAT" className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((item) => {
          const uat = rows[item.index]
          return (
            <div
              key={uat.siruta}
              role="listitem"
              data-index={item.index}
              ref={virtualizer.measureElement}
              className="absolute inset-x-0 top-0"
              style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
            >
              <ValueRow
                uat={uat}
                index={item.index}
                value={values[uat.siruta] ?? ''}
                note={notes[uat.siruta]}
                onCommit={onCommit}
                onNote={onNote}
                onNext={focusRow}
              />
            </div>
          )
        })}
      </div>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground">
        {formatCount(rows.length)} din {formatCount(TOTAL_UATS)} UAT-uri afișate. Enter trece la rândul următor; Esc renunță la ce ai scris în câmp.
      </p>
    </>
  )
}

const ValueRow = memo(function ValueRow({
  uat,
  index,
  value,
  note,
  onCommit,
  onNote,
  onNext,
}: Readonly<{
  uat: Uat
  index: number
  value: string
  note: RowNote | undefined
  onCommit: (siruta: string, value: string) => void
  onNote: (uat: Uat) => void
  onNext: (index: number) => void
}>) {
  const [typed, setTyped] = useState<string | null>(null)
  const shown = typed ?? value
  const invalid = isInvalidValue(shown)
  const errorId = `maps-error-${uat.siruta}` // read by aria-describedby even where it is not shown (wide screens)
  const commit = () => {
    if (typed === null) return
    const tidy = tidyValue(typed)
    setTyped(null)
    if (tidy !== value) onCommit(uat.siruta, tidy)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
      onNext(event.shiftKey ? index - 1 : index + 1)
    } else if (event.key === 'Escape') {
      setTyped(null)
    }
  }
  // Most UATs are communes: the kind is said only when it is something else (R13-M4, no repeated facts).
  const level = uat.level === 'Comună' ? null : uat.level
  const noteLabel = note ? `Notă pentru ${uat.name}, ${uat.county}` : `Adaugă o notă pentru ${uat.name}, ${uat.county}`
  const NoteIcon = note ? StickyNote : MessageSquarePlus

  return (
    <div className={cn('group grid grid-cols-[minmax(0,1fr)_7rem_2.75rem] items-center gap-x-2 border-b px-3 py-1.5 md:h-11 md:gap-x-3 md:px-4 md:py-0 md:hover:bg-muted/40', DESKTOP_COLUMNS, invalid && 'bg-status-blocked-bg/40')}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium md:font-normal">
          {uat.name}
          {level ? <span className="ml-1.5 hidden text-xs text-muted-foreground md:inline">{level}</span> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground md:hidden">
          {level ? `${level} · ` : ''}
          {uat.county} · <span className="tabular-nums">{uat.siruta}</span>
        </p>
        {invalid ? (
          <p id={errorId} className="text-xs text-status-blocked-fg md:hidden">
            Nu e un număr.
          </p>

        ) : null}
      </div>
      <span className="hidden truncate text-sm text-muted-foreground md:block">{uat.county}</span>
      <div className="md:self-stretch md:bg-muted/50 md:transition-colors md:group-hover:bg-muted md:focus-within:bg-background">
        <Input
          data-value-siruta={uat.siruta}
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Valoare pentru ${uat.name}, ${uat.county}`}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          value={shown}
          onChange={(event) => setTyped(event.currentTarget.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className={cn(
            // A filled field on a phone, a cell of the value band on wide screens: no outline or shadow at rest in either.
            'h-11 border-transparent bg-muted/60 text-right text-base tabular-nums shadow-none focus-visible:bg-background md:h-full md:rounded-none md:border-0 md:bg-transparent md:text-sm md:focus-visible:bg-transparent md:focus-visible:ring-2 md:focus-visible:ring-ring md:focus-visible:ring-inset',
            invalid && 'border-status-blocked-fg focus-visible:ring-status-blocked-fg md:ring-1 md:ring-status-blocked-fg md:ring-inset',
          )}
        />
      </div>
      <button
        type="button"
        onClick={() => onNote(uat)}
        aria-label={noteLabel}
        title={note ? note.text : 'Adaugă o notă'}
        className={cn(
          'inline-flex size-11 items-center justify-center gap-1.5 rounded-md text-muted-foreground/50 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-8 md:min-w-0 md:justify-start md:px-2',
          note ? 'text-foreground md:w-full' : 'md:w-8 md:justify-center md:px-0 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100',
        )}
      >
        <NoteIcon className="size-4 shrink-0" aria-hidden="true" />
        {note ? <span className="hidden truncate text-xs md:inline">{note.kind === 'link' ? (note.label ?? note.text) : note.text.replace(/[*_`#>]/g, '')}</span> : null}
      </button>
      <span className="hidden text-right text-xs text-muted-foreground tabular-nums md:block">{uat.siruta}</span>
    </div>
  )
})

/** The rows the filters keep, in name order. „Doar completate” keeps the rows that had a value when it was turned on, so
 * clearing a value does not pull the row from under the cursor (the owner's "nothing moves under the pointer"). */
export function useVisibleRows({
  directory,
  filters,
  filledKeys,
}: Readonly<{ directory: readonly Uat[]; filters: GridFilters; filledKeys: ReadonlySet<string> }>) {
  return useMemo(() => {
    const folded = foldText(filters.query.trim())
    return directory.filter(
      (uat) =>
        (!filters.filledOnly || filledKeys.has(uat.siruta)) &&
        (filters.county === '' || uat.county === filters.county) &&
        (folded === '' || foldText(uat.name).includes(folded) || uat.siruta.startsWith(folded)),
    )
  }, [directory, filters, filledKeys])
}

/** Where the table would be: the map tab keeps today's preview (only its place is the prototype's subject). */
export function MapPlaceholder({ filledCount, unit }: Readonly<{ filledCount: number; unit: string }>) {
  return (
    <div className="m-3 flex min-h-[28rem] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground md:m-4">
      <p className="font-medium text-foreground">Harta valorilor</p>
      <p className="max-w-md">
        Previzualizarea de azi rămâne aici: {plural(filledCount, 'UAT colorat', 'UAT-uri colorate')}
        {unit ? ` după ${unit}` : ''}, cu toată țara în cadru.
      </p>
    </div>
  )
}

