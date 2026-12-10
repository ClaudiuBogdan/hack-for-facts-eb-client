import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { useHoldLaterPage, usePagingGate, type PagingGateState } from '@/components/auth/use-paging-gate'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useParliamentJudete, useParliamentMembers } from '@/features/parliament/hooks/use-parliament-data'
import { getChamberLabel, getMemberChamberRoleLabel } from '@/features/parliament/lib/formatting'
import { resolveGroupColor } from '@/features/parliament/lib/group-colors'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { isAuthRequired } from '@/lib/api/auth-required'
import { getPaginationRange } from '@/lib/pagination-range'
import { cn } from '@/lib/utils'
import type { ParliamentGroup, ParliamentHubData, ParliamentMember } from '@/schemas/parliament'
import { LIST_CLASS } from './main-page.head'
import { Swatch } from './tab-grupuri.composition'
import {
  chamberPatch,
  CLEAR_FILTERS,
  countyLabel,
  isFiltered,
  membersSearch,
  sortGroups,
  StateLink,
  toggleCountyPatch,
  toggleGroupPatch,
  useSetGroupsState,
  type Chamber,
  type GroupsPatch,
  type GroupsState,
} from './tab-grupuri.state'

/**
 * The list of deputies and senators and its controls: the name search, the chamber, the county and the group. The
 * read is today's (`parliamentMembers`, twenty rows a page); a reader who is not signed in gets the first page.
 */

export const DIRECTORY_PAGE_SIZE = 20

// One height for every control in a row: 44 px on a phone, 40 px from `sm`.
const CONTROL = 'h-11 sm:h-10'
const TRIGGER = cn(CONTROL, 'inline-flex min-w-0 items-center justify-between gap-2 whitespace-nowrap rounded-sm border border-foreground/25 bg-background px-3 text-sm transition-colors hover:border-foreground/60')
// A choice in a list: 44 px on a phone. The list's own highlight is the page's accent (black here), which reads as "chosen"; a quiet one instead.
const OPTION = 'min-h-11 data-[selected=true]:bg-muted data-[selected=true]:text-foreground sm:min-h-0'
const QUIET_BUTTON = 'inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

