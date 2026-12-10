import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import {
  activeFilterCount,
  billsCountText,
  daysBefore,
  INITIATOR_LABEL,
  INITIATORS,
  NO_FILTERS,
  periodText,
  SORT_LABEL,
  SORTS,
  STAGE_LABEL,
  STAGE_MEANING,
  STAGES,
  todayInRomania,
  type BillsPatch,
  type BillsQuestion,
  type BillStage,
} from './tab-proiecte.model'

/**
 * The bills list's controls in the front-door look: the search field, the filter groups (the same in the side rail
 * and in the sheet), the sheet, the chips. Built as the hubs' filter panels are (`ngos/registry/filter-parts.tsx`,
 * the procurement analytics panel): every control 44 px tall on a phone and 40 px from `sm`, a set value marked by
 * the primary border, lists of more than four options in one column, every change applied at once.
 */

type Change = (patch: BillsPatch) => void

/** A control's height: 44 px on a phone, 40 px from `sm`. */
export const TALL = 'min-h-11 sm:min-h-10'
// 16 px type on a phone, so the browser does not zoom into the field.
const FIELD = cn(TALL, 'w-full min-w-0 border bg-background px-2.5 text-base placeholder:text-muted-foreground/70 sm:text-sm')
const CELL = cn(TALL, 'border bg-background px-2.5 text-left text-sm transition-colors hover:bg-muted')
const ACTIVE = 'border-primary bg-primary/5 font-semibold'
const QUIET_LINK = 'text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'

/**
 * A stage as a coloured shape beside its plain name (never a tinted pill): a ring for a bill still in procedure,
 * the voting green for a law, the voting red for a rejection, grey for the two ways a bill stops without a vote.
 * The shape differs with the colour, and the name is always beside it.
 */
const MARK_CLASS: Readonly<Record<BillStage, string>> = {
  lucru: 'h-2.5 w-2.5 rounded-full border-2 border-primary',
  promulgat: 'h-2.5 w-2.5 rounded-full bg-parliament-commons',
  respins: 'h-2.5 w-2.5 rounded-[2px] bg-parliament-senate',
  retras: 'h-2.5 w-2.5 rounded-[2px] border-2 border-muted-foreground',
  clasat: 'h-0.5 w-2.5 bg-muted-foreground',
}

export function StageMark({ stage, className }: { readonly stage: BillStage; readonly className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block shrink-0', MARK_CLASS[stage], className)} />
}

// ─────────────────────────────────────────────────────────────── search ──

const SEARCH_DEBOUNCE_MS = 300

/**
 * The list's own search (title or number, answered by the bills read, not by the site search): it applies as the
 * reader types, 300 ms after the last key, as today's field does. The address wins when it changes from outside.
 */
export function SearchField({ value, onCommit, className }: { readonly value: string | undefined; readonly onCommit: (value: string | undefined) => void; readonly className?: string }) {
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)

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
      onCommit(next.length > 0 ? next : undefined)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft, committed, onCommit])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label="Caută proiecte de lege"
        placeholder="Caută titlu sau număr"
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
          aria-label="Șterge căutarea"
          className="absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── groups ──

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

// One ruled list, not six boxes: a row is 44 px on a phone and 40 px from `sm`; the one set carries the primary rule at its left.
const LIST_OPTION = cn(TALL, 'flex w-full items-center gap-2.5 border-l-2 border-l-transparent px-2.5 text-left text-sm transition-colors hover:bg-muted')
const LIST_OPTION_SET = 'border-l-primary bg-primary/5 font-semibold'

/** The five stages the API tells apart, one a row (more than four options), each with its mark. */
export function StageOptions({ question, onChange }: { readonly question: BillsQuestion; readonly onChange: Change }) {
  return (
    <div className="divide-y border">
      <button type="button" aria-pressed={question.stage === undefined} onClick={() => onChange({ stage: undefined })} className={cn(LIST_OPTION, question.stage === undefined && LIST_OPTION_SET)}>
        Toate stadiile
      </button>
      {STAGES.map((stage) => (
        <button key={stage} type="button" aria-pressed={question.stage === stage} title={`${STAGE_LABEL[stage]}: ${STAGE_MEANING[stage]}`} onClick={() => onChange({ stage })} className={cn(LIST_OPTION, question.stage === stage && LIST_OPTION_SET)}>
          <StageMark stage={stage} />
          {STAGE_LABEL[stage]}
        </button>
      ))}
    </div>
  )
}

