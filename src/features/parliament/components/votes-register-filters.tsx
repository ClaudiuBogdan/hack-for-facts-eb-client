import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { Check, Search, SlidersHorizontal, X } from 'lucide-react'
import { CELL, FIELD, Notice, SHEET_CLOSE, TALL } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useWindowSize } from '@/hooks/useWindowSize'
import { isDeterministicGraphQLFailure } from '@/lib/graphql/graphql-client'
import { cn } from '@/lib/utils'
import type { ParliamentVotesSearch } from '@/schemas/parliament'
import { MEMBER_VOTE_CHOICES, type MemberVoteChoice, type VoteKind, type VoteSort } from '@/schemas/parliament-search'
import { useParliamentGroupCohesion } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { useVotesKindCounts } from '../hooks/use-votes-register'
import { cohesionWindow } from '../lib/group-roster'
import { readVoteKinds, VOTE_KIND_ORDER, VOTE_SORT_ORDER } from '../lib/votes-filter-state'
import { activeVotesFilters, chamberOf, EVERY_FILTER_CLEARED, hasAnyVotesFilter, isUnaffiliatedVoteGroup, panelFilterCount, sortOf, type ActiveVotesFilter, type VotesPatch, type VotesRegisterChamber } from '../lib/votes-register'
import { formatShortDay, formatVotesTotal, votesNoun } from '../lib/votes-register-format'

/**
 * The votes list's controls in design A: the title search and the chamber on the page, the rest in a panel (kind,
 * result, period, a group's position, the order), and the filters in force as removable entries under the controls.
 * Every control applies at once: the address is the list. Every control is 40 px tall, 44 on a phone.
 */

type Change = (changes: VotesPatch) => void

// ── words ───────────────────────────────────────────────────────────────────

const VOTE_KIND_NAMES: Readonly<Record<VoteKind, MessageDescriptor>> = {
  legislative: msg`Proiecte de lege`,
  amendment: msg`Amendamente și articole`,
  procedural: msg`Proceduri de ședință`,
  chamber_decision: msg`Hotărâri ale camerei`,
  attendance: msg`Verificări de prezență`,
  unclassified: msg`Neclasificate`,
}

const SORT_NAMES: Readonly<Record<VoteSort, MessageDescriptor>> = {
  voteDate_desc: msg`Cele mai recente`,
  voteDate_asc: msg`Cele mai vechi`,
  voteKey_desc: msg`Identificator (descrescător)`,
  voteKey_asc: msg`Identificator (crescător)`,
}

const CHOICE_NAMES: Readonly<Record<MemberVoteChoice, MessageDescriptor>> = {
  pentru: msg({ message: 'Pentru', context: 'vote choice' }),
  impotriva: msg({ message: 'Împotrivă', context: 'vote choice' }),
  abtinere: msg({ message: 'Abținere', context: 'vote choice' }),
  nu_a_votat: msg({ message: 'Nu au votat', context: 'vote choice' }),
}

// ── the title search ────────────────────────────────────────────────────────

const SEARCH_DEBOUNCE_MS = 300

/**
 * Today's search (by title, applied 300 ms after the last key), in the hubs' field. A change made
 * elsewhere (an entry removed, „Șterge filtrele", a shared link) comes back into the field.
 */
export function VotesSearchField({ value, onCommit, className }: { readonly value: string | undefined; readonly onCommit: (value: string | undefined) => void; readonly className?: string }) {
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)
  // The latest `onCommit`, for the timer: it is a new function on every render and must not restart the wait.
  const commit = useRef(onCommit)
  useEffect(() => {
    commit.current = onCommit
  })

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
        aria-label={t`Caută voturi după titlu`}
        placeholder={t`Titlul votului…`}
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
          aria-label={t`Șterge căutarea`}
          className="absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

// ── the chamber, on the page ────────────────────────────────────────────────

