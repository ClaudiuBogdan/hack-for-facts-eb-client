import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { INITIATOR_LABEL, SORT_LABEL } from '../lib/bills-list-labels'
import {
  BILL_INITIATORS,
  BILL_SORTS,
  daysBefore,
  hasAnyFilter,
  NO_FILTERS,
  sheetFilterCount,
  todayInRomania,
  type BillsPatch,
  type BillsQuestion,
} from '../lib/bills-list-question'
import { useBillsCountFormat } from './bills-stages-format'

/**
 * The bills list's controls in the front-door look: the search field, the "Filtre" button and its sheet (initiator,
 * the day of the last step, the order), and the chips that say what the sheet holds. Every control is 44 px tall on a
 * phone and 40 px from `sm`; fields use 16 px type on a phone; every change applies at once.
 */

type Change = (patch: BillsPatch) => void

/** A control's height: 44 px on a phone, 40 px from `sm`. */
export const BILLS_TALL = 'min-h-11 sm:min-h-10'
const FIELD = cn(BILLS_TALL, 'w-full min-w-0 border bg-background px-2.5 text-base placeholder:text-muted-foreground/70 sm:text-sm')
const CELL = cn(BILLS_TALL, 'border bg-background px-2.5 text-left text-sm transition-colors hover:bg-muted')
const ACTIVE = 'border-primary bg-primary/5 font-semibold'
const QUIET_LINK = 'text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'

const SEARCH_DEBOUNCE_MS = 300

/**
 * The list's own search (title or number, "PL 785/2026" included): it applies 300 ms after the last key. The address
 * wins when it changes from outside (a chip, "Șterge căutarea și filtrele").
 */
export function BillsSearchField({ value, onCommit, className }: { readonly value: string | undefined; readonly onCommit: (value: string | undefined) => void; readonly className?: string }) {
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)
  // The latest handler, so a parent's render does not restart the wait.
  const commit = useRef(onCommit)
  commit.current = onCommit

  useEffect(() => {
    if (committed !== lastCommitted.current) {
      lastCommitted.current = committed
      setDraft(committed)
    }
  }, [committed])

  useEffect(() => {
    const next = draft.trim()
    if (next === committed) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      commit.current(next.length > 0 ? next : undefined)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft, committed])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id="bills-q"
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label={t`Caută proiecte de lege`}
        placeholder={t`Caută titlu sau număr (ex. PL 785/2026)`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className={cn(FIELD, 'h-11 pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden')}
      />
      {draft ? (
        <button
          type="button"
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            onCommit(undefined)
          }}
          aria-label={t`Șterge căutarea`}
          className="absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

function Group({ title, note, children }: { readonly title: string; readonly note?: ReactNode; readonly children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="py-4 first:pt-0 last:pb-0">
      <h3 id={id} className={HUB_CAPTION_CLASS}>
        {title}
      </h3>
      {note ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{note}</p> : null}
      <div className="mt-2.5">{children}</div>
    </section>
  )
}

/** Who initiated the bill, as the API sorts them (our classification): the Government, or members of Parliament. */
function InitiatorOptions({ question, onChange }: { readonly question: BillsQuestion; readonly onChange: Change }) {
  const { i18n } = useLingui()
  return (
    <div className="flex gap-1.5">
      <button type="button" aria-pressed={question.initiator === undefined} onClick={() => onChange({ initiator: undefined })} className={cn(CELL, 'flex-auto px-2 text-center', question.initiator === undefined && ACTIVE)}>
        {t`Toți`}
      </button>
      {BILL_INITIATORS.map((initiator) => (
        <button
          key={initiator}
          type="button"
          aria-pressed={question.initiator === initiator}
          onClick={() => onChange({ initiator })}
          className={cn(CELL, 'flex-auto px-2 text-center', question.initiator === initiator && ACTIVE)}
        >
          {i18n._(INITIATOR_LABEL[initiator])}
        </button>
      ))}
    </div>
  )
}

/**
 * The day of the last published step, between two days, with three shortcuts that fill both fields. The shortcuts
 * read today's date on the click, so the server and the browser render the same page.
 */
function PeriodFields({ question, onChange }: { readonly question: BillsQuestion; readonly onChange: Change }) {
  const fromId = useId()
  const toId = useId()
  const year = (offset: number) => String(Number(todayInRomania().slice(0, 4)) - offset)
  const shortcuts: readonly { readonly label: string; readonly range: () => { from: string; to: string } }[] = [
    { label: t`Ultimele 30 de zile`, range: () => ({ from: daysBefore(todayInRomania(), 30), to: todayInRomania() }) },
    { label: t`Anul acesta`, range: () => ({ from: `${year(0)}-01-01`, to: `${year(0)}-12-31` }) },
    { label: t`Anul trecut`, range: () => ({ from: `${year(1)}-01-01`, to: `${year(1)}-12-31` }) },
  ]
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5">
        <label htmlFor={fromId} className="text-xs text-muted-foreground">
          {t`De la`}
        </label>
        <input id={fromId} type="date" value={question.from ?? ''} max={question.to} onChange={(event) => onChange({ from: event.target.value || undefined })} className={cn(FIELD, 'dark:scheme-dark')} />
        <label htmlFor={toId} className="text-xs text-muted-foreground">
          {t`Până la`}
        </label>
        <input id={toId} type="date" value={question.to ?? ''} min={question.from} onChange={(event) => onChange({ to: event.target.value || undefined })} className={cn(FIELD, 'dark:scheme-dark')} />
      </div>
      <div className="flex flex-wrap gap-x-4">
        {shortcuts.map((shortcut) => (
          <button key={shortcut.label} type="button" onClick={() => onChange(shortcut.range())} className={cn(BILLS_TALL, QUIET_LINK, 'inline-flex items-center')}>
            {shortcut.label}
          </button>
        ))}
        {question.from || question.to ? (
          <button type="button" onClick={() => onChange({ from: undefined, to: undefined })} className={cn(BILLS_TALL, QUIET_LINK, 'inline-flex items-center')}>
            {t`Orice dată`}
          </button>
        ) : null}
      </div>
    </div>
  )
}

