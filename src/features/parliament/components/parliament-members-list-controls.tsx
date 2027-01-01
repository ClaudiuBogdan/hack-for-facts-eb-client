import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { ParliamentGroup } from '@/schemas/parliament'
import { useMembersListUpdate, useParliamentConstituencies, useParliamentSeats } from '../hooks/use-parliament-members-list'
import {
  chamberPatch,
  compareGroups,
  countiesForChamber,
  countyLabel,
  GROUP_SWATCH_CLASS,
  MEMBERS_LIST_CHAMBERS,
  toAddressPatch,
  toggleCountyPatch,
  toggleGroupPatch,
  type MembersListChamber,
  type MembersListPatch,
  type MembersListState,
} from '../lib/members-list-state'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '../lib/group-colors'
import { ChamberMark, mergeListSearch } from './parliament-list-kit'

/**
 * The list's controls in one row that wraps (design A): the name, the chamber, the county, the group. Each shows its
 * own state, so there are no chips and no sheet. The chamber is a set of links; the others change the address in
 * place (replace, keep the scroll, keep the language).
 */

// One height for every control in the row: 44 px for a finger, 40 px for a mouse (`pointer-fine`), whatever the width.
const CONTROL = 'h-11 pointer-fine:h-10'
const TRIGGER = cn(
  CONTROL,
  'inline-flex min-w-0 items-center justify-between gap-2 whitespace-nowrap rounded-sm border border-foreground/25 bg-background px-3 text-sm transition-colors hover:border-foreground/60',
)
// A choice in a list: 44 px on a phone. The list's own highlight is the page's accent (black); a quiet one instead.
const OPTION = 'min-h-11 data-[selected=true]:bg-muted data-[selected=true]:text-foreground pointer-fine:min-h-0'

/** A link that changes the list's keys in place: a filter choice or a page, an address a crawler can follow. */
export function MembersListLink({
  patch,
  className,
  children,
  current,
  label,
  replace = true,
}: {
  readonly patch: MembersListPatch
  readonly className?: string
  readonly children: ReactNode
  readonly current?: 'page' | 'true'
  readonly label?: string
  /** A filter replaces the address in place (default); a page is a step the back button returns from (`false`). */
  readonly replace?: boolean
}) {
  return (
    <Link
      to="/parlament/grupuri"
      activeOptions={{ exact: true }}
      search={((previous: Readonly<Record<string, unknown>>) => mergeListSearch(previous, toAddressPatch(patch))) as never}
      replace={replace}
      resetScroll={false}
      className={className}
      aria-current={current}
      aria-label={label}
    >
      {children}
    </Link>
  )
}

