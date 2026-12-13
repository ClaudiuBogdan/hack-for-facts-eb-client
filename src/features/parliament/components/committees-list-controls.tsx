import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import type { MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { Search, X } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Input } from '@/components/ui/input'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { CommitteeChamberFilter, CommitteeTypeFilter } from '../lib/committee-browse-search'
import { COMMITTEE_LEGISLATURE_YEARS } from '../lib/committee-browse-search'
import { COMMITTEES_ALL_LEGISLATURES, committeesAddressPatch, type ResolvedCommitteesListSearch } from '../lib/committees-list-search'
import { mergeListSearch } from '../hooks/use-list-search-update'
import { ParliamentListSourceLine } from './parliament-list-frame'

/**
 * The Comisii list's controls (design A): the name search, the chamber as three cells, the type and the legislature
 * as dropdowns. The cells are links that replace the address, like the search and the dropdowns: a filter is not a
 * page to go back to (the members list's rule too). Each writes today's keys and leaves a default out of the address.
 */

// The filter panel's sizes: 44 px on touch, 40 px under a mouse from `sm`, square corners.
const CELL =
  'inline-flex min-h-11 items-center justify-center border bg-background px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:pointer-fine:min-h-10'
// No change of weight on the picked cell: its neighbours must not move.
const CELL_ACTIVE = 'border-primary bg-primary/5 text-foreground'
// The words stay 14 px: on touch the field that takes the focus is the phone's own picker, which is 16 px.
const SELECT_TRIGGER = 'h-11 gap-1.5 rounded-none px-2 text-sm shadow-none sm:px-3 sm:pointer-fine:h-10'

const SEARCH_DEBOUNCE_MS = 250

export type CommitteesSearchUpdate = (patch: Readonly<Record<string, unknown>>) => void

/**
 * The name search, read by the server (every word, diacritics aside). The address follows the typing after a pause;
 * a change of the address (a cleared filter, Back) comes back into the field.
 */
export function CommitteesNameSearch({
  committed,
  update,
  className,
}: {
  readonly committed: string | undefined
  readonly update: CommitteesSearchUpdate
  readonly className?: string
}) {
  const value = committed ?? ''
  const [draft, setDraft] = useState(value)
  const lastCommitted = useRef(value)

  useEffect(() => {
    if (value !== lastCommitted.current) {
      lastCommitted.current = value
      setDraft(value)
    }
  }, [value])

  useEffect(() => {
    const next = draft.trim()
    if (next === lastCommitted.current) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      update(committeesAddressPatch({ q: next }))
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft, update])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label={t`Caută o comisie după nume`}
        placeholder={t`Caută după nume…`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="h-11 rounded-none pl-9 pr-11 text-base shadow-none sm:text-sm sm:pointer-fine:h-10 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button
          type="button"
          aria-label={t`Șterge căutarea`}
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            update({ q: undefined })
          }}
          className="absolute right-0 top-0 inline-flex size-11 items-center justify-center text-muted-foreground hover:text-foreground sm:pointer-fine:size-10"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

const CHAMBER_CELLS: readonly { readonly value: CommitteeChamberFilter; readonly label: MessageDescriptor; readonly short: MessageDescriptor }[] = [
  { value: 'all', label: msg`Toate`, short: msg`Toate` },
  // The phone's cell: in English "Deputies" (the Chamber of Deputies), never "Chamber", which would name both.
  { value: 'camera_deputatilor', label: msg`Camera Deputaților`, short: msg({ message: 'Camera', context: 'committees chamber cell on a phone: the Chamber of Deputies' }) },
  { value: 'senat', label: msg`Senat`, short: msg`Senat` },
]

/** The chamber as three cells, each a link to the list it gives, replacing the address (a filter). A phone gets the short names. */
export function CommitteesChamberCells({ chamber, className }: { readonly chamber: CommitteeChamberFilter; readonly className?: string }) {
  const { i18n } = useLingui()
  return (
    <div role="group" aria-label={t`Filtru cameră`} className={cn('grid grid-cols-3 gap-1.5 sm:flex', className)}>
      {CHAMBER_CELLS.map((cell) => {
        const isActive = chamber === cell.value
        return (
          <Link
            key={cell.value}
            to="."
            activeOptions={{ exact: true }}
            search={((previous: Record<string, unknown>) => mergeListSearch(previous, committeesAddressPatch({ chamber: cell.value }))) as never}
            replace
            resetScroll={false}
            aria-current={isActive ? 'true' : undefined}
            className={cn(CELL, isActive && CELL_ACTIVE)}
          >
            <span className="sm:hidden">{i18n._(cell.short)}</span>
            <span className="hidden sm:inline">{i18n._(cell.label)}</span>
          </Link>
        )
      })}
    </div>
  )
}