/** The order, as the platform's own picker. */
function SortSelect({ question, onChange }: { readonly question: BillsQuestion; readonly onChange: Change }) {
  const { i18n } = useLingui()
  return (
    <select aria-label={t`Ordinea listei`} value={question.sort} onChange={(event) => onChange({ sort: BILL_SORTS.find((sort) => sort === event.target.value) })} className={cn(FIELD, 'h-11 sm:h-10')}>
      {BILL_SORTS.map((sort) => (
        <option key={sort} value={sort}>
          {i18n._(SORT_LABEL[sort])}
        </option>
      ))}
    </select>
  )
}

/** The button that opens the sheet, with the number of filters it holds. */
export function BillsFiltersButton({ count, onClick, className }: { readonly count: number; readonly onClick: () => void; readonly className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn(BILLS_TALL, 'inline-flex shrink-0 items-center gap-2 border bg-background px-3 text-sm font-medium hover:bg-muted', count > 0 && 'border-primary', className)}>
      <SlidersHorizontal aria-hidden="true" className="size-4" />
      {t`Filtre`}
      {count > 0 ? (
        <>
          <span aria-hidden="true" className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">
            {count}
          </span>
          <span className="sr-only">{plural(count, { one: '# filtru activ', few: '# filtre active', other: '# de filtre active' })}</span>
        </>
      ) : null}
    </button>
  )
}

/**
 * The filters the tiles do not hold, in one panel: from the bottom on a phone, from the right on a wide screen. A
 * change applies at once; the closing button says how many bills the list now has.
 */