/** The name search: the address follows the typing after a short rest; a change made elsewhere (filters cleared) comes back into the field. */
export function NameSearch({ value, onCommit, className }: { readonly value: string; readonly onCommit: (value: string) => void; readonly className?: string }) {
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
    if (next === value) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      onCommit(next)
    }, 300)
    return () => window.clearTimeout(handle)
  }, [draft, value, onCommit])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        aria-label="Caută după nume"
        placeholder="Caută un nume…"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        // 16 px on a phone, so the browser does not zoom into the field.
        className={cn(CONTROL, 'w-full rounded-sm border border-foreground/25 bg-background pl-9 text-base text-foreground placeholder:text-muted-foreground hover:border-foreground/60 sm:text-sm [&::-webkit-search-cancel-button]:hidden', draft ? 'pr-11' : 'pr-3')}
      />
      {draft ? (
        <button
          type="button"
          onClick={() => {
            lastCommitted.current = ''
            setDraft('')
            onCommit('')
          }}
          aria-label="Șterge căutarea"
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

/** The chamber, as three choices in a row: every one is a link, the current one is filled. */
export function ChamberSwitch({ state, className }: { readonly state: GroupsState; readonly className?: string }) {
  const choices: readonly { readonly value: Chamber | undefined; readonly label: string }[] = [
    { value: undefined, label: 'Toate' },
    { value: 'camera', label: getChamberLabel('camera') },
    { value: 'senat', label: getChamberLabel('senat') },
  ]
  return (
    <div role="group" aria-label="Camera" className={cn('inline-flex gap-px overflow-hidden rounded-sm border border-foreground/25 bg-foreground/25', className)}>
      {choices.map((choice) => {
        const current = state.chamber === choice.value
        return (
          <StateLink
            key={choice.label}
            patch={chamberPatch(choice.value)}
            current={current ? 'true' : undefined}
            className={cn(
              CONTROL,
              'inline-flex flex-1 items-center justify-center whitespace-nowrap px-3 text-sm transition-colors',
              current ? 'bg-foreground font-medium text-background' : 'bg-background text-foreground hover:bg-muted',
            )}
          >
            {choice.label}
          </StateLink>
        )
      })}
    </div>
  )
}

/**
 * The counties to choose from, with a search: more than eight choices, so the list scrolls and can be searched.
 * Several can be picked. The names come from the read today's page makes.
 */
export function CountyList({ state, extra, className }: { readonly state: GroupsState; readonly extra?: GroupsPatch; readonly className?: string }) {
  const { data: counties, isLoading, isError } = useParliamentJudete()
  const setState = useSetGroupsState()
  return (
    <Command label="Județe" className={className}>
      <CommandInput placeholder="Caută un județ…" className="h-11 text-base sm:h-10 sm:text-sm" />
      <CommandList className="max-h-64">
        {isLoading ? <p className="px-3 py-4 text-sm text-muted-foreground">Se încarcă județele…</p> : null}
        {isError ? <p className="px-3 py-4 text-sm text-muted-foreground">Lista județelor nu a putut fi încărcată.</p> : null}
        {counties ? <CommandEmpty>Niciun județ potrivit.</CommandEmpty> : null}
        <CommandGroup>
          {(counties ?? []).map((county) => {
            const picked = state.judet.includes(county.slug)
            return (
              <CommandItem key={county.slug} value={`${countyLabel(county.name)} ${county.slug}`} onSelect={() => setState({ ...toggleCountyPatch(state, county.slug), ...extra })} className={OPTION}>
                <Check aria-hidden="true" className={cn('text-foreground', picked ? 'opacity-100' : 'opacity-0')} />
                {countyLabel(county.name)}
                {picked ? <span className="sr-only">(ales)</span> : null}
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

/** What a control with several choices shows when closed: its name, the one choice, or the first and how many more. */
function pickedText(name: string, labels: readonly string[]): string {
  if (labels.length === 0) return name
  return labels.length === 1 ? labels[0] : `${labels[0]} +${String(labels.length - 1)}`
}

/**
 * The county: where a reader finds who represents them. `find=1` in the address (today's "Găsește reprezentantul"
 * link) opens the list on arrival and then leaves the address. `extra` rides along with a pick; `findBelowLg` is off
 * where a phone keeps the county list elsewhere (a sheet).
 */
export function CountyPicker({
  state,
  extra,
  findBelowLg = true,
  className,
}: {
  readonly state: GroupsState
  readonly extra?: GroupsPatch
  readonly findBelowLg?: boolean
  readonly className?: string
}) {
  const { data: counties } = useParliamentJudete()
  const setState = useSetGroupsState()
  const [open, setOpen] = useState(false)
  const asked = state.find
  useEffect(() => {
    if (!asked || (!findBelowLg && !window.matchMedia('(min-width: 1024px)').matches)) return
    setOpen(true)
    setState({ find: undefined })
    // Once, on arrival with `find=1`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])
  const labels = state.judet.map((slug) => countyLabel(counties?.find((county) => county.slug === slug)?.name ?? slug))
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(TRIGGER, state.judet.length > 0 && 'border-foreground/60 font-medium', className)} aria-label={state.judet.length > 0 ? `Județ: ${labels.join(', ')}` : 'Alege județul'}>
        <span className="truncate">{pickedText('Județ', labels)}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,24rem)] p-0" aria-label="Județe">
        <CountyList state={state} extra={extra} />
      </PopoverContent>
    </Popover>
  )
}

/** The group: the groups of each chamber under the chamber's name, with their seats. More than eight, so a search and a scroll. */
export function GroupPicker({ state, hub, className }: { readonly state: GroupsState; readonly hub: ParliamentHubData | undefined; readonly className?: string }) {
  const setState = useSetGroupsState()
  const groups = hub?.groups ?? []
  const labels = state.grup.map((id) => groups.find((group) => group.groupId === id)?.name ?? id)
  const chambers: readonly Chamber[] = state.chamber ? [state.chamber] : ['camera', 'senat']
  return (
    <Popover>
      <PopoverTrigger className={cn(TRIGGER, state.grup.length > 0 && 'border-foreground/60 font-medium', className)} aria-label={state.grup.length > 0 ? `Grup: ${labels.join(', ')}` : 'Alege grupul'}>
        <span className="truncate">{pickedText('Grup', labels)}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,24rem)] p-0" aria-label="Grupuri">
        <Command label="Grupuri">
          <CommandInput placeholder="Caută un grup…" className="h-11 text-base sm:h-10 sm:text-sm" />
          <CommandList className="max-h-72">
            {hub ? <CommandEmpty>Niciun grup potrivit.</CommandEmpty> : <p className="px-3 py-4 text-sm text-muted-foreground">Se încarcă grupurile…</p>}
            {chambers.map((chamber) => (
              <CommandGroup key={chamber} heading={getChamberLabel(chamber)}>
                {sortGroups(groups.filter((group) => group.chamber === chamber)).map((group: ParliamentGroup) => {
                  const picked = state.grup.includes(group.groupId)
                  return (
                    <CommandItem key={group.groupId} value={`${group.name} ${getChamberLabel(chamber)}`} onSelect={() => setState(toggleGroupPatch(state, group, groups))} className={OPTION}>
                      <Check aria-hidden="true" className={cn('text-foreground', picked ? 'opacity-100' : 'opacity-0')} />
                      <Swatch group={group} />
                      <span className="min-w-0 flex-1 truncate">{group.name}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{group.memberCount}</span>
                      {picked ? <span className="sr-only">(ales)</span> : null}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** The filters in force as words that can be dropped one by one: for a screen where the controls are in a sheet. */
export function FilterChips({ state, hub, className }: { readonly state: GroupsState; readonly hub: ParliamentHubData | undefined; readonly className?: string }) {
  const { data: counties } = useParliamentJudete()
  const chips: { readonly key: string; readonly label: string; readonly patch: GroupsPatch }[] = []
  if (state.q) chips.push({ key: 'q', label: `„${state.q}”`, patch: { q: undefined, page: undefined } })
  if (state.chamber) chips.push({ key: 'chamber', label: getChamberLabel(state.chamber), patch: chamberPatch(undefined) })
  for (const id of state.grup) {
    chips.push({ key: `grup-${id}`, label: hub?.groups.find((group) => group.groupId === id)?.name ?? id, patch: { grup: state.grup.filter((entry) => entry !== id), page: undefined } })
  }
  for (const slug of state.judet) {
    chips.push({ key: `judet-${slug}`, label: countyLabel(counties?.find((county) => county.slug === slug)?.name ?? slug), patch: toggleCountyPatch(state, slug) })
  }
  if (chips.length === 0) return null
  return (
    <ul aria-label="Filtre active" className={cn('flex flex-wrap gap-2', className)}>
      {chips.map((chip) => (
        <li key={chip.key}>
          <StateLink patch={chip.patch} label={`Elimină filtrul ${chip.label}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-foreground/25 px-3 text-sm text-foreground transition-colors hover:border-foreground/60 sm:min-h-8">
            <span className="max-w-48 truncate">{chip.label}</span>
            <X aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          </StateLink>
        </li>
      ))}
    </ul>
  )
}

/** A seat that has ended: a hollow mark and the plain words, as a status is shown here; never a tinted pill. */
export function EndedMark({ className }: { readonly className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-normal text-muted-foreground', className)}>
      <span aria-hidden="true" className="size-2 rounded-full border border-muted-foreground" />
      Mandat încheiat
    </span>
  )
}

/** The name as the chamber publishes it: family name first, which is also the order of the list. */
export const publishedName = (member: Pick<ParliamentMember, 'firstName' | 'lastName'>): string => `${member.lastName} ${member.firstName}`.trim()

// A member row carries the group's id and name, not its colour: the app's one colour table answers.
const groupColorOf = (member: Pick<ParliamentMember, 'groupId' | 'groupName'>): string => resolveGroupColor({ groupId: member.groupId, name: member.groupName })

const NAME_SPAN: Readonly<Record<string, string>> = { '11': 'sm:col-span-5', '10': 'sm:col-span-7', '01': 'sm:col-span-8', '00': 'sm:col-span-10' }

/**
 * One deputy or senator. The whole row opens the member's page; from `sm` the group is its own link to the group's
 * page. A column whose value the filter already fixes (the chamber, a single group) is left out: the fact is said
 * once, by the filter.
 */
function MemberRow({ member, showGroup, showChamber }: { readonly member: ParliamentMember; readonly showGroup: boolean; readonly showChamber: boolean }) {
  const county = member.judetName ? countyLabel(member.judetName) : null
  return (
    <li className="relative grid grid-cols-1 gap-x-4 px-1 py-2.5 transition-colors hover:bg-muted/40 sm:grid-cols-12 sm:items-center">
      <span className={cn('min-w-0', NAME_SPAN[`${showGroup ? '1' : '0'}${showChamber ? '1' : '0'}`])}>
        <Link to="/parlament/membri/$memberId" params={{ memberId: member.memberId }} className="text-sm font-medium text-foreground underline-offset-4 after:absolute after:inset-0 hover:underline">
          {publishedName(member)}
        </Link>
        {member.isCurrent === false ? <EndedMark className="ml-2 align-middle" /> : null}
      </span>
      <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground sm:contents sm:text-sm">
        {showGroup ? (
          <span className="flex min-w-0 items-center gap-2 sm:col-span-3">
            <GroupOfMember member={member} />
          </span>
        ) : null}
        {showGroup && county ? <span aria-hidden="true" className="sm:hidden">·</span> : null}
        <span className={cn('min-w-0 truncate sm:col-span-2', !county && 'max-sm:hidden')}>{county ?? '—'}</span>
        {showChamber ? (
          <>
            {showGroup || county ? <span aria-hidden="true" className="sm:hidden">·</span> : null}
            <span className="sm:col-span-2 sm:text-right">{getMemberChamberRoleLabel(member.chamber)}</span>
          </>
        ) : null}
      </span>
    </li>
  )
}

function GroupOfMember({ member }: { readonly member: ParliamentMember }) {
  if (!member.groupName) return <span className="max-sm:hidden">—</span>
  return (
    <>
      <MemberSwatch member={member} />
      {/* On a phone the row is one target; from `sm` the group is a link of its own, to the group's page. */}
      <span className="sm:hidden">{member.groupName}</span>
      <Link to="/parlament/grupuri/$groupId" params={{ groupId: member.groupId }} className="relative hidden min-w-0 truncate underline-offset-4 hover:text-foreground hover:underline sm:inline">
        {member.groupName}
      </Link>
    </>
  )
}

function MemberSwatch({ member }: { readonly member: ParliamentMember }) {
  return <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: groupColorOf(member) }} />
}

export function MemberRows({ members, showGroup, showChamber, className }: { readonly members: readonly ParliamentMember[]; readonly showGroup: boolean; readonly showChamber: boolean; readonly className?: string }) {
  return (
    <ul className={cn(LIST_CLASS, className)}>
      {members.map((member) => (
        <MemberRow key={member.memberId} member={member} showGroup={showGroup} showChamber={showChamber} />
      ))}
    </ul>
  )
}

/** Rows not read yet, as tall as the rows that replace them. */
export function RowsPending({ rows, className }: { readonly rows: number; readonly className?: string }) {
  return (
    <div aria-busy="true" aria-label="Se încarcă lista" className={cn(LIST_CLASS, className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-14 items-center px-1 sm:h-10">
          <div className="h-4 w-48 max-w-full animate-pulse rounded-sm bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

const PAGE_LINK = 'inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-sm border border-foreground/25 px-3 text-sm tabular-nums transition-colors hover:border-foreground/60 sm:h-9'
const PAGE_OFF = 'pointer-events-none border-border text-muted-foreground/60'

/**
 * The pages. A reader who is not signed in reads the first page: the sign-in control stands where the pages would
 * be (the site's own part). Until the browser knows the reader, nothing leads past the first page.
 */
function Pager({ page, totalPages, gate }: { readonly page: number; readonly totalPages: number; readonly gate: PagingGateState }) {
  if (totalPages <= 1) return null
  const held = gate === 'pending'
  return (
    <nav aria-label="Paginile listei" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm tabular-nums text-muted-foreground">
        Pagina <span className="font-semibold text-foreground">{page}</span> din {totalPages}
      </p>
      {gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : (
        <div className="flex items-center gap-1">
          {page > 1 ? (
            <StateLink patch={{ page: page - 1 }} label="Pagina anterioară" className={PAGE_LINK}>
              <ChevronLeft aria-hidden="true" className="size-4" />
            </StateLink>
          ) : (
            <span aria-hidden="true" className={cn(PAGE_LINK, PAGE_OFF)}>
              <ChevronLeft className="size-4" />
            </span>
          )}
          <span className="hidden items-center gap-1 sm:flex">
            {getPaginationRange(page, totalPages).map((item, index) =>
              item === 'ellipsis' ? (
                <span key={`gap-${String(index)}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">
                  …
                </span>
              ) : held && item > 1 ? (
                <span key={item} aria-hidden="true" className={cn(PAGE_LINK, PAGE_OFF)}>
                  {item}
                </span>
              ) : (
                <StateLink key={item} patch={{ page: item }} current={item === page ? 'page' : undefined} label={`Pagina ${String(item)}`} className={cn(PAGE_LINK, item === page && 'border-foreground bg-foreground font-medium text-background')}>
                  {item}
                </StateLink>
              ),
            )}
          </span>
          {page < totalPages && !held ? (
            <StateLink patch={{ page: page + 1 }} label="Pagina următoare" className={PAGE_LINK}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </StateLink>
          ) : (
            <span aria-hidden="true" className={cn(PAGE_LINK, PAGE_OFF)}>
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
      )}
    </nav>
  )
}

/** Today's read of the list, with the hold on the first page for a reader who is not signed in. */
export function useDirectory(state: GroupsState, pageSize: number = DIRECTORY_PAGE_SIZE) {
  const holdPage = useHoldLaterPage(state.page > 1)
  const query = useParliamentMembers(membersSearch(holdPage ? { ...state, page: 1 } : state, pageSize))
  const gate = usePagingGate({ hasMore: query.data !== undefined && query.data.page < query.data.totalPages, error: query.error })
  // The rows on screen stay while the next answer is on its way, so the list does not collapse under the controls.
  // They are another filter's rows: `stale` dims them and their count. A failed read shows none of them.
  const [kept, setKept] = useState(query.data)
  if (query.data && query.data !== kept) setKept(query.data)
  const shown = query.data ?? (query.isError ? undefined : kept)
  return { ...query, shown, stale: shown !== undefined && shown !== query.data, gate }
}

export type Directory = ReturnType<typeof useDirectory>

/** What the count counts, said once, behind the info mark. */
function MandatesNote({ hub }: { readonly hub: ParliamentHubData | undefined }) {
  return (
    <HubInfoNote label="Despre această listă">
      <p>Lista cuprinde mandate, nu locuri. Un parlamentar care a fost înlocuit rămâne în listă, cu mențiunea „Mandat încheiat”: voturile lui rămân ale lui.</p>
      {hub ? (
        <p>
          Locuri ocupate azi: {hub.memberCountByChamber.camera} în Camera Deputaților și {hub.memberCountByChamber.senat} în Senat.
        </p>
      ) : null}
      <p>Numele sunt scrise cum le publică cele două camere, cu numele de familie întâi.</p>
    </HubInfoNote>
  )
}

/**
 * The list itself: how many mandates the filters leave, the rows, the pages. Loading, an empty answer and a failed
 * read are three different things here: a failed read never says "there are none".
 */
export function DirectoryList({
  state,
  directory,
  hub,
  head,
  className,
}: {
  readonly state: GroupsState
  readonly directory: Directory
  readonly hub: ParliamentHubData | undefined
  /** In place of the count's line: a variant that says the count elsewhere. */
  readonly head?: ReactNode
  readonly className?: string
}) {
  const { shown, stale, isLoading, isError, error, refetch, gate } = directory
  const top = useRef<HTMLDivElement>(null)
  const page = state.page
  const firstPage = useRef(page)
  useEffect(() => {
    if (firstPage.current === page) return
    firstPage.current = page
    // A new page starts at its first row, under the pinned bars.
    top.current?.scrollIntoView({ block: 'start' })
  }, [page])
  const filtered = isFiltered(state)
  return (
    <div ref={top} className={cn('scroll-mt-28', className)}>
      {head ?? (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 sm:min-h-9">
          <p className={cn('text-sm text-muted-foreground transition-opacity', stale && 'opacity-50')} aria-live="polite" aria-busy={stale}>
            {shown ? (
              <>
                {shown.total > 0 ? (
                  <>
                    <span className="font-semibold tabular-nums text-foreground">{formatParliamentTotal(shown.total)}</span> {countedNoun(shown.total, 'mandat', 'mandate')}
                    {filtered ? ' găsite' : ', în ordine alfabetică'} <MandatesNote hub={hub} />
                  </>
                ) : null}
              </>
            ) : isLoading ? (
              'Se încarcă lista…'
            ) : null}
          </p>
          {filtered ? (
            <StateLink patch={CLEAR_FILTERS} className={QUIET_BUTTON}>
              Șterge filtrele
            </StateLink>
          ) : null}
        </div>
      )}
      {shown ? (
        shown.total === 0 ? (
          <div className="border-y border-border/70 py-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Niciun mandat nu corespunde filtrelor alese.</p>
            <p className="mt-1">Modifică filtrele sau caută alt nume.</p>
          </div>
        ) : (
          <>
            <MemberRows members={shown.members} showGroup={state.grup.length !== 1} showChamber={state.chamber === undefined} className={cn('transition-opacity', stale && 'opacity-50')} />
            {isError && isAuthRequired(error) ? <SignInToSeeMore state={gate === 'renew' ? 'renew' : 'sign-in'} className="mt-4" /> : <Pager page={shown.page} totalPages={shown.totalPages} gate={gate} />}
          </>
        )
      ) : isError && isAuthRequired(error) ? (
        // A later page the API refused: no retry brings it, signing in does.
        <SignInToSeeMore state={gate === 'renew' ? 'renew' : 'sign-in'} className="mt-2" />
      ) : isError ? (
        <ListLoadError onRetry={() => void refetch()} />
      ) : (
        <RowsPending rows={DIRECTORY_PAGE_SIZE} />
      )}
      {shown && isError && !isAuthRequired(error) ? <ListLoadError onRetry={() => void refetch()} className="mt-4" /> : null}
    </div>
  )
}

/** A failed read of the list, in today's words. */
export function ListLoadError({ onRetry, className }: { readonly onRetry: () => void; readonly className?: string }) {
  return (
    <div role="alert" className={cn('space-y-3 border-y border-border/70 py-4 text-sm text-muted-foreground', className)}>
      <p>
        <span className="font-medium text-foreground">Lista parlamentarilor nu a putut fi încărcată.</span> Serviciul de date nu a răspuns. Reîncearcă înainte de a concluziona că nu există membri pentru filtrele alese.
      </p>
      <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9">
        Reîncearcă
      </button>
    </div>
  )
}

/** The controls in one row that wraps: the name, the chamber, the county, the group. On a phone each takes a line it can be tapped on. */
export function InlineFilters({
  state,
  hub,
  withChamberAndGroup = true,
  countyExtra,
  onSearch,
}: {
  readonly state: GroupsState
  readonly hub: ParliamentHubData | undefined
  readonly withChamberAndGroup?: boolean
  readonly countyExtra?: GroupsPatch
  readonly onSearch: (q: string) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NameSearch value={state.q} onCommit={onSearch} className="w-full lg:w-auto lg:flex-1" />
      {withChamberAndGroup ? <ChamberSwitch state={state} className="w-full sm:w-auto" /> : null}
      <CountyPicker state={state} extra={countyExtra} className="flex-1 sm:w-40 sm:flex-none" />
      {withChamberAndGroup ? <GroupPicker state={state} hub={hub} className="flex-1 sm:w-40 sm:flex-none" /> : null}
    </div>
  )
}
