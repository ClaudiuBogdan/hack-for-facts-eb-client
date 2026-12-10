import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, Search, X } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Input } from '@/components/ui/input'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import type { CommitteeChamberFilter, CommitteeTypeFilter } from '@/features/parliament/lib/committee-browse-search'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { ParliamentCommittee } from '@/schemas/parliament'
import {
  ALL_LEGISLATURES,
  CHAMBER_OPTIONS,
  CLEAR_FILTERS,
  LEGISLATURE_YEARS,
  TYPE_OPTIONS,
  addressPatch,
  legislatureLabel,
  type CommitteesModel,
  type CommitteesView,
} from './tab-comisii.data'
import { TabLink } from './tabs.shared'

/**
 * What the three Comisii designs share: the controls (each writes today's address keys), a committee's name and
 * link, and the list's states. A design supplies only how one legislature's rows are laid out.
 */

// ───────────────────────────────────────────────────────────── controls ──

// The approved filter panel's sizes (the NGO registry's): 44 px on touch, 40 px under a mouse, square corners.
const TALL = 'min-h-11 sm:min-h-10'
export const CELL = `inline-flex ${TALL} items-center justify-center border bg-background px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground`
// No change of weight on the picked cell: its neighbours must not move.
export const CELL_ACTIVE = 'border-primary bg-primary/5 text-foreground'
// The words stay 14 px: on touch the field that takes the focus is the phone's own picker, which is 16 px.
const SELECT_TRIGGER = 'h-11 gap-1.5 rounded-none px-2 text-sm shadow-none sm:h-10 sm:px-3'

const SEARCH_DEBOUNCE_MS = 250

/**
 * The name search. It filters the rows already read, so nothing is asked of the server; the address follows the
 * typing after a pause, and a change of the address (a cleared filter, the back button) comes back into the field.
 */
export function NameSearch({ model, className }: { readonly model: CommitteesModel; readonly className?: string }) {
  const committed = model.search.q ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)
  const apply = model.apply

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
      apply({ q: next })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft, apply])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label="Caută o comisie după nume"
        placeholder="Caută după nume…"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="h-11 rounded-none pl-9 pr-11 text-base shadow-none sm:h-10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button
          type="button"
          aria-label="Șterge căutarea"
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            apply({ q: undefined })
          }}
          className="absolute right-0 top-0 inline-flex size-11 items-center justify-center text-muted-foreground hover:text-foreground sm:size-10"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

const LEGISLATURE_GROUPS = [
  { options: LEGISLATURE_YEARS.map((year) => ({ value: year, label: legislatureLabel(year) })) },
  { options: [{ value: ALL_LEGISLATURES, label: legislatureLabel(ALL_LEGISLATURES) }] },
]

/** Eleven choices: a dropdown under a mouse, the phone's own picker on touch. The latest legislature first. */
export function LegislatureSelect({ model, className }: { readonly model: CommitteesModel; readonly className?: string }) {
  return (
    <ChoiceSelect
      label="Filtru legislatură"
      value={model.search.legislatura}
      groups={LEGISLATURE_GROUPS}
      onChange={(legislatura) => model.apply({ legislatura })}
      triggerClassName={cn(SELECT_TRIGGER, className)}
    />
  )
}

export function TypeSelect({ model, className }: { readonly model: CommitteesModel; readonly className?: string }) {
  return (
    <ChoiceSelect
      label="Filtru tip de comisie"
      value={model.search.tip}
      groups={[{ options: TYPE_OPTIONS }]}
      onChange={(tip) => model.apply({ tip: tip as CommitteeTypeFilter })}
      triggerClassName={cn(SELECT_TRIGGER, className)}
    />
  )
}

const CHAMBER_SELECT_OPTIONS = CHAMBER_OPTIONS.map((option) => ({ value: option.value, label: option.value === 'all' ? 'Toate camerele' : option.label }))

export function ChamberSelect({ model, className }: { readonly model: CommitteesModel; readonly className?: string }) {
  return (
    <ChoiceSelect
      label="Filtru cameră"
      value={model.search.chamber}
      groups={[{ options: CHAMBER_SELECT_OPTIONS }]}
      onChange={(chamber) => model.apply({ chamber: chamber as CommitteeChamberFilter })}
      triggerClassName={cn(SELECT_TRIGGER, className)}
    />
  )
}

