import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { MessageSquarePlus, StickyNote } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { formatCount } from '@/features/maps-hub/utils/maps-format'
import { useIsPhone } from '../hooks/use-is-phone'
import type { GridFilters } from '../hooks/use-visible-rows'
import type { AdvancedMapDatasetDraftRow, AdvancedMapDatasetJsonItem } from '../types'
import { isInvalidValue, tidyValue } from '../utils/read-number'
import { uatLevelLabel } from '../utils/uat-level'

/**
 * The values, one row per UAT. At 768 px and up a grid whose columns are the UAT, its county, the value, the note and
 * the SIRUTA code (names first, codes last, R13-M4); below, one compact row per UAT with the value field and the note
 * button beside the name (R13-C3).
 *
 * The page scrolls as one (the window virtualizer, no box inside the page, R13-M17). Each row keeps what is being typed
 * to itself and hands the value up when the field is left or Enter is pressed, so a keystroke redraws one row.
 */

/** The value sits next to the name and the county; the note takes the room that is left, the code closes the row. */
const DESKTOP_COLUMNS = 'md:grid-cols-[minmax(12rem,22rem)_10rem_9rem_minmax(0,1fr)_5rem]'

/** The field of a row, found by its SIRUTA code (the series page flushes a field being typed through it too). */
const fieldOf = (sirutaCode: string) => document.querySelector<HTMLInputElement>(`[data-value-siruta="${sirutaCode}"]`)

export function SeriesValuesGrid({
  rows,
  totalCount,
  unit,
  filters,
  jumpTo,
  onJumped,
  onCommit,
  onNote,
  onSearchAll,
}: Readonly<{
  rows: readonly AdvancedMapDatasetDraftRow[]
  /** Every UAT, filtered or not: „3.186”. */
  totalCount: number
  unit: string
  filters: GridFilters
  /** A row to scroll to and put the cursor in (the first value that is not a number). */
  jumpTo: string | null
  onJumped: () => void
  onCommit: (sirutaCode: string, text: string) => void
  onNote: (sirutaCode: string) => void
  /** Decision 6: turns „Doar completate” off and keeps the search, so a filled „Victoria” does not hide the empty one. */
  onSearchAll: () => void
}>) {
  const { locale } = useLingui().i18n
  const phone = useIsPhone()
  const listRef = useRef<HTMLDivElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)
  // The list's distance from the top of the page, for the window virtualizer: what is above it moves with the layout
  // (phone or not), when the list appears, and with the „Search … in all” line over it.
  const hasRows = rows.length > 0
  const searchingFilled = filters.filledOnly && (filters.query !== '' || filters.county !== '')
  useLayoutEffect(() => {
    if (!listRef.current) return
    const top = listRef.current.getBoundingClientRect().top + window.scrollY
    if (Math.abs(top - scrollMargin) > 1) setScrollMargin(top)
  }, [scrollMargin, phone, hasRows, searchingFilled])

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

  // Scroll to a row asked for, then put the cursor in its field.
  useLayoutEffect(() => {
    if (jumpTo === null) return
    const index = rows.findIndex((row) => row.sirutaCode === jumpTo)
    if (index < 0) {
      // Not on the list (filtered out): the jump is dropped, never left to fire later.
      onJumped()
      return
    }
    virtualizer.scrollToIndex(index, { align: 'center' })
    const handle = window.setTimeout(() => {
      fieldOf(jumpTo)?.focus()
      onJumped()
    }, 120)
    return () => window.clearTimeout(handle)
  }, [jumpTo, rows, virtualizer, onJumped])

  // The rows as of the last render, for a stable `focusRow`: a commit gives a new array, and a new callback would
  // redraw every row on the screen.
  const rowsRef = useRef(rows)
  useEffect(() => {
    rowsRef.current = rows
  }, [rows])
  const focusRow = useCallback(
    (index: number) => {
      const next = rowsRef.current[index]
      if (!next) return
      virtualizer.scrollToIndex(index)
      window.requestAnimationFrame(() => fieldOf(next.sirutaCode)?.focus())
    },
    [virtualizer],
  )

  const valueHead = unit ? t`Value (${unit})` : t`Value`
  const total = formatCount({ value: totalCount, locale })
  const { query } = filters
  const searchAll = query ? t`Search “${query}” in all ${total}` : t`Show all ${total}`

  const header = (
    <div className={cn('hidden h-9 items-center gap-x-3 border-b bg-background/95 px-4 text-xs text-muted-foreground backdrop-blur md:sticky md:top-[6.75rem] md:z-10 md:grid', DESKTOP_COLUMNS)}>
      <span>{t`UAT`}</span>
      <span>{t`County`}</span>
      <span className="pr-3 text-right">{valueHead}</span>
      <span>{t`Note`}</span>
      <span className="text-right">{t`SIRUTA`}</span>
    </div>
  )

  if (rows.length === 0) {
    return (
      <>
        {header}
        <div className="flex flex-col items-center gap-3 px-4 py-14 text-center text-sm">
          {filters.filledOnly ? (
            <>
              <p className="text-muted-foreground">{filters.query || filters.county ? t`No filled UAT matches.` : t`No UAT has a value yet.`}</p>
              <Button variant="outline" className="h-11 md:h-9" onClick={onSearchAll}>
                {searchAll}
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">{query ? t`No UAT matches “${query}”.` : t`No UAT matches.`}</p>
          )}
        </div>
      </>
    )
  }

  const shown = formatCount({ value: rows.length, locale })
  return (
    <>
      {header}
      {searchingFilled ? (
        // Decision 6: searching under „Doar completate” always offers the other rows, the search kept.
        <div className="flex min-h-11 items-center border-b px-3 text-sm md:px-4">
          <button type="button" onClick={onSearchAll} className="inline-flex min-h-11 items-center rounded-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8">
            {searchAll}
          </button>
        </div>
      ) : null}
      <div className="flex h-9 items-center justify-between border-b px-3 text-xs text-muted-foreground md:hidden">
        <span>{t`UAT`}</span>
        <span>{valueHead}</span>
      </div>
      <div ref={listRef} role="list" aria-label={t`Values by UAT`} className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const row = rows[item.index]
          return (
            <div
              key={row.sirutaCode}
              role="listitem"
              data-index={item.index}
              ref={virtualizer.measureElement}
              className="absolute inset-x-0 top-0"
              style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
            >
              <ValueRow row={row} index={item.index} onCommit={onCommit} onNote={onNote} onMove={focusRow} />
            </div>
          )
        })}
      </div>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground">{t`${shown} of ${total} UATs shown. Enter moves to the next row; Esc drops what you typed in the field.`}</p>
    </>
  )
}