export function BillsFiltersSheet({
  open,
  onOpenChange,
  question,
  onChange,
  total,
  estimated,
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly question: BillsQuestion
  readonly onChange: Change
  /** The list's count for the filters as they stand; `undefined` while it is read. */
  readonly total: number | undefined
  readonly estimated: boolean
}) {
  const { billsCountText } = useBillsCountFormat()
  const phone = useIsMobile()
  const count = sheetFilterCount(question)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={phone ? 'bottom' : 'right'}
        onOverlayClick={() => onOpenChange(false)}
        onOpenAutoFocus={(event) => event.preventDefault()}
        aria-describedby={undefined}
        closeClassName="right-2 top-1 flex size-11 items-center justify-center focus:ring-0 focus:ring-offset-0 focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=open]:bg-transparent sm:top-1.5 sm:size-10"
        className={cn('flex flex-col gap-0 p-0', phone ? 'max-h-[90vh] rounded-t-2xl' : 'w-full sm:max-w-sm')}
      >
        <div className="flex items-baseline gap-2 border-b px-4 py-3">
          <SheetTitle className="text-base font-semibold">{t`Filtre`}</SheetTitle>
          {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
        </div>
        <div className="min-h-0 flex-1 divide-y overflow-y-auto px-4 py-4">
          <Group title={t`Inițiator`} note={t`Clasificarea noastră, nu un câmp publicat de Parlament: după felul inițiativei sau după lista inițiatorilor.`}>
            <InitiatorOptions question={question} onChange={onChange} />
          </Group>
          <Group title={t`Ultima etapă`} note={t`Ziua ultimei etape publicate pentru fiecare proiect.`}>
            <PeriodFields question={question} onChange={onChange} />
          </Group>
          <Group title={t`Ordine`}>
            <SortSelect question={question} onChange={onChange} />
          </Group>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t px-4 py-3">
          <button type="button" onClick={() => onChange(NO_FILTERS)} disabled={!hasAnyFilter(question)} className={cn(BILLS_TALL, 'border px-3 text-sm hover:bg-muted disabled:opacity-40')}>
            {t`Șterge tot`}
          </button>
          <button type="button" onClick={() => onOpenChange(false)} className={cn(BILLS_TALL, 'bg-primary px-3 text-sm font-medium tabular-nums text-primary-foreground hover:bg-primary/90')}>
            {total !== undefined ? t`Arată ${billsCountText(total, estimated)}` : t`Arată`}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Chip({ name, onClear, children }: { readonly name: string; readonly onClear: () => void; readonly children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center border border-primary/50 bg-primary/5 pl-2.5 text-sm">
      <span className="flex min-w-0 items-center gap-2 truncate font-medium">{children}</span>
      <button type="button" onClick={onClear} aria-label={t`Scoate filtrul ${name}`} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:size-9">
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  )
}

/**
 * What the closed sheet holds, each with its own ✕: the initiator and the period (the stage is the pressed tile, the
 * words are in the field). Nothing is drawn with neither set.
 */
export function BillsActiveChips({ question, onChange, className }: { readonly question: BillsQuestion; readonly onChange: Change; readonly className?: string }) {
  const { i18n } = useLingui()
  const { shortDay } = useBillsCountFormat()
  const chips: ReactNode[] = []
  if (question.initiator) {
    const name = i18n._(INITIATOR_LABEL[question.initiator])
    chips.push(
      <Chip key="initiator" name={name} onClear={() => onChange({ initiator: undefined })}>
        {t`Inițiator: ${name}`}
      </Chip>,
    )
  }
  if (question.from || question.to) {
    const from = question.from ? shortDay(question.from) : undefined
    const to = question.to ? shortDay(question.to) : undefined
    const period = from && to ? (from === to ? from : `${from} – ${to}`) : from ? t`din ${from}` : t`până la ${to ?? ''}`
    chips.push(
      <Chip key="period" name={t`ultima etapă ${period}`} onClear={() => onChange({ from: undefined, to: undefined })}>
        {t`Ultima etapă: ${period}`}
      </Chip>,
    )
  }
  if (chips.length === 0) return null
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} data-bills-chips>
      {chips}
      {chips.length > 1 ? (
        <button type="button" onClick={() => onChange({ initiator: undefined, from: undefined, to: undefined })} className={cn(BILLS_TALL, QUIET_LINK, 'inline-flex items-center sm:min-h-9')}>
          {t`Șterge filtrele`}
        </button>
      ) : null}
    </div>
  )
}