/** Who filed the bill, as the API sorts them: the Government, or members of Parliament (citizens' initiatives with them). */
export function InitiatorOptions({ question, onChange, className }: { readonly question: BillsQuestion; readonly onChange: Change; readonly className?: string }) {
  return (
    <div className={cn('flex gap-1.5', className)}>
      <button type="button" aria-pressed={question.initiator === undefined} onClick={() => onChange({ initiator: undefined })} className={cn(CELL, 'flex-auto px-2 text-center', question.initiator === undefined && ACTIVE)}>
        Toți
      </button>
      {INITIATORS.map((initiator) => (
        <button
          key={initiator}
          type="button"
          aria-pressed={question.initiator === initiator}
          onClick={() => onChange({ initiator })}
          className={cn(CELL, 'flex-auto px-2 text-center', question.initiator === initiator && ACTIVE)}
        >
          {INITIATOR_LABEL[initiator]}
        </button>
      ))}
    </div>
  )
}

/**
 * The day of the last published step, between two days (today's filter), with three shortcuts that fill the two
 * fields. The shortcuts read today's date on the click, so the server and the browser render the same page.
 */
export function PeriodFields({ question, onChange }: { readonly question: BillsQuestion; readonly onChange: Change }) {
  const fromId = useId()
  const toId = useId()
  const shortcuts: readonly { readonly label: string; readonly range: () => { from: string; to: string } }[] = [
    { label: 'Ultimele 30 de zile', range: () => ({ from: daysBefore(todayInRomania(), 30), to: todayInRomania() }) },
    { label: 'Anul acesta', range: () => ({ from: `${todayInRomania().slice(0, 4)}-01-01`, to: `${todayInRomania().slice(0, 4)}-12-31` }) },
    {
      label: 'Anul trecut',
      range: () => {
        const year = String(Number(todayInRomania().slice(0, 4)) - 1)
        return { from: `${year}-01-01`, to: `${year}-12-31` }
      },
    },
  ]
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5">
        <label htmlFor={fromId} className="text-xs text-muted-foreground">
          De la
        </label>
        <input id={fromId} type="date" value={question.from ?? ''} max={question.to} onChange={(event) => onChange({ from: event.target.value || undefined })} className={cn(FIELD, 'dark:scheme-dark')} />
        <label htmlFor={toId} className="text-xs text-muted-foreground">
          Până la
        </label>
        <input id={toId} type="date" value={question.to ?? ''} min={question.from} onChange={(event) => onChange({ to: event.target.value || undefined })} className={cn(FIELD, 'dark:scheme-dark')} />
      </div>
      <div className="flex flex-wrap gap-x-4">
        {shortcuts.map((shortcut) => (
          <button key={shortcut.label} type="button" onClick={() => onChange(shortcut.range())} className={cn(TALL, QUIET_LINK, 'inline-flex items-center')}>
            {shortcut.label}
          </button>
        ))}
        {question.from || question.to ? (
          <button type="button" onClick={() => onChange({ from: undefined, to: undefined })} className={cn(TALL, QUIET_LINK, 'inline-flex items-center')}>
            Orice dată
          </button>
        ) : null}
      </div>
    </div>
  )
}

/** The order, as the platform's own picker: a list of four on a phone, a menu on a desktop. */
export function SortSelect({ question, onChange, className }: { readonly question: BillsQuestion; readonly onChange: Change; readonly className?: string }) {
  return (
    <select aria-label="Ordinea listei" value={question.sort} onChange={(event) => onChange({ sort: SORTS.find((sort) => sort === event.target.value) })} className={cn(FIELD, 'h-11 sm:h-10', className)}>
      {SORTS.map((sort) => (
        <option key={sort} value={sort}>
          {SORT_LABEL[sort]}
        </option>
      ))}
    </select>
  )
}

export type FilterGroupKey = 'stage' | 'initiator' | 'period' | 'sort'

/** The filter groups, in the side rail and in the sheet alike. `groups` names the ones a variant keeps elsewhere on the page. */
export function FilterGroups({ question, onChange, groups }: { readonly question: BillsQuestion; readonly onChange: Change; readonly groups: readonly FilterGroupKey[] }) {
  return (
    <div className="divide-y">
      {groups.includes('stage') ? (
        <Group title="Stadiu">
          <StageOptions question={question} onChange={onChange} />
        </Group>
      ) : null}
      {groups.includes('initiator') ? (
        <Group title="Inițiator">
          <InitiatorOptions question={question} onChange={onChange} />
        </Group>
      ) : null}
      {groups.includes('period') ? (
        <Group title="Ultima etapă" note="Ziua ultimei etape publicate pentru fiecare proiect.">
          <PeriodFields question={question} onChange={onChange} />
        </Group>
      ) : null}
      {groups.includes('sort') ? (
        <Group title="Ordine">
          <SortSelect question={question} onChange={onChange} />
        </Group>
      ) : null}
    </div>
  )
}