/** What the note button shows of a note: a link's label (or address), a text without its Markdown marks. */
function noteText(note: AdvancedMapDatasetJsonItem): string {
  if (note.type === 'link') return note.value.label ?? note.value.url
  return (note.type === 'text' ? note.value.text : note.value.markdown).replace(/[*_`#>]/g, '')
}

const ValueRow = memo(function ValueRow({
  row,
  index,
  onCommit,
  onNote,
  onMove,
}: Readonly<{
  row: AdvancedMapDatasetDraftRow
  index: number
  onCommit: (sirutaCode: string, text: string) => void
  onNote: (sirutaCode: string) => void
  onMove: (index: number) => void
}>) {
  const { sirutaCode, name, countyName: county, valueNumber: value, valueJson: note } = row
  const [typed, setTyped] = useState<string | null>(null)
  const shown = typed ?? value
  // The value as committed: a field is not flagged while a number is being typed („-” on the way to „-5”).
  const invalid = isInvalidValue(value)
  // What the unmount below commits: a row scrolled out of the window (or filtered away) while typed in is removed with
  // no blur (Firefox, Safari), and its text must not be lost.
  const latest = useRef({ typed, value, onCommit })
  useLayoutEffect(() => {
    latest.current = { typed, value, onCommit }
  })
  useEffect(
    () => () => {
      const pending = latest.current
      if (pending.typed === null) return
      const tidy = tidyValue(pending.typed)
      if (tidy !== pending.value) pending.onCommit(sirutaCode, tidy)
    },
    [sirutaCode],
  )
  const errorId = `series-value-error-${sirutaCode}` // read by aria-describedby even where it is not shown (wide screens)
  const commit = () => {
    if (typed === null) return
    const tidy = tidyValue(typed)
    setTyped(null)
    if (tidy !== value) onCommit(sirutaCode, tidy)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
      onMove(event.shiftKey ? index - 1 : index + 1)
    } else if (event.key === 'Escape') {
      setTyped(null)
    }
  }
  const level = uatLevelLabel(row.levelName)
  const NoteIcon = note ? StickyNote : MessageSquarePlus

  return (
    <div className={cn('group grid grid-cols-[minmax(0,1fr)_7rem_2.75rem] items-center gap-x-2 border-b px-3 py-1.5 md:h-11 md:gap-x-3 md:px-4 md:py-0 md:hover:bg-muted/40', DESKTOP_COLUMNS, invalid && 'bg-status-blocked-bg/40')}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium md:font-normal">
          {name}
          {level ? <span className="ml-1.5 hidden text-xs text-muted-foreground md:inline">{level}</span> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground md:hidden">
          {level ? `${level} · ` : ''}
          {county} · <span className="tabular-nums">{sirutaCode}</span>
        </p>
        {invalid ? (
          <p id={errorId} className="text-xs text-status-blocked-fg md:hidden">
            {t`Not a number.`}
          </p>
        ) : null}
      </div>
      <span className="hidden truncate text-sm text-muted-foreground md:block">{county}</span>
      <div className="md:self-stretch md:bg-muted/50 md:transition-colors md:group-hover:bg-muted md:focus-within:bg-background">
        <Input
          data-value-siruta={sirutaCode}
          autoComplete="off"
          aria-label={t`Value for ${name}, ${county}`}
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
        onClick={() => onNote(sirutaCode)}
        aria-label={note ? t`Note for ${name}, ${county}` : t`Add a note for ${name}, ${county}`}
        title={note ? noteText(note) : t`Add a note`}
        className={cn(
          'inline-flex size-11 items-center justify-center gap-1.5 rounded-md text-muted-foreground/70 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-8 md:min-w-0 md:justify-start md:px-2',
          note ? 'text-foreground md:w-full' : 'md:w-8 md:justify-center md:px-0 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100',
        )}
      >
        <NoteIcon className="size-4 shrink-0" aria-hidden="true" />
        {note ? <span className="hidden truncate text-xs md:inline">{noteText(note)}</span> : null}
      </button>
      <span className="hidden text-right text-xs text-muted-foreground tabular-nums md:block">{sirutaCode}</span>
    </div>
  )
})
