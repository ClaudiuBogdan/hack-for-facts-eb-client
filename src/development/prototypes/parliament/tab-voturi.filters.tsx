import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, Search, SlidersHorizontal, X } from 'lucide-react'
import { CELL, FIELD, Notice, SHEET_CLOSE, TALL } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useParliamentGroupCohesion, useParliamentVoteKindCounts } from '@/features/parliament/hooks/use-parliament-data'
import { cohesionWindow } from '@/features/parliament/lib/group-roster'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { readVoteKinds, VOTE_KIND_LABELS, VOTE_KIND_ORDER, VOTE_SORT_LABELS, VOTE_SORT_ORDER } from '@/features/parliament/lib/votes-filter-state'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useWindowSize } from '@/hooks/useWindowSize'
import { cn } from '@/lib/utils'
import type { ParliamentVotesSearch } from '@/schemas/parliament'
import { MEMBER_VOTE_CHOICES, type VoteSort } from '@/schemas/parliament-search'
import { activeFilters, CHOICE_LABELS, EVERY_FILTER_CLEARED, sortOf, type VotesChamber, type VotesPatch } from './tab-voturi.state'

/**
 * The votes list's controls in the front-door language: the title search, the chamber as a row of buttons, the
 * filters panel's fields (drawn in a sheet, or as a rail beside the list), and the filters in force as removable
 * entries. Every control applies at once: the address is the list. Every control is 40 px tall, 44 on a phone.
 */

type Change = (changes: VotesPatch) => void

// ── the title search ────────────────────────────────────────────────────────

const SEARCH_DEBOUNCE_MS = 300