// ──────────────────────────────────────────────────────────────── sheet ──

/** The button that opens the sheet, with the number of filters set. */
export function FiltersButton({ count, onClick, className }: { readonly count: number; readonly onClick: () => void; readonly className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn(TALL, 'inline-flex shrink-0 items-center gap-2 border bg-background px-3 text-sm font-medium hover:bg-muted', count > 0 && 'border-primary', className)}>
      <SlidersHorizontal aria-hidden="true" className="size-4" />
      Filtre
      {count > 0 ? (
        <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">
          {count}
          <span className="sr-only"> active</span>
        </span>
      ) : null}
    </button>
  )
}

/**
 * Every filter in one panel: from the bottom on a phone, from the right on a wide screen. A change applies at once
 * (the address is the state); the closing button says how many bills the list now has.
 */
export function FiltersSheet({
  open,
  onOpenChange,
  question,
  onChange,
  groups,
  total,
  estimated,
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly question: BillsQuestion
  readonly onChange: Change
  readonly groups: readonly FilterGroupKey[]
  /** The list's count for the filters as they stand; `undefined` while it is read. */
  readonly total: number | undefined
  readonly estimated: boolean | undefined
}) {
  const phone = useIsMobile()
  const count = activeFilterCount(question)
  const none = count === 0 && !question.q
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
          <SheetTitle className="text-base font-semibold">Filtre</SheetTitle>
          {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <FilterGroups question={question} onChange={onChange} groups={groups} />
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t px-4 py-3">
          <button type="button" onClick={() => onChange(NO_FILTERS)} disabled={none} className={cn(TALL, 'border px-3 text-sm hover:bg-muted disabled:opacity-40')}>
            Șterge tot
          </button>
          <button type="button" onClick={() => onOpenChange(false)} className={cn(TALL, 'bg-primary px-3 text-sm font-medium tabular-nums text-primary-foreground hover:bg-primary/90')}>
            {total !== undefined ? `Arată ${billsCountText(total, estimated)}` : 'Arată'}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ──────────────────────────────────────────────────────────────── chips ──

export type ChipKey = 'stage' | 'initiator' | 'period' | 'q'

function Chip({ name, onClear, children }: { readonly name: string; readonly onClear: () => void; readonly children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center border border-primary/50 bg-primary/5 pl-2.5 text-sm">
      <span className="flex min-w-0 items-center gap-2 truncate font-medium">{children}</span>
      <button type="button" onClick={onClear} aria-label={`Scoate filtrul ${name}`} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:size-9">
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  )
}

/**
 * What narrows the list, each with its own ✕, said where a closed sheet would otherwise hide it. `show` names the
 * filters a variant does not already show as a pressed control on the page. Nothing is drawn with no filter set.
 */
export function ActiveChips({ question, onChange, show, className }: { readonly question: BillsQuestion; readonly onChange: Change; readonly show: readonly ChipKey[]; readonly className?: string }) {
  const period = periodText(question.from, question.to)
  const chips: ReactNode[] = []
  if (show.includes('stage') && question.stage) {
    chips.push(
      <Chip key="stage" name={STAGE_LABEL[question.stage]} onClear={() => onChange({ stage: undefined })}>
        <StageMark stage={question.stage} />
        {STAGE_LABEL[question.stage]}
      </Chip>,
    )
  }
  if (show.includes('initiator') && question.initiator) {
    chips.push(
      <Chip key="initiator" name={INITIATOR_LABEL[question.initiator]} onClear={() => onChange({ initiator: undefined })}>
        {INITIATOR_LABEL[question.initiator]}
      </Chip>,
    )
  }
  if (show.includes('period') && period) {
    chips.push(
      <Chip key="period" name={`ultima etapă ${period}`} onClear={() => onChange({ from: undefined, to: undefined })}>
        Ultima etapă: {period}
      </Chip>,
    )
  }
  if (show.includes('q') && question.q) {
    chips.push(
      <Chip key="q" name={`conține ${question.q}`} onClear={() => onChange({ q: undefined })}>
        Conține: {question.q}
      </Chip>,
    )
  }
  if (chips.length === 0) return null
  return (
    <div role="status" className={cn('flex flex-wrap items-center gap-2', className)}>
      {chips}
      {chips.length > 1 ? (
        <button type="button" onClick={() => onChange(NO_FILTERS)} className={cn(TALL, QUIET_LINK, 'inline-flex items-center sm:min-h-9')}>
          Șterge filtrele
        </button>
      ) : null}
    </div>
  )
}