/** The chamber as three cells, each a link to the list it gives. A phone gets the short names. */
export function ChamberCells({ model, className }: { readonly model: CommitteesModel; readonly className?: string }) {
  return (
    <div role="group" aria-label="Filtru cameră" className={cn('grid grid-cols-3 gap-1.5 sm:flex', className)}>
      {CHAMBER_OPTIONS.map((option) => {
        const isActive = model.search.chamber === option.value
        return (
          <TabLink key={option.value} patch={addressPatch({ chamber: option.value })} ariaCurrent={isActive ? 'true' : undefined} className={cn(CELL, isActive && CELL_ACTIVE)}>
            <span className="sm:hidden">{option.short}</span>
            <span className="hidden sm:inline">{option.label}</span>
          </TabLink>
        )
      })}
    </div>
  )
}

/** The source, said once for the page, and the list's caveats behind one marker. */
export function SourceAside() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      Sursa: cdep.ro și senat.ro
      <HubInfoNote label="Despre această listă">
        <p>Lista este cea publicată de Camera Deputaților (cdep.ro) și de Senat (senat.ro), cu denumirile și tipurile de acolo.</p>
        <p>O comisie comună a celor două Camere poate apărea de două ori, o dată la fiecare Cameră: fiecare o publică în lista ei, iar aici are câte o pagină pentru fiecare.</p>
        <p>Unele comisii nu au tipul publicat. Ele apar ca „Tip nepublicat” și nu intră la filtrul de tip.</p>
      </HubInfoNote>
    </p>
  )
}

// ────────────────────────────────────────────────────────────────── rows ──

/** The hubs' list rules; a row is one link to the committee's own page, 44 px tall on a phone. */
export const LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
export const ROW_CLASS = 'group min-h-11 px-1 py-3 transition-colors hover:bg-muted/40 sm:min-h-0 sm:py-2'
export const META_CLASS = 'text-xs text-muted-foreground'
/** The caption over a list or a column: the hubs' caption, with the count beside it. */
export const CAPTION_CLASS = 'flex items-baseline gap-2 text-sm font-semibold text-foreground'
export const CAPTION_COUNT_CLASS = 'font-normal tabular-nums text-muted-foreground'

export function CommitteeLink({ committee, className, children }: { readonly committee: ParliamentCommittee; readonly className?: string; readonly children: ReactNode }) {
  return (
    <Link to="/parlament/comisii/$committeeKey" params={{ committeeKey: committee.committeeKey }} title={committee.name} className={cn(ROW_CLASS, className)}>
      {children}
    </Link>
  )
}

// Most names open with the same one or two words; set quieter, the eye lands on what tells the committees apart.
const NAME_LEAD = /^Comisia (?:pentru )?/

/** The name as published, whole; a long one (they reach 400 characters) is cut at three lines, and the row's `title` has all of it. */
export function CommitteeName({ name, className }: { readonly name: string; readonly className?: string }) {
  const lead = NAME_LEAD.exec(name)?.[0] ?? ''
  return (
    <span className={cn('line-clamp-3 min-w-0 text-sm leading-snug', className)}>
      {lead ? <span className="text-muted-foreground">{lead}</span> : null}
      <span className="font-medium text-foreground group-hover:underline group-hover:underline-offset-4">{name.slice(lead.length)}</span>
    </span>
  )
}

export const committeeCount = (count: number): string => `${String(count)} ${countedNoun(count, 'comisie', 'comisii')}`

// ──────────────────────────────────────────────────────────────── states ──

const RETRY_CLASS = 'mt-3 inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9'