/** Today's search (title or division number, applied 300 ms after the last key), in the hubs' field. */
export function VotesSearchField({ value, onCommit, placeholder = 'Titlu sau număr…', className }: { readonly value: string | undefined; readonly onCommit: (value: string | undefined) => void; readonly placeholder?: string; readonly className?: string }) {
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)
  // The latest `onCommit`, for the timer: it is a new function on every render and must not restart the wait.
  const commit = useRef(onCommit)
  useEffect(() => {
    commit.current = onCommit
  })

  // A change made elsewhere (an entry removed, „Șterge filtrele", a shared link) comes back into the field.
  useEffect(() => {
    if (committed !== lastCommitted.current) {
      lastCommitted.current = committed
      setDraft(committed)
    }
  }, [committed])

  useEffect(() => {
    const next = draft.trim()
    if (next === lastCommitted.current) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      commit.current(next.length > 0 ? next : undefined)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label="Caută după titlu sau număr divizare"
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className={cn(FIELD, 'h-11 pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden')}
        data-votes-search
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

// ── the chamber, on the page ────────────────────────────────────────────────

const CHAMBER_CHOICES: ReadonlyArray<{ readonly value: VotesChamber | undefined; readonly short: string; readonly full: string }> = [
  { value: undefined, short: 'Toate', full: 'Toate camerele' },
  { value: 'camera', short: 'Camera', full: 'Camera Deputaților' },
  { value: 'senat', short: 'Senat', full: 'Senat' },
  { value: 'comun', short: 'Reunite', full: 'Camerele reunite' },
]

/** The chamber as four joined buttons: the one facet a reader changes most, one tap away. Short names on a phone. */
export function ChamberSegments({ search, change, className }: { readonly search: ParliamentVotesSearch; readonly change: Change; readonly className?: string }) {
  const current = search.chamber === 'all' ? undefined : search.chamber
  return (
    <div role="group" aria-label="Camera" className={cn('flex', className)} data-votes-chamber>
      {CHAMBER_CHOICES.map((choice) => {
        const pressed = choice.value === current
        return (
          <button
            key={choice.short}
            type="button"
            aria-pressed={pressed}
            aria-label={choice.full}
            onClick={() => change({ chamber: choice.value })}
            className={cn(TALL, '-ml-px flex-1 whitespace-nowrap border px-3 text-sm transition-colors first:ml-0 sm:flex-none', pressed ? 'relative border-foreground bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted')}
          >
            <span className="sm:hidden">{choice.short}</span>
            <span className="hidden sm:inline">{choice.full}</span>
          </button>
        )
      })}
    </div>
  )
}

// ── the panel's fields ──────────────────────────────────────────────────────

function FieldGroup({ title, note, noteLabel, children }: { readonly title: string; readonly note?: ReactNode; readonly noteLabel?: string; readonly children: ReactNode }) {
  return (
    <section className="py-4 first:pt-0 last:pb-0">
      <div className="flex min-h-6 items-center gap-1">
        <MonoLabel className="block text-muted-foreground">{title}</MonoLabel>
        {note ? <HubInfoNote label={noteLabel ?? `Despre „${title}"`}>{note}</HubInfoNote> : null}
      </div>
      <div className="mt-2 space-y-1.5">{children}</div>
    </section>
  )
}

/** A value of a list, pressed or not: one weight either way and a check when pressed, so a pick moves nothing. */
function Toggle({ pressed, disabled = false, onClick, count, children }: { readonly pressed: boolean; readonly disabled?: boolean; readonly onClick: () => void; readonly count?: string | undefined; readonly children: ReactNode }) {
  return (
    <button type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick} className={cn(CELL, 'flex w-full items-center justify-between gap-2 text-left leading-tight disabled:text-muted-foreground disabled:hover:bg-background', pressed && 'border-primary bg-primary/5')}>
      <span className="min-w-0">{children}</span>
      <span className="flex shrink-0 items-center gap-2">
        {/* A real space before the count: without it a screen reader hears „Proiecte de lege5.376". */}
        {count !== undefined ? <span className="text-xs tabular-nums text-muted-foreground"> {count}</span> : null}
        <Check className={cn('size-3.5 text-primary', !pressed && 'invisible')} aria-hidden="true" />
      </span>
    </button>
  )
}

const PANEL_CHAMBERS: ReadonlyArray<{ readonly value: VotesChamber | undefined; readonly label: string }> = [
  { value: undefined, label: 'Toate camerele' },
  { value: 'camera', label: 'Camera Deputaților' },
  { value: 'senat', label: 'Senat' },
  { value: 'comun', label: 'Camerele reunite (ședințe comune)' },
]

/** The server caps a count at 10,000; the kinds' read keeps the number only, so the cap itself is read as „over". */
const COUNT_CAP = 10_000

function KindField({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const chamber = search.chamber === 'all' ? undefined : search.chamber
  const counts = useParliamentVoteKindCounts(chamber ?? 'all')
  const kinds = readVoteKinds(search)
  return (
    <FieldGroup
      title="Tipul votului"
      note={<p>„Proiecte de lege" urmează legătura votului către un proiect. Celelalte categorii sunt deduse din titlul votului, care nu este standardizat. Numerele sunt ale camerei alese, fără celelalte filtre.</p>}
    >
      <div className="space-y-1">
        {VOTE_KIND_ORDER.map((kind) => {
          const count = counts.data?.[kind]
          const pressed = kinds.includes(kind)
          return (
            <Toggle
              key={kind}
              pressed={pressed}
              // A kind this chamber never uses stays in the list with its zero, not pressable: a missing option would read as a fault.
              disabled={count === 0 && !pressed}
              count={count === undefined ? undefined : formatParliamentTotal(count, count >= COUNT_CAP)}
              onClick={() => {
                const next = pressed ? kinds.filter((entry) => entry !== kind) : [...kinds, kind]
                change({ tipVot: next.length > 0 ? next : undefined })
              }}
            >
              {VOTE_KIND_LABELS[kind]}
            </Toggle>
          )
        })}
      </div>
    </FieldGroup>
  )
}

/**
 * The groups a position can be asked of, in the votes' own spelling: from the cohesion read of the last six
 * months, as today's panel takes them (the group directory spells some of them differently, and the filter
 * matches the votes' spelling). Read only when the panel is in sight.
 */
function GroupField({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const [term, setTerm] = useState('')
  const window = useMemo(() => cohesionWindow(new Date()), [])
  const chamber = search.chamber === 'all' ? undefined : search.chamber
  // The read is per chamber: with every chamber listed, the three vocabularies are joined. Three hooks, always
  // called; for one chamber they share a key and the read is made once.
  const first = useParliamentGroupCohesion(chamber ?? 'camera', window)
  const second = useParliamentGroupCohesion(chamber ?? 'senat', window)
  const third = useParliamentGroupCohesion(chamber ?? 'comun', window)
  const names = useMemo(() => [...new Set([first.data, second.data, third.data].flatMap((rows) => rows?.map((row) => row.groupName) ?? []))].sort((left, right) => left.localeCompare(right, 'ro')), [first.data, second.data, third.data])
  const loading = first.isLoading || second.isLoading || third.isLoading
  const failed = names.length === 0 && (first.isError || second.isError || third.isError)
  const key = term.trim().toLocaleLowerCase('ro')
  // The group in force is listed even before the names arrive, so it can always be taken off.
  const all = search.grupVot && !names.includes(search.grupVot) ? [search.grupVot, ...names] : names
  const shown = key ? all.filter((name) => name.toLocaleLowerCase('ro').includes(key)) : all
  return (
    <FieldGroup
      title="Poziția unui grup"
      note={
        <>
          <p>Doar grupul: toate voturile la care grupul a participat. Cu o variantă aleasă: doar voturile în care majoritatea grupului a ales-o. Un vot în care grupul s-a împărțit egal nu apare.</p>
          <p>Cu toate camerele, poziția unui grup se caută într-o perioadă: la alegerea grupului, o perioadă goală se completează cu ultimele 12 luni.</p>
        </>
      }
    >
      {/* There from the start, so the list does not move when the names arrive. */}
      <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Caută un grup" aria-label="Caută în grupuri" className={FIELD} />
      <div className="h-52 space-y-1 overflow-y-auto border-y border-border/70 py-1" data-votes-groups>
        {shown.map((name) => {
          const pressed = search.grupVot === name
          return (
            <Toggle key={name} pressed={pressed} onClick={() => change(pressed ? { grupVot: undefined, alegere: undefined } : { grupVot: name })}>
              {name}
            </Toggle>
          )
        })}
        {shown.length > 0 ? null : loading ? (
          <Notice kind="loading">Se încarcă grupurile…</Notice>
        ) : failed ? (
          <Notice
            kind="failed"
            onRetry={() => {
              void first.refetch()
              void second.refetch()
              void third.refetch()
            }}
          >
            Grupurile nu au putut fi încărcate.
          </Notice>
        ) : (
          <Notice kind="empty">{key ? `Nimic pentru „${term.trim()}".` : 'Niciun grup cu voturi în ultimele șase luni.'}</Notice>
        )}
      </div>
      <p className="pt-1.5 text-xs text-muted-foreground">Majoritatea grupului a votat</p>
      <div className="grid grid-cols-2 gap-1">
        {MEMBER_VOTE_CHOICES.map((choice) => {
          const pressed = search.alegere === choice
          return (
            <Toggle key={choice} pressed={pressed} disabled={!search.grupVot} onClick={() => change({ alegere: pressed ? undefined : choice })}>
              {CHOICE_LABELS[choice]}
            </Toggle>
          )
        })}
      </div>
    </FieldGroup>
  )
}

export type FilterFieldsShow = {
  /** Off where the chamber is a row of buttons on the page. */
  readonly chamber: boolean
  /** Off where the page has its own period control. */
  readonly period: boolean
  /** One column of fields (a rail), or the period's two dates side by side (a sheet). */
  readonly narrow: boolean
}

/** Every filter the list takes, as the panel's fields. Each applies at once; a pick moves nothing above it. */
export function VotesFilterFields({ search, change, show }: { readonly search: ParliamentVotesSearch; readonly change: Change; readonly show: FilterFieldsShow }) {
  const chamber = search.chamber === 'all' ? undefined : search.chamber
  return (
    <div className="divide-y divide-border/70">
      {show.chamber ? (
        <FieldGroup title="Camera">
          <div className="space-y-1">
            {PANEL_CHAMBERS.map((choice) => (
              <Toggle key={choice.label} pressed={choice.value === chamber} onClick={() => change({ chamber: choice.value })}>
                {choice.label}
              </Toggle>
            ))}
          </div>
        </FieldGroup>
      ) : null}
      <KindField search={search} change={change} />
      <FieldGroup title="Rezultat" note={<p>Compară voturile „pentru" cu cele „împotrivă" de la acel vot. Nu spune dacă un proiect a fost adoptat: votul poate fi pe un raport de respingere sau pe un amendament.</p>}>
        <div className="space-y-1">
          <Toggle pressed={search.outcome === 'adoptat'} onClick={() => change({ outcome: search.outcome === 'adoptat' ? undefined : 'adoptat' })}>
            Majoritate pentru
          </Toggle>
          <Toggle pressed={search.outcome === 'respins'} onClick={() => change({ outcome: search.outcome === 'respins' ? undefined : 'respins' })}>
            Majoritate împotrivă
          </Toggle>
        </div>
      </FieldGroup>
      {show.period ? (
        <FieldGroup title="Perioadă">
          <div className={cn('grid gap-2', show.narrow ? 'grid-cols-1' : 'grid-cols-2')}>
            <label className="block text-xs text-muted-foreground">
              De la
              <input type="date" value={search.from ?? ''} max={search.to} onChange={(event) => change({ from: event.target.value || undefined })} className={cn(FIELD, 'mt-1 text-foreground dark:scheme-dark')} />
            </label>
            <label className="block text-xs text-muted-foreground">
              Până la
              <input type="date" value={search.to ?? ''} min={search.from} onChange={(event) => change({ to: event.target.value || undefined })} className={cn(FIELD, 'mt-1 text-foreground dark:scheme-dark')} />
            </label>
          </div>
        </FieldGroup>
      ) : null}
      <GroupField search={search} change={change} />
      <FieldGroup title="Ordine">
        <select value={sortOf(search)} onChange={(event) => change({ ordine: event.target.value === VOTE_SORT_ORDER[0] ? undefined : (event.target.value as VoteSort) })} aria-label="Ordonează voturile" className={cn(FIELD, 'text-foreground')}>
          {VOTE_SORT_ORDER.map((option) => (
            <option key={option} value={option}>
              {VOTE_SORT_LABELS[option]}
            </option>
          ))}
        </select>
      </FieldGroup>
    </div>
  )
}

// ── the panel as a sheet ────────────────────────────────────────────────────

/** How many of the panel's own fields are narrowing the list: the number on the button that opens it. */
export function panelFilterCount(search: ParliamentVotesSearch, show: Pick<FilterFieldsShow, 'chamber' | 'period'>): number {
  return activeFilters(search, { q: true, chamber: !show.chamber, period: !show.period }).filter((entry) => !entry.key.startsWith('kind-')).length + (readVoteKinds(search).length > 0 ? 1 : 0)
}

/** Opens the panel. `compact`: on a phone the icon alone, so the search beside it keeps its room. */
export function FilterButton({ count, onClick, compact = false, className }: { readonly count: number; readonly onClick: () => void; readonly compact?: boolean; readonly className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={count > 0 ? `Filtre, ${String(count)} active` : 'Filtre'} className={cn('inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted', className)} data-votes-filter-button>
      <SlidersHorizontal aria-hidden="true" className="size-4" />
      <span className={cn(compact && 'sr-only sm:not-sr-only')}>Filtre</span>
      {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
    </button>
  )
}

/**
 * The panel in a sheet: from the right on a wide screen, from the bottom on a phone. Its fields are drawn only
 * while it is open, so the kinds' counts and the groups' names are read on opening, not with the page.
 */
export function VotesFilterSheet({
  open,
  onOpenChange,
  search,
  change,
  show,
  total,
  totalEstimated,
  count: countOverride,
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly search: ParliamentVotesSearch
  readonly change: Change
  readonly show: Pick<FilterFieldsShow, 'chamber' | 'period'>
  readonly total: number | undefined
  readonly totalEstimated: boolean
  /** The number beside the title, when it is not the count of every field shown (a day chosen on the page). */
  readonly count?: number
}) {
  const { width } = useWindowSize()
  const phone = width > 0 && width < 640
  const count = countOverride ?? panelFilterCount(search, show)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={phone ? 'bottom' : 'right'} onOverlayClick={() => onOpenChange(false)} onOpenAutoFocus={(event) => event.preventDefault()} closeClassName={SHEET_CLOSE} aria-describedby={undefined} className={cn('flex flex-col gap-0 p-0', phone ? 'max-h-[90vh] rounded-t-2xl' : 'w-full sm:max-w-sm')}>
        <div className="flex items-baseline gap-2 border-b px-4 py-3">
          <SheetTitle className="text-base font-semibold">Filtre</SheetTitle>
          {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" data-votes-panel>
          <VotesFilterFields search={search} change={change} show={{ ...show, narrow: false }} />
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t px-4 py-3">
          <button type="button" onClick={() => change({ ...EVERY_FILTER_CLEARED, q: search.q, ...(show.chamber ? {} : { chamber: search.chamber === 'all' ? undefined : search.chamber }), ...(show.period ? {} : { from: search.from, to: search.to }) })} disabled={count === 0} className={cn(TALL, 'border px-3 text-sm hover:bg-muted disabled:opacity-40')}>
            Șterge tot
          </button>
          <button type="button" onClick={() => onOpenChange(false)} className={cn(TALL, 'bg-primary px-3 text-sm font-medium tabular-nums text-primary-foreground hover:bg-primary/90')}>
            {total === undefined ? 'Arată voturile' : `Arată ${formatParliamentTotal(total, totalEstimated)} ${countedNoun(total, 'vot', 'voturi')}`}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ── the filters in force ────────────────────────────────────────────────────

/**
 * What narrows the list, one removable entry each, under the controls (so nothing above a control moves when one
 * appears), with the rule of a group's position restated where the reader lands.
 */
export function ActiveFilters({ search, change, skip, className }: { readonly search: ParliamentVotesSearch; readonly change: Change; readonly skip?: { readonly chamber?: boolean; readonly q?: boolean; readonly period?: boolean }; readonly className?: string }) {
  const entries = activeFilters(search, skip)
  if (entries.length === 0) return null
  return (
    <div className={cn('space-y-2', className)} data-votes-active>
      <ul className="flex flex-wrap items-center gap-2">
        {entries.map((entry) => (
          <li key={entry.key} className="inline-flex max-w-full items-center border border-primary/50 bg-primary/5 pl-2.5 text-sm">
            <span className="min-w-0 truncate">{entry.label}</span>
            <button type="button" onClick={() => change(entry.clear)} aria-label={`Scoate filtrul ${entry.label}`} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:size-9">
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </li>
        ))}
        {entries.length > 1 ? (
          <li>
            <button type="button" onClick={() => change(Object.fromEntries(entries.flatMap((entry) => Object.keys(entry.clear)).map((key) => [key, undefined])) as VotesPatch)} className="inline-flex min-h-11 items-center px-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-9">
              Șterge filtrele
            </button>
          </li>
        ) : null}
      </ul>
      <GroupRule search={search} />
    </div>
  )
}

/**
 * The rule of a group's position, restated where the reader lands: they may arrive from a percentage on the
 * group's page, and this list is a count of votes.
 */
export function GroupRule({ search, className }: { readonly search: ParliamentVotesSearch; readonly className?: string }) {
  if (!search.grupVot) return null
  return (
    <p className={cn('max-w-[70ch] text-xs leading-relaxed text-muted-foreground', className)} data-votes-group-rule>
      {search.alegere ? (
        <>
          Voturile în care majoritatea grupului <span className="font-medium text-foreground">{search.grupVot}</span> a ales „{CHOICE_LABELS[search.alegere]}". Un vot în care grupul s-a împărțit egal nu apare.
        </>
      ) : (
        <>
          Voturile la care grupul <span className="font-medium text-foreground">{search.grupVot}</span> a participat.
        </>
      )}
      {search.chamber === undefined || search.chamber === 'all' ? ' Cu toate camerele, poziția unui grup se caută într-o perioadă.' : null}
    </p>
  )
}