const TYPE_OPTIONS: readonly { readonly value: CommitteeTypeFilter; readonly label: MessageDescriptor }[] = [
  { value: 'all', label: msg`Toate tipurile` },
  { value: 'permanent', label: msg`Permanente` },
  { value: 'special', label: msg`Speciale` },
  { value: 'joint', label: msg({ message: 'Comune', context: 'committee type' }) },
]

export function CommitteesTypeSelect({
  tip,
  update,
  className,
}: {
  readonly tip: CommitteeTypeFilter
  readonly update: CommitteesSearchUpdate
  readonly className?: string
}) {
  const { i18n } = useLingui()
  return (
    <ChoiceSelect
      label={t`Filtru tip de comisie`}
      value={tip}
      groups={[{ options: TYPE_OPTIONS.map((option) => ({ value: option.value, label: i18n._(option.label) })) }]}
      onChange={(next) => update(committeesAddressPatch({ tip: next as CommitteeTypeFilter }))}
      triggerClassName={cn(SELECT_TRIGGER, className)}
    />
  )
}

/** "Legislatura 2024", or "Toate legislaturile". */
function committeesLegislatureLabel(legislature: string): string {
  return legislature === COMMITTEES_ALL_LEGISLATURES ? t`Toate legislaturile` : t`Legislatura ${legislature}`
}

/** Eleven choices, the latest legislature first: a dropdown under a mouse, the phone's own picker on touch. */
export function CommitteesLegislatureSelect({
  legislatura,
  update,
  className,
}: {
  readonly legislatura: string
  readonly update: CommitteesSearchUpdate
  readonly className?: string
}) {
  const groups = [
    { options: COMMITTEE_LEGISLATURE_YEARS.map((year) => ({ value: year, label: committeesLegislatureLabel(year) })) },
    { options: [{ value: COMMITTEES_ALL_LEGISLATURES, label: committeesLegislatureLabel(COMMITTEES_ALL_LEGISLATURES) }] },
  ]
  return (
    <ChoiceSelect
      label={t`Filtru legislatură`}
      value={legislatura}
      groups={groups}
      onChange={(next) => update(committeesAddressPatch({ legislatura: next }))}
      triggerClassName={cn(SELECT_TRIGGER, className)}
    />
  )
}

/** Design A's control line: the search, the chamber cells, then the type and the legislature (one line from `lg`). */
export function CommitteesListControls({ search, update }: { readonly search: ResolvedCommitteesListSearch; readonly update: CommitteesSearchUpdate }) {
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      <CommitteesNameSearch committed={search.q} update={update} className="lg:flex-1" />
      <CommitteesChamberCells chamber={search.chamber} />
      {/* On a phone the legislature keeps its words whole and the type takes the rest of the row. */}
      <div className="flex gap-2">
        <CommitteesTypeSelect tip={search.tip} update={update} className="min-w-0 flex-1 sm:w-44 sm:flex-none" />
        <CommitteesLegislatureSelect legislatura={search.legislatura} update={update} className="w-auto shrink-0 sm:w-48" />
      </div>
    </div>
  )
}

/** The list's source, said once, and its caveats behind one marker. */
export function CommitteesSourceLine() {
  return (
    <div className="flex items-center gap-1.5 lg:justify-end">
      <ParliamentListSourceLine>
        <Trans>
          Sursa: <span className="text-foreground">cdep.ro</span> și <span className="text-foreground">senat.ro</span>
        </Trans>
      </ParliamentListSourceLine>
      <HubInfoNote label={t`Despre această listă`}>
        <span className="block">
          <Trans>Lista este cea publicată de Camera Deputaților (cdep.ro) și de Senat (senat.ro), cu denumirile și tipurile de acolo.</Trans>
        </span>
        <span className="block">
          <Trans>
            O comisie comună a celor două Camere poate apărea de două ori, o dată la fiecare Cameră: fiecare o publică în lista ei, iar aici are câte o
            pagină pentru fiecare.
          </Trans>
        </span>
        <span className="block">
          <Trans>Unele comisii nu au tipul publicat. Ele apar ca „Tip nepublicat” și nu intră la filtrul de tip.</Trans>
        </span>
      </HubInfoNote>
    </div>
  )
}