const CHAMBER_CHOICES: ReadonlyArray<{ readonly value: VotesRegisterChamber | undefined; readonly short: MessageDescriptor; readonly full: MessageDescriptor }> = [
  { value: undefined, short: msg({ message: 'Toate', context: 'all chambers, short' }), full: msg`Toate camerele` },
  { value: 'camera', short: msg({ message: 'Camera', context: 'chamber of deputies, short' }), full: msg`Camera Deputaților` },
  { value: 'senat', short: msg`Senat`, full: msg`Senat` },
  { value: 'comun', short: msg({ message: 'Reunite', context: 'joint sittings, short' }), full: msg`Camerele reunite` },
]

/** The chamber as four joined buttons: the one facet a reader changes most, one tap away. Short names on a phone. */
export function ChamberSegments({ search, change, className }: { readonly search: ParliamentVotesSearch; readonly change: Change; readonly className?: string }) {
  const { i18n } = useLingui()
  const current = chamberOf(search)
  return (
    <div role="group" aria-label={t`Camera`} className={cn('flex', className)} data-votes-chamber>
      {CHAMBER_CHOICES.map((choice) => {
        const pressed = choice.value === current
        return (
          <button
            key={choice.value ?? 'all'}
            type="button"
            aria-pressed={pressed}
            aria-label={i18n._(choice.full)}
            onClick={() => change({ chamber: choice.value })}
            className={cn(TALL, '-ml-px flex-1 whitespace-nowrap border px-3 text-sm transition-colors first:ml-0 sm:flex-none', pressed ? 'relative border-foreground bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted')}
          >
            <span className="sm:hidden">{i18n._(choice.short)}</span>
            <span className="hidden sm:inline">{i18n._(choice.full)}</span>
          </button>
        )
      })}
    </div>
  )
}

// ── the panel's fields ──────────────────────────────────────────────────────