/** The name search: the address follows the typing after a short rest; a change made elsewhere comes back into the field. */
export function MembersNameSearch({ value, onCommit, className }: { readonly value: string; readonly onCommit: (value: string) => void; readonly className?: string }) {
  const [draft, setDraft] = useState(value)
  const lastCommitted = useRef(value)
  // The latest handler, so a re-render of the page does not restart the rest.
  const commit = useRef(onCommit)
  commit.current = onCommit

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
      commit.current(next)
    }, 300)
    return () => window.clearTimeout(handle)
  }, [draft])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label={t`Caută după nume`}
        placeholder={t`Caută un nume…`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        // 16 px on a phone, so the browser does not zoom into the field.
        className={cn(
          CONTROL,
          'w-full rounded-sm border border-foreground/25 bg-background pl-9 text-base text-foreground placeholder:text-muted-foreground hover:border-foreground/60 sm:text-sm [&::-webkit-search-cancel-button]:hidden',
          draft ? 'pr-11' : 'pr-3',
        )}
      />
      {draft ? (
        <button
          type="button"
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            onCommit('')
          }}
          aria-label={t`Șterge căutarea`}
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

/** The chamber, as three links in a row; the current one is filled. */
export function MembersChamberSwitch({ state, className }: { readonly state: MembersListState; readonly className?: string }) {
  const choices: readonly { readonly value: MembersListChamber | undefined; readonly key: string }[] = [
    { value: undefined, key: 'all' },
    ...MEMBERS_LIST_CHAMBERS.map((value) => ({ value, key: value })),
  ]
  return (
    <div role="group" aria-label={t`Camera`} className={cn('inline-flex gap-px overflow-hidden rounded-sm border border-foreground/25 bg-foreground/25', className)}>
      {choices.map((choice) => {
        const current = state.chamber === choice.value
        return (
          <MembersListLink
            key={choice.key}
            patch={chamberPatch(state, choice.value)}
            current={current ? 'true' : undefined}
            className={cn(
              CONTROL,
              'inline-flex flex-1 items-center justify-center whitespace-nowrap px-3 text-sm transition-colors',
              current ? 'bg-foreground font-medium text-background' : 'bg-background text-foreground hover:bg-muted',
            )}
          >
            {choice.value === undefined ? t`Toate` : choice.value === 'camera' ? t`Camera Deputaților` : t`Senat`}
          </MembersListLink>
        )
      })}
    </div>
  )
}

/** What a control with several choices shows when closed: its name, the one choice, or the first and how many more. */
function pickedText(name: string, labels: readonly string[]): string {
  if (labels.length === 0) return name
  const [first] = labels
  return labels.length === 1 ? (first ?? name) : `${first ?? ''} +${String(labels.length - 1)}`
}

/**
 * A picker's search field and options, or, when its list failed to load, the words for it and a retry: there is nothing
 * to search then, and a button has no place inside a list of options. The keyboard is put on the retry, as opening the
 * panel would, and on the panel itself while the list is read again.
 */
function PickerChoices({
  label,
  failure,
  onRetry,
  children,
}: {
  readonly label: string
  readonly failure?: string | undefined
  readonly onRetry?: (() => void) | undefined
  readonly children: ReactNode
}) {
  if (failure === undefined) return <Command label={label}>{children}</Command>
  return (
    <div className="space-y-2 px-3 py-4 text-sm text-muted-foreground">
      <p role="alert">{failure}</p>
      <button
        type="button"
        autoFocus
        onClick={(event) => {
          event.currentTarget.closest<HTMLElement>('[role="dialog"]')?.focus()
          onRetry?.()
        }}
        className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground hover:bg-muted pointer-fine:min-h-9"
      >
        {t`Reîncearcă`}
      </button>
    </div>
  )
}

/**
 * The county: where a reader finds who represents them ("Găsește reprezentantul" before). Every constituency of the
 * legislature, with the mandates a pick would list; several can be picked. `find=1` (today's link) opens it on arrival
 * and then leaves the address. The seats the source gives no constituency are said, not hidden.
 */
export function MembersCountyPicker({
  state,
  ready,
  className,
}: {
  readonly state: MembersListState
  /** The page above the control has its height (the groups read answered): only then can `find=1` bring it into view. */
  readonly ready: boolean
  readonly className?: string
}) {
  const constituencies = useParliamentConstituencies()
  const seats = useParliamentSeats()
  const update = useMembersListUpdate()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const asked = state.find
  useEffect(() => {
    if (!asked || !ready) return
    // The control is far down the page (two screens on a phone): bring it near the top, under the section bar, so the
    // list opens below it where the reader is.
    const box = trigger.current?.getBoundingClientRect()
    if (box) window.scrollTo({ top: Math.max(0, box.top + window.scrollY - 120) })
    setOpen(true)
    update({ find: undefined })
    // Once, on arrival with `find=1`, when the page above has its height.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, ready])

  const counties = constituencies.data ? countiesForChamber(constituencies.data, state.chamber) : []
  const nameOf = (slug: string): string => {
    const county = counties.find((entry) => entry.slug === slug)
    return county ? countyLabel(county.name) : slug
  }
  const labels = state.judet.map(nameOf)
  const unplaced = seats.data?.filter((seat) => seat.constituencyName === null && (state.chamber === undefined || seat.chamber === state.chamber)).length ?? 0

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        ref={trigger}
        data-members-county-control=""
        className={cn(TRIGGER, state.judet.length > 0 && 'border-foreground/60 font-medium', className)}
        aria-label={state.judet.length > 0 ? t`Județ: ${labels.join(', ')}` : t`Alege județul`}
      >
        <span className="truncate">{pickedText(t`Județ`, labels)}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,24rem)] p-0" aria-label={t`Județe`}>
        <PickerChoices
          label={t`Județe`}
          failure={constituencies.isError && !constituencies.data ? t`Lista județelor nu a putut fi încărcată.` : undefined}
          onRetry={() => void constituencies.refetch()}
        >
          <CommandInput placeholder={t`Caută un județ…`} className="h-11 text-base pointer-fine:h-10 sm:text-sm" />
          <CommandList className="max-h-64">
            {constituencies.data ? (
              <CommandEmpty>{t`Niciun județ potrivit.`}</CommandEmpty>
            ) : (
              <p className="px-3 py-4 text-sm text-muted-foreground">{t`Se încarcă județele…`}</p>
            )}
            <CommandGroup>
              {counties.map((county) => {
                const picked = state.judet.includes(county.slug)
                const label = countyLabel(county.name)
                return (
                  <CommandItem key={county.slug} value={`${label} ${county.slug}`} onSelect={() => update(toggleCountyPatch(state, county.slug))} className={OPTION}>
                    <Check aria-hidden="true" className={cn('text-foreground', picked ? 'opacity-100' : 'opacity-0')} />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <span className="text-xs tabular-nums text-muted-foreground" title={t({ message: 'Mandate', context: 'county picker: the number of mandates' })}>
                      {county.mandates}
                    </span>
                    {picked ? <span className="sr-only">{t`(ales)`}</span> : null}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
          {constituencies.data ? (
            <p className="border-t px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {t`Cifra de lângă fiecare județ este numărul de mandate din listă.`}
              {unplaced > 0
                ? ` ${plural(unplaced, {
                    one: '# loc ocupat azi nu are o circumscripție în datele publicate; îl găsești după nume sau după grup.',
                    few: '# locuri ocupate azi nu au o circumscripție în datele publicate; le găsești după nume sau după grup.',
                    other: '# de locuri ocupate azi nu au o circumscripție în datele publicate; le găsești după nume sau după grup.',
                  })}`
                : null}
            </p>
          ) : null}
        </PickerChoices>
      </PopoverContent>
    </Popover>
  )
}

/** The group: the groups of each chamber shown, under the chamber's name, with their seats. Picked groups are of one chamber. */
export function MembersGroupPicker({
  state,
  groups,
  onRetry,
  className,
}: {
  readonly state: MembersListState
  readonly groups: readonly ParliamentGroup[] | undefined
  /** Given when the groups failed to load. */
  readonly onRetry?: () => void
  readonly className?: string
}) {
  const update = useMembersListUpdate()
  const known = groups ?? []
  const labels = state.grup.map((id) => known.find((group) => group.groupId === id)?.name ?? id)
  const chambers: readonly MembersListChamber[] = state.chamber ? [state.chamber] : MEMBERS_LIST_CHAMBERS
  return (
    <Popover>
      <PopoverTrigger
        className={cn(TRIGGER, state.grup.length > 0 && 'border-foreground/60 font-medium', className)}
        aria-label={state.grup.length > 0 ? t`Grup: ${labels.join(', ')}` : t`Alege grupul`}
      >
        <span className="truncate">{pickedText(t`Grup`, labels)}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,24rem)] p-0" aria-label={t`Grupuri`}>
        <PickerChoices label={t`Grupuri`} failure={!groups && onRetry ? t`Grupurile nu au putut fi încărcate.` : undefined} onRetry={onRetry}>
          <CommandInput placeholder={t`Caută un grup…`} className="h-11 text-base pointer-fine:h-10 sm:text-sm" />
          <CommandList className="max-h-72">
            {groups ? (
              <CommandEmpty>{t`Niciun grup potrivit.`}</CommandEmpty>
            ) : (
              <p className="px-3 py-4 text-sm text-muted-foreground">{t`Se încarcă grupurile…`}</p>
            )}
            {groups
              ? chambers.map((chamber) => (
                  <CommandGroup key={chamber} heading={<ChamberMark chamber={chamber} className="text-xs" />}>
                    {known
                      .filter((group) => group.chamber === chamber)
                      .sort((left, right) => compareGroups({ groupId: left.groupId, count: left.memberCount }, { groupId: right.groupId, count: right.memberCount }))
                      .map((group) => {
                        const picked = state.grup.includes(group.groupId)
                        return (
                          <CommandItem
                            key={group.groupId}
                            value={`${group.name} ${group.groupId}`}
                            onSelect={() => update(toggleGroupPatch(state, group.groupId))}
                            className={OPTION}
                          >
                            <Check aria-hidden="true" className={cn('text-foreground', picked ? 'opacity-100' : 'opacity-0')} />
                            <span aria-hidden="true" className={GROUP_SWATCH_CLASS} style={{ backgroundColor: group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }} />
                            <span className="min-w-0 flex-1 truncate">{group.name}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">{group.memberCount}</span>
                            {picked ? <span className="sr-only">{t`(ales)`}</span> : null}
                          </CommandItem>
                        )
                      })}
                  </CommandGroup>
                ))
              : null}
          </CommandList>
          {groups ? (
            <p className="border-t px-3 py-2 text-xs leading-relaxed text-muted-foreground" data-members-group-count-note>
              {t`Cifra de lângă fiecare grup este numărul de locuri ocupate azi; lista numără și mandatele încheiate, deci poate avea mai multe rânduri.`}
            </p>
          ) : null}
        </PickerChoices>
      </PopoverContent>
    </Popover>
  )
}