/** A failed read is not an empty Parliament: it says which list is missing and offers the retry. */
function FailedReads({ model }: { readonly model: CommitteesModel }) {
  if (model.failed.length === 0) return null
  const everyShownFailed = model.view.chambers.length === 0
  const title = everyShownFailed
    ? 'Lista comisiilor nu a putut fi încărcată'
    : model.failed[0]?.chamber === 'senat'
      ? 'Comisiile Senatului nu au putut fi încărcate'
      : 'Comisiile Camerei Deputaților nu au putut fi încărcate'
  return (
    <div role="alert" className="mb-6 border-y border-border/70 py-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">Este o eroare temporară a serviciului de date, nu o listă goală.</p>
      <button
        type="button"
        className={RETRY_CLASS}
        onClick={() => {
          for (const read of model.failed) read.retry()
        }}
      >
        Reîncearcă
      </button>
    </div>
  )
}

function EmptyList({ model }: { readonly model: CommitteesModel }) {
  return (
    <div className="border-y border-border/70 py-6">
      <p className="text-base font-semibold text-foreground">Nicio comisie nu corespunde filtrelor</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {model.search.q ? `Niciun nume nu conține „${model.search.q}” la filtrele curente.` : 'Încearcă altă legislatură, altă cameră sau alt tip de comisie.'}
      </p>
      <TabLink patch={addressPatch(CLEAR_FILTERS)} className={SHOW_MORE_CLASS}>
        Șterge filtrele
      </TabLink>
    </div>
  )
}

/**
 * „Toate legislaturile": one section per legislature, the latest first and open; the rest open on a tap, so the page
 * is ten rows tall and not seven hundred. A search opens every section that has a match.
 */
function LegislatureSections({ model, render }: { readonly model: CommitteesModel; readonly render: (view: CommitteesView, nested: boolean) => ReactNode }) {
  const openEvery = Boolean(model.search.q)
  return (
    <div className="border-b border-border/70">
      {model.legislatures.map(({ legislature, view }, index) => (
        // The key makes a section follow the search (opened by it, closed again without it); a reader's own taps stay.
        <details key={`${legislature}-${String(openEvery)}`} open={openEvery || index === 0} className="group/leg border-t border-border/70">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 px-1 py-2 hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
            <h2 className="text-base font-semibold text-foreground">{legislature ? legislatureLabel(legislature) : 'Fără legislatură publicată'}</h2>
            <span className="flex items-center gap-3 text-sm tabular-nums text-muted-foreground">
              {committeeCount(view.rows.length)}
              <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open/leg:rotate-180" />
            </span>
          </summary>
          {/* The site gives a `details` body a left margin; a list keeps the page's edge. */}
          <div className="ml-0! pb-8 pt-3">{render(view, true)}</div>
        </details>
      ))}
    </div>
  )
}

/**
 * The list under the controls, in every state: read in progress, a chamber's read failed, nothing passes the
 * filters, or the rows, drawn by the design's `render`.
 */
export function CommitteesBody({ model, render }: { readonly model: CommitteesModel; readonly render: (view: CommitteesView, nested: boolean) => ReactNode }) {
  if (model.isLoading) {
    return (
      <div role="status" aria-busy="true" aria-label="Se încarcă lista de comisii">
        <HubPending rows={10} className="space-y-3" />
      </div>
    )
  }
  const single = model.search.legislatura !== ALL_LEGISLATURES
  return (
    <>
      <FailedReads model={model} />
      {model.view.chambers.length === 0 ? null : model.total === 0 ? (
        <EmptyList model={model} />
      ) : single ? (
        render(model.view, false)
      ) : (
        <LegislatureSections model={model} render={render} />
      )}
      {model.untypedHidden > 0 ? (
        <div className="mt-6">
          <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
            <span className="tabular-nums">{committeeCount(model.untypedHidden)}</span> din această listă nu {model.untypedHidden === 1 ? 'are' : 'au'} tipul publicat și nu{' '}
            {model.untypedHidden === 1 ? 'apare' : 'apar'} la acest filtru.
          </p>
          <TabLink patch={addressPatch({ tip: 'all' })} className={cn(SHOW_MORE_CLASS, 'mt-0')}>
            Arată toate tipurile
          </TabLink>
        </div>
      ) : null}
      {model.hasMore ? (
        <button type="button" className={SHOW_MORE_CLASS} onClick={model.loadMore} disabled={model.isLoadingMore}>
          {model.isLoadingMore ? 'Se încarcă…' : 'Încarcă mai multe comisii'}
        </button>
      ) : null}
    </>
  )
}