function FieldGroup({ title, note, children }: { readonly title: string; readonly note?: ReactNode; readonly children: ReactNode }) {
  return (
    <section className="py-4 first:pt-0 last:pb-0">
      <div className="flex min-h-6 items-center gap-1">
        <MonoLabel className="block text-muted-foreground">{title}</MonoLabel>
        {note ? <HubInfoNote label={t`Despre „${title}"`}>{note}</HubInfoNote> : null}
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

/**
 * The kinds with their counts under every other filter in force (one read of six aliased counts, made when the panel
 * opens). „peste 10.000" only where the server says its count is capped. A kind with no votes stays, not pressable.
 */
function KindField({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const { i18n } = useLingui()
  const locale = useParliamentLocale()
  // PR 2 (not approved, 9 Dec 2026) would make this one grouped count (`parliamentVoteKindCounts(filter)`).
  const counts = useVotesKindCounts(search, true)
  const kinds = readVoteKinds(search)
  return (
    <FieldGroup
      title={t`Tipul votului`}
      note={<p>{t`„Proiecte de lege" urmează legătura votului către un proiect. Celelalte categorii sunt deduse din titlul votului, care nu este standardizat. Numerele țin cont de celelalte filtre alese. Voturile noi ale Senatului ajung deocamdată neclasificate.`}</p>}
    >
      <div className="space-y-1" data-votes-kinds>
        {VOTE_KIND_ORDER.map((kind) => {
          const count = counts.data?.[kind]
          const pressed = kinds.includes(kind)
          return (
            <Toggle
              key={kind}
              pressed={pressed}
              // A kind with no votes under these filters stays in the list with its zero, not pressable: a missing option would read as a fault.
              disabled={count?.total === 0 && !pressed}
              count={count === undefined ? undefined : formatVotesTotal(count.total, count.estimated, locale)}
              onClick={() => {
                const next = pressed ? kinds.filter((entry) => entry !== kind) : [...kinds, kind]
                change({ tipVot: next.length > 0 ? next : undefined })
              }}
            >
              {i18n._(VOTE_KIND_NAMES[kind])}
            </Toggle>
          )
        })}
        {counts.isError ? (
          <Notice kind="failed" onRetry={() => void counts.refetch()}>
            {t`Numerele nu au putut fi încărcate.`}
          </Notice>
        ) : null}
      </div>
    </FieldGroup>
  )
}

const MISSING_GROUPS: Readonly<Record<VotesRegisterChamber, MessageDescriptor>> = {
  camera: msg`Grupurile din Camera Deputaților nu au putut fi încărcate.`,
  senat: msg`Grupurile din Senat nu au putut fi încărcate.`,
  comun: msg`Grupurile din ședințele comune nu au putut fi încărcate.`,
}

/**
 * The chambers whose groups are not in the list, under it and not in it: among the names it would scroll out of sight.
 * A chamber that is read again makes room for the loading words, so a second failure is announced anew; the button
 * stays the same one meanwhile, and the keyboard on it.
 */
function MissingGroups({ missing, onRetry }: { readonly missing: readonly { readonly chamber: VotesRegisterChamber; readonly reading: boolean }[]; readonly onRetry: (() => void) | undefined }) {
  const { i18n } = useLingui()
  const reading = missing.some((each) => each.reading)
  return (
    <div className="flex flex-wrap items-center gap-x-3 pt-1.5 text-sm text-muted-foreground">
      <div role="alert" className="min-w-0">
        {missing.map((each) => (each.reading ? null : <p key={each.chamber}>{i18n._(MISSING_GROUPS[each.chamber])}</p>))}
        {reading ? <p>{t`Se încarcă grupurile…`}</p> : null}
      </div>
      {onRetry ? (
        <button type="button" aria-disabled={reading} onClick={() => (reading ? undefined : onRetry())} className={cn(TALL, 'ml-auto shrink-0 font-medium text-foreground underline-offset-4 hover:underline aria-disabled:opacity-50')}>
          {t`Încearcă din nou`}
        </button>
      ) : null}
    </div>
  )
}

/**
 * The groups a position can be asked of, in the votes' own spelling: from the cohesion read of the last six months, as
 * today's panel takes them (the group directory spells some differently, and the filter matches the votes' spelling).
 * Read only while the panel is open.
 */
function GroupField({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const { i18n } = useLingui()
  const [term, setTerm] = useState('')
  const window = useMemo(() => cohesionWindow(new Date()), [])
  const chamber = chamberOf(search)
  // The read is per chamber: with every chamber listed, the three vocabularies are joined. Three hooks, always called;
  // for one chamber they share a key and the read is made once.
  const first = useParliamentGroupCohesion(chamber ?? 'camera', window)
  const second = useParliamentGroupCohesion(chamber ?? 'senat', window)
  const third = useParliamentGroupCohesion(chamber ?? 'comun', window)
  // The unaffiliated members are not a group (owner rule): they are not offered as one.
  const names = useMemo(
    () =>
      [...new Set([first.data, second.data, third.data].flatMap((rows) => rows?.map((row) => row.groupName) ?? []))]
        .filter((name) => !isUnaffiliatedVoteGroup(name))
        .sort((left, right) => left.localeCompare(right, 'ro')),
    [first.data, second.data, third.data],
  )
  // „Pending" also holds for a read that waits for the network.
  const loading = first.isPending || second.isPending || third.isPending
  const failed = [first, second, third].filter((read) => read.isError && read.data === undefined)
  // Beside the names that did load, a chamber whose read failed is named, or its groups would seem not to exist.
  const missing = chamber || names.length === 0 ? [] : ([['camera', first], ['senat', second], ['comun', third]] as const).filter(([, read]) => read.data === undefined && read.errorUpdateCount > 0)
  const readAgain = (reads: readonly (typeof first)[]) => {
    const toRead = reads.filter((read) => !isDeterministicGraphQLFailure(read.error))
    return toRead.length > 0 ? () => toRead.forEach((read) => void read.refetch()) : undefined
  }
  const onRetry = readAgain(failed)
  const key = term.trim().toLocaleLowerCase('ro')
  // The group in force is listed even before the names arrive, so it can always be taken off.
  const all = search.grupVot && !names.includes(search.grupVot) ? [search.grupVot, ...names] : names
  const shown = key ? all.filter((name) => name.toLocaleLowerCase('ro').includes(key)) : all
  const typed = term.trim()
  return (
    <FieldGroup
      title={t`Poziția unui grup`}
      note={
        <>
          <p>{t`Doar grupul: voturile la care grupul a participat. Dacă alegi o variantă, vezi doar voturile în care aceasta a fost cea mai frecventă în grup. La egalitate pe primul loc, votul nu apare.`}</p>
          <p>{t`La alegerea unui grup, o perioadă goală se completează cu ultimele 12 luni. Dacă ai ales o singură cameră, poți scoate perioada ca să vezi toți anii; atunci lista se încarcă mai greu.`}</p>
        </>
      }
    >
      {/* There from the start, so the list does not move when the names arrive. */}
      <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder={t`Caută un grup`} aria-label={t`Caută în grupuri`} className={FIELD} />
      <div className="h-52 space-y-1 overflow-y-auto border-y border-border/70 py-1" data-votes-groups>
        {shown.map((name) => {
          const pressed = search.grupVot === name
          return (
            <Toggle key={name} pressed={pressed} onClick={() => change(pressed ? { grupVot: undefined, alegere: undefined } : { grupVot: name })}>
              {name}
            </Toggle>
          )
        })}
        {loading && (names.length === 0 || shown.length === 0) ? (
          <Notice kind="loading">{t`Se încarcă grupurile…`}</Notice>
        ) : names.length === 0 && failed.length > 0 ? (
          <Notice kind="failed" {...(onRetry && { onRetry })}>
            {t`Grupurile nu au putut fi încărcate.`}
          </Notice>
        ) : shown.length > 0 ? null : (
          <Notice kind="empty">{key ? t`Nimic pentru „${typed}".` : t`Niciun grup cu voturi în ultimele șase luni.`}</Notice>
        )}
      </div>
      {missing.length > 0 ? <MissingGroups missing={missing.map(([name, read]) => ({ chamber: name, reading: read.isPending }))} onRetry={readAgain(missing.map(([, read]) => read))} /> : null}
      <p className="pt-1.5 text-xs text-muted-foreground">{t`Cea mai frecventă opțiune în grup`}</p>
      <div className="grid grid-cols-2 gap-1">
        {MEMBER_VOTE_CHOICES.map((choice) => {
          const pressed = search.alegere === choice
          return (
            <Toggle key={choice} pressed={pressed} disabled={!search.grupVot} onClick={() => change({ alegere: pressed ? undefined : choice })}>
              {i18n._(CHOICE_NAMES[choice])}
            </Toggle>
          )
        })}
      </div>
    </FieldGroup>
  )
}

/** The panel's fields: kind, result, period, a group's position, order. Each applies at once; a pick moves nothing above it. */
function VotesFilterFields({ search, change }: { readonly search: ParliamentVotesSearch; readonly change: Change }) {
  const { i18n } = useLingui()
  return (
    <div className="divide-y divide-border/70">
      <KindField search={search} change={change} />
      <FieldGroup
        title={t`Rezultat`}
        note={
          <>
            <p>{t`Compară voturile „pentru" cu cele „împotrivă" de la acel vot. Nu spune ce s-a hotărât despre un proiect: votul poate fi pe un raport de respingere sau pe un amendament.`}</p>
            <p>{t`Un vot la egalitate („pentru" cât „împotrivă") apare la „Majoritate împotrivă".`}</p>
          </>
        }
      >
        <div className="space-y-1">
          <Toggle pressed={search.outcome === 'adoptat'} onClick={() => change({ outcome: search.outcome === 'adoptat' ? undefined : 'adoptat' })}>
            {t`Majoritate pentru`}
          </Toggle>
          <Toggle pressed={search.outcome === 'respins'} onClick={() => change({ outcome: search.outcome === 'respins' ? undefined : 'respins' })}>
            {t`Majoritate împotrivă`}
          </Toggle>
        </div>
      </FieldGroup>
      <FieldGroup title={t`Perioadă`}>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-muted-foreground">
            {t`De la`}
            <input type="date" value={search.from ?? ''} max={search.to} onChange={(event) => change({ from: event.target.value || undefined })} className={cn(FIELD, 'mt-1 text-foreground dark:scheme-dark')} />
          </label>
          <label className="block text-xs text-muted-foreground">
            {t`Până la`}
            <input type="date" value={search.to ?? ''} min={search.from} onChange={(event) => change({ to: event.target.value || undefined })} className={cn(FIELD, 'mt-1 text-foreground dark:scheme-dark')} />
          </label>
        </div>
      </FieldGroup>
      <GroupField search={search} change={change} />
      <FieldGroup title={t`Ordine`}>
        <select value={sortOf(search)} onChange={(event) => change({ ordine: event.target.value === VOTE_SORT_ORDER[0] ? undefined : (event.target.value as VoteSort) })} aria-label={t`Ordonează voturile`} className={cn(FIELD, 'text-foreground')}>
          {VOTE_SORT_ORDER.map((option) => (
            <option key={option} value={option}>
              {i18n._(SORT_NAMES[option])}
            </option>
          ))}
        </select>
      </FieldGroup>
    </div>
  )
}

// ── the panel as a sheet ────────────────────────────────────────────────────

/** Opens the panel. On a phone the icon alone, so the search beside it keeps its room. */
export function FilterButton({ count, className }: { readonly count: number; readonly className?: string }) {
  return (
    <SheetTrigger aria-label={count > 0 ? t`Filtre, ${count} active` : t`Filtre`} className={cn('inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted', className)} data-votes-filter-button>
      <SlidersHorizontal aria-hidden="true" className="size-4" />
      <span className="sr-only sm:not-sr-only">{t`Filtre`}</span>
      {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
    </SheetTrigger>
  )
}

/**
 * The panel in a sheet: from the right on a wide screen, from the bottom on a phone. Its fields are drawn only while it
 * is open, so the kinds' counts and the groups' names are read on opening, not with the page. „Șterge tot" clears
 * everything, the search words and the chamber included.
 */
export function VotesFilterSheet({
  search,
  change,
  total,
  totalEstimated,
}: {
  readonly search: ParliamentVotesSearch
  readonly change: Change
  readonly total: number | undefined
  readonly totalEstimated: boolean
}) {
  const { width } = useWindowSize()
  const locale = useParliamentLocale()
  const phone = width > 0 && width < 640
  const count = panelFilterCount(search)
  const totalText = total === undefined ? undefined : formatVotesTotal(total, totalEstimated, locale)
  return (
    <SheetContent side={phone ? 'bottom' : 'right'} closeClassName={SHEET_CLOSE} aria-describedby={undefined} className={cn('flex flex-col gap-0 p-0', phone ? 'max-h-[90vh] rounded-t-2xl' : 'w-full sm:max-w-sm')}>
      <div className="flex items-baseline gap-2 border-b px-4 py-3">
        <SheetTitle className="text-base font-semibold">{t`Filtre`}</SheetTitle>
        {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" data-votes-panel>
        <VotesFilterFields search={search} change={change} />
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t px-4 py-3">
        <button type="button" onClick={() => change(EVERY_FILTER_CLEARED)} disabled={!hasAnyVotesFilter(search)} className={cn(TALL, 'border px-3 text-sm hover:bg-muted disabled:opacity-40')}>
          {t`Șterge tot`}
        </button>
        <SheetClose className={cn(TALL, 'bg-primary px-3 text-sm font-medium tabular-nums text-primary-foreground hover:bg-primary/90')}>
          {total === undefined || totalText === undefined ? t`Arată voturile` : t`Arată ${totalText} ${votesNoun(total)}`}
        </SheetClose>
      </div>
    </SheetContent>
  )
}

// ── the filters in force ────────────────────────────────────────────────────

function useFilterLabel(): (entry: ActiveVotesFilter) => string {
  const { i18n } = useLingui()
  const locale = useParliamentLocale()
  return (entry) => {
    switch (entry.key) {
      case 'period': {
        if (entry.from && entry.from === entry.to) return formatShortDay(entry.from, locale)
        const from = entry.from ? formatShortDay(entry.from, locale) : t({ message: 'început', context: 'votes period with no start date' })
        const to = entry.to ? formatShortDay(entry.to, locale) : t({ message: 'prezent', context: 'votes period with no end date' })
        return `${from} – ${to}`
      }
      case 'outcome':
        // The filter's own words: the tally's majority, not the fate of a bill.
        return entry.outcome === 'respins' ? t`Majoritate împotrivă` : entry.outcome === 'adoptat' ? t`Majoritate pentru` : entry.outcome === 'egalitate' ? t`Egalitate` : t`Rezultat nepublicat`
      case 'group': {
        const group = entry.group
        if (!entry.choice) return t`${group}: toate voturile`
        const choice = i18n._(CHOICE_NAMES[entry.choice])
        return `${group}: ${choice}`
      }
      case 'sort': {
        const order = i18n._(SORT_NAMES[entry.sort]).toLocaleLowerCase(locale)
        return t`Ordine: ${order}`
      }
      default:
        return i18n._(VOTE_KIND_NAMES[entry.kind])
    }
  }
}

/**
 * What narrows the list besides the search and the chamber (both shown on the page as they are), one removable entry
 * each, under the controls: nothing above a control moves when one appears. „Șterge filtrele" clears everything, the
 * search and the chamber included. The rule of a group's position is restated where the reader lands.
 */
/**
 * The filters in force, each with its ✕. `impliedPeriod`: the period is the twelve months the read adds to a group over
 * every chamber (`isGroupPeriodImplied`); it shows as words („Ultimele 12 luni"), not dates, and has no ✕, since the group needs a period.
 */
export function ActiveVotesFilters({ search, change, impliedPeriod = false, className }: { readonly search: ParliamentVotesSearch; readonly change: Change; readonly impliedPeriod?: boolean; readonly className?: string }) {
  const label = useFilterLabel()
  const entries = activeVotesFilters(search)
  if (entries.length === 0) return null
  return (
    <div className={cn('space-y-2', className)} data-votes-active>
      <ul className="flex flex-wrap items-center gap-2">
        {entries.map((entry) => {
          if (entry.key === 'period' && impliedPeriod) {
            return (
              <li key={entry.key} className="inline-flex min-h-11 max-w-full items-center border border-primary/50 bg-primary/5 px-2.5 text-sm sm:min-h-9" data-votes-implied-period>
                {t`Ultimele 12 luni`}
              </li>
            )
          }
          const text = label(entry)
          return (
            <li key={entry.key} className="inline-flex max-w-full items-center border border-primary/50 bg-primary/5 pl-2.5 text-sm">
              <span className="min-w-0 truncate">{text}</span>
              <button type="button" onClick={() => change(entry.clear)} aria-label={t`Scoate filtrul ${text}`} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:size-9">
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          )
        })}
        <li>
          <button type="button" onClick={() => change(EVERY_FILTER_CLEARED)} className="inline-flex min-h-11 items-center px-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-9">
            {t`Șterge filtrele`}
          </button>
        </li>
      </ul>
      <GroupRule search={search} />
    </div>
  )
}

/**
 * The rule of a group's position, restated where the reader lands: they may arrive from a percentage on the group's
 * page, and this list is a count of votes.
 */
function GroupRule({ search }: { readonly search: ParliamentVotesSearch }) {
  const { i18n } = useLingui()
  if (!search.grupVot) return null
  const group = search.grupVot
  const choice = search.alegere ? i18n._(CHOICE_NAMES[search.alegere]) : undefined
  return (
    <p className="max-w-[70ch] text-xs leading-relaxed text-muted-foreground" data-votes-group-rule>
      {choice ? t`Voturile în care „${choice}” a fost cea mai frecventă opțiune în grupul ${group}. La egalitate pe primul loc, votul nu apare.` : t`Voturile la care grupul ${group} a participat.`}
      {chamberOf(search) === undefined ? ` ${t`Cu toate camerele, poziția unui grup se caută într-o perioadă.`}` : null}
    </p>
  )
}
