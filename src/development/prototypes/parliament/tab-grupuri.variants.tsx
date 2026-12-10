import { useEffect, useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useParliamentMembers } from '@/features/parliament/hooks/use-parliament-data'
import { formatSeatSharePercent, getChamberLabel } from '@/features/parliament/lib/formatting'
import { countedNoun, formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentGroup, ParliamentHubData } from '@/schemas/parliament'
import { LIST_CLASS } from './main-page.head'
import { TabPage } from './tabs.shared'
import { CHAMBERS, ChamberCaption, chamberSeats, GroupFilterRows, GroupLinkRows, Hemicycle, MajorityLine, SeatStrip, SourceLine, Swatch, UNAFFILIATED_NOTE, useSeats, type ChamberSeats } from './tab-grupuri.composition'
import {
  ChamberSwitch,
  CountyList,
  CountyPicker,
  DirectoryList,
  EndedMark,
  FilterChips,
  InlineFilters,
  ListLoadError,
  NameSearch,
  publishedName,
  RowsPending,
  useDirectory,
  type Directory,
} from './tab-grupuri.directory'
import { CLEAR_FILTERS, countyLabel, isUnaffiliated, StateLink, toggleGroupPatch, useGroupsState, useSetGroupsState, type Chamber, type GroupsState } from './tab-grupuri.state'

/** The three designs of the Grupuri tab. Each is the shared frame (`TabPage`) and, under it, its own order of the same parts. */

const SECTION_TITLE = 'text-xl font-semibold tracking-tight text-foreground'
const NOTE_CLASS = 'mt-3 text-xs leading-relaxed text-muted-foreground'

const hasUnaffiliated = (hub: ParliamentHubData): boolean => hub.groups.some(isUnaffiliated)

/** One chamber's seats: the caption, the strip with the mark at half, the majority, the groups (each opens its page). */
function ChamberBlock({ seats, idPrefix }: { readonly seats: ChamberSeats; readonly idPrefix: string }) {
  const headingId = `${idPrefix}-${seats.chamber}`
  return (
    <div className="min-w-0">
      <ChamberCaption seats={seats} id={headingId} />
      <div className="mt-3">
        <SeatStrip seats={seats} />
      </div>
      <MajorityLine seats={seats} className="mt-2" />
      <GroupLinkRows seats={seats} labelledBy={headingId} className="mt-3" />
    </div>
  )
}

/** The seats of both chambers side by side (stacked on a phone), with the three states of the read told apart. */
function SeatsOfBothChambers({ idPrefix }: { readonly idPrefix: string }) {
  const { hub, isLoading, isError, retry } = useSeats()
  if (hub) {
    if (hub.groups.length === 0) return <p className="border-y border-border/70 py-4 text-sm text-muted-foreground">Niciun grup parlamentar în lista servită.</p>
    return (
      <>
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          {CHAMBERS.map((chamber) => (
            <ChamberBlock key={chamber} seats={chamberSeats(hub, chamber)} idPrefix={idPrefix} />
          ))}
        </div>
        {hasUnaffiliated(hub) ? <p className={NOTE_CLASS}>{UNAFFILIATED_NOTE}</p> : null}
      </>
    )
  }
  if (isError) return <HubLoadError onRetry={retry} />
  return isLoading ? <HubPending rows={8} /> : null
}

/**
 * A: the groups first, then the list. The tab is called "Grupuri", and today its groups are under twenty rows of
 * members; here the seats of both chambers open the page (the main page's strip and rows, with the majority), and the
 * list of deputies and senators follows with every filter in one row.
 */
export function GroupsFirst() {
  const state = useGroupsState()
  const setState = useSetGroupsState()
  const { hub } = useSeats()
  const directory = useDirectory(state)
  return (
    <TabPage section="grupuri" aside={<SourceLine className="max-lg:hidden" />}>
      <section aria-labelledby="tg-a-groups">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 id="tg-a-groups" className={SECTION_TITLE}>
            Grupuri parlamentare
          </h2>
          {/* On a phone the list is two screens down: one tap brings it. */}
          <Link to="." search={((previous: Record<string, unknown>) => previous) as never} hash="tg-a-list" className={cn(SHOW_MORE_CLASS, 'mt-0 sm:hidden')}>
            Caută un parlamentar<span aria-hidden="true">&nbsp;↓</span>
          </Link>
        </div>
        <div className="mt-4">
          <SeatsOfBothChambers idPrefix="tg-a" />
        </div>
      </section>
      <section aria-labelledby="tg-a-list-title" id="tg-a-list" className="mt-12 scroll-mt-16">
        <h2 id="tg-a-list-title" className={SECTION_TITLE}>
          Deputați și senatori
        </h2>
        <div className="mt-4">
          <InlineFilters state={state} hub={hub} onSearch={(q) => setState({ q, page: undefined })} />
        </div>
        <DirectoryList state={state} directory={directory} hub={hub} className="mt-2" />
      </section>
      <SourceLine className="mt-10 lg:hidden" />
    </TabPage>
  )
}

/** The filters of the working list on a phone: the chamber, the groups and the county, in a sheet from the bottom. */
function FiltersSheet({ state, hub, directory }: { readonly state: GroupsState; readonly hub: ParliamentHubData | undefined; readonly directory: Directory }) {
  const setState = useSetGroupsState()
  const [open, setOpen] = useState(false)
  const asked = state.find
  useEffect(() => {
    // `find=1` on a phone: the county list is in this sheet.
    if (!asked || window.matchMedia('(min-width: 1024px)').matches) return
    setOpen(true)
    setState({ find: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])
  const count = (state.chamber ? 1 : 0) + state.grup.length + state.judet.length
  const chambers: readonly Chamber[] = state.chamber ? [state.chamber] : CHAMBERS
  const total = directory.shown?.total
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={count > 0 ? `Filtre, ${String(count)} active` : 'Filtre'}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-sm border border-foreground/25 bg-background px-3 text-sm transition-colors hover:border-foreground/60 lg:hidden"
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Filtre
        {count > 0 ? <span className="inline-flex size-5 items-center justify-center rounded-full bg-foreground text-xs font-medium tabular-nums text-background">{count}</span> : null}
      </SheetTrigger>
      <SheetContent side="bottom" className="flex max-h-[85vh] flex-col gap-0 p-0" closeClassName="right-2 top-2 inline-flex size-11 items-center justify-center">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>Filtre</SheetTitle>
          <SheetDescription className="sr-only">Camera, grupul și județul după care se filtrează lista parlamentarilor.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
          <section aria-labelledby="tg-b-sheet-chamber">
            <h3 id="tg-b-sheet-chamber" className={HUB_CAPTION_CLASS}>
              Camera
            </h3>
            <ChamberSwitch state={state} className="mt-2 flex w-full" />
          </section>
          <section aria-labelledby="tg-b-sheet-county">
            <h3 id="tg-b-sheet-county" className={HUB_CAPTION_CLASS}>
              Județ
            </h3>
            <CountyList state={state} className="mt-2 h-auto rounded-sm border border-foreground/25" />
          </section>
          {hub ? (
            <section aria-labelledby="tg-b-sheet-group">
              <h3 id="tg-b-sheet-group" className={HUB_CAPTION_CLASS}>
                Grup
              </h3>
              {chambers.map((chamber) => {
                const seats = chamberSeats(hub, chamber)
                return (
                  <div key={chamber} className="mt-3">
                    {state.chamber ? null : <p className="text-xs text-muted-foreground">{getChamberLabel(chamber)}</p>}
                    <GroupFilterRows seats={seats} state={state} known={hub.groups} className="mt-1.5" />
                  </div>
                )
              })}
              {hasUnaffiliated(hub) ? <p className={NOTE_CLASS}>{UNAFFILIATED_NOTE}</p> : null}
            </section>
          ) : null}
        </div>
        <div className="flex items-center gap-4 border-t px-5 py-3">
          <SheetClose className="inline-flex h-11 flex-1 items-center justify-center rounded-sm bg-foreground px-4 text-sm font-medium text-background">
            {total === undefined ? 'Arată lista' : `Arată ${formatParliamentTotal(total)} ${countedNoun(total, 'mandat', 'mandate')}`}
          </SheetClose>
          {count > 0 ? (
            <StateLink patch={{ chamber: undefined, grup: undefined, judet: undefined, page: undefined }} className="inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline">
              Șterge filtrele
            </StateLink>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/**
 * B: the working list. The name search is the first thing under the title and stays under the section bar while the
 * list scrolls (in place of today's floating bar, which covered the section bar). From `lg` the groups stand beside
 * the list as its filter, with their seats; on a phone the filters are a sheet and the groups follow the list.
 */
export function WorkingList() {
  const state = useGroupsState()
  const setState = useSetGroupsState()
  const { hub, isLoading, isError, retry } = useSeats()
  const directory = useDirectory(state)
  return (
    <TabPage section="grupuri" aside={<SourceLine className="max-lg:hidden" />}>
      {/* Pinned under the section bar (48 px tall, one layer above): the two never overlap. */}
      <div className="sticky top-12 z-10 border-b bg-background/95 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <NameSearch value={state.q} onCommit={(q) => setState({ q, page: undefined })} className="flex-1" />
          <ChamberSwitch state={state} className="hidden lg:inline-flex" />
          <CountyPicker state={state} findBelowLg={false} className="hidden w-40 lg:inline-flex" />
          <FiltersSheet state={state} hub={hub} directory={directory} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside aria-labelledby="tg-b-rail" className="hidden min-w-0 lg:col-span-4 lg:block">
          <h2 id="tg-b-rail" className={SECTION_TITLE}>
            Grupuri parlamentare
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Alege un grup ca să-i vezi membrii; săgeata deschide pagina grupului.</p>
          {hub ? (
            <>
              {CHAMBERS.map((chamber) => {
                const seats = chamberSeats(hub, chamber)
                const headingId = `tg-b-rail-${chamber}`
                return (
                  <div key={chamber} className="mt-6">
                    <ChamberCaption seats={seats} id={headingId} />
                    <div className="mt-3">
                      <SeatStrip seats={seats} picked={state.grup} />
                    </div>
                    <MajorityLine seats={seats} className="mt-2" />
                    <GroupFilterRows seats={seats} state={state} known={hub.groups} labelledBy={headingId} className="mt-3" />
                  </div>
                )
              })}
              {hasUnaffiliated(hub) ? <p className={NOTE_CLASS}>{UNAFFILIATED_NOTE}</p> : null}
            </>
          ) : isError ? (
            <div className="mt-4">
              <HubLoadError onRetry={retry} />
            </div>
          ) : isLoading ? (
            <HubPending rows={8} className="mt-4" />
          ) : null}
        </aside>
        <div className="min-w-0 lg:col-span-8">
          <FilterChips state={state} hub={hub} className="mb-1 mt-1 lg:hidden" />
          <DirectoryList state={state} directory={directory} hub={hub} />
        </div>
      </div>
      <section aria-labelledby="tg-b-groups" className="mt-12 lg:hidden">
        <h2 id="tg-b-groups" className={SECTION_TITLE}>
          Grupuri parlamentare
        </h2>
        <div className="mt-4">
          <SeatsOfBothChambers idPrefix="tg-b" />
        </div>
      </section>
      <SourceLine className="mt-10 lg:hidden" />
    </TabPage>
  )
}

/** The members of one group, read when the group is opened: one filtered page of the same list, a hundred rows at most. */
function GroupRoster({ group }: { readonly group: ParliamentGroup }) {
  const { data, isLoading, isError, refetch } = useParliamentMembers({ grup: [group.groupId], page: 1, pageSize: 100 })
  const pageLabel = isUnaffiliated(group) ? 'Pagina parlamentarilor neafiliați' : 'Pagina grupului'
  if (!data) {
    if (isError) return <ListLoadError onRetry={() => void refetch()} />
    return isLoading ? <RowsPending rows={6} /> : null
  }
  const whole = data.total <= data.members.length
  const ended = data.members.filter((member) => member.isCurrent === false).length
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <p className="text-sm tabular-nums text-muted-foreground">
          {whole ? (
            <>
              {formatParliamentTotal(data.total)} {countedNoun(data.total, 'mandat', 'mandate')}
              {ended > 0 ? `, din care ${String(ended)} ${ended === 1 ? 'încheiat' : 'încheiate'}` : null}
            </>
          ) : (
            <>
              Primele {data.members.length} din {formatParliamentTotal(data.total)} {countedNoun(data.total, 'mandat', 'mandate')}; restul sunt pe pagina grupului
            </>
          )}
        </p>
        <Link to="/parlament/grupuri/$groupId" params={{ groupId: group.groupId }} className={cn(SHOW_MORE_CLASS, 'mt-0')}>
          {pageLabel}
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      </div>
      {data.members.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Niciun mandat în lista servită.</p>
      ) : (
        <ul className="mt-1 gap-x-8 sm:columns-2">
          {data.members.map((member) => (
            <li key={member.memberId} className="break-inside-avoid">
              <Link
                to="/parlament/membri/$memberId"
                params={{ memberId: member.memberId }}
                className="group flex min-h-11 items-center justify-between gap-3 border-b border-border/50 px-1 py-1.5 transition-colors hover:bg-muted/40 sm:min-h-0"
              >
                <span className="min-w-0 text-sm text-foreground">
                  <span className="group-hover:underline group-hover:underline-offset-4">{publishedName(member)}</span>
                  {member.isCurrent === false ? <EndedMark className="ml-2 align-middle" /> : null}
                </span>
                {member.judetName ? <span className="shrink-0 text-xs text-muted-foreground">{countyLabel(member.judetName)}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * A group as a row that opens in place: its seats and share, and, opened, its members. Several can be open: opening
 * one closes no other, so the row a reader clicked stays where it was.
 */
function GroupDisclosure({ group, seats, open, state, known }: { readonly group: ParliamentGroup; readonly seats: ChamberSeats; readonly open: boolean; readonly state: GroupsState; readonly known: readonly ParliamentGroup[] }) {
  const setState = useSetGroupsState()
  const panelId = useId()
  return (
    <li>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setState({ ...toggleGroupPatch(state, group, known), chamber: seats.chamber })}
          className={cn('group grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-1 py-2.5 text-left transition-colors hover:bg-muted/40', open && 'bg-muted/40')}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Swatch group={group} />
            <span className={cn('truncate text-sm text-foreground', open && 'font-semibold')}>{group.name}</span>
          </span>
          <span className="flex items-center gap-3 whitespace-nowrap text-sm tabular-nums">
            <span>
              <span className="font-semibold text-foreground">{group.memberCount}</span>
              <span className="sr-only"> {countedNoun(group.memberCount, 'loc', 'locuri')}</span>
              <span className="ml-2 inline-block w-10 text-right text-xs text-muted-foreground">{formatSeatSharePercent(group.memberCount, seats.seats)}</span>
            </span>
            <ChevronDown aria-hidden="true" className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
          </span>
        </button>
      </h3>
      {open ? (
        <div id={panelId} className="px-1 pb-5 pt-2">
          <GroupRoster group={group} />
        </div>
      ) : null}
    </li>
  )
}

/**
 * C: group by group. A chamber at a time: its hemicycle (drawn from the seats per group, so no roster is read) and
 * its groups as rows that open in place to their members. A name or a county turns the page into the plain list,
 * across both chambers; so does "all, in alphabetical order".
 */
export function GroupByGroup() {
  const state = useGroupsState()
  const setState = useSetGroupsState()
  const { hub, isLoading, isError, retry } = useSeats()
  const asList = state.list || state.q !== '' || state.judet.length > 0
  const firstOpen = hub?.groups.find((group) => state.grup.includes(group.groupId))
  const chamber: Chamber = firstOpen?.chamber ?? state.chamber ?? 'camera'
  // Leaving the groups for the list: the open group and its chamber are the groups view's, not a filter the reader chose.
  const leaveGroups = { grup: undefined, chamber: undefined } as const
  return (
    <TabPage section="grupuri" aside={<SourceLine className="max-lg:hidden" />}>
      <InlineFilters
        state={state}
        hub={hub}
        withChamberAndGroup={asList}
        countyExtra={asList ? undefined : leaveGroups}
        onSearch={(q) => setState(asList ? { q, page: undefined } : { q, page: undefined, ...leaveGroups })}
      />
      {asList ? (
        <PlainList state={state} hub={hub} />
      ) : hub ? (
        <>
          <div role="group" aria-label="Camera" className="mt-6 grid grid-cols-2 border-b">
            {CHAMBERS.map((entry) => {
              const seats = chamberSeats(hub, entry)
              const current = entry === chamber
              return (
                <StateLink
                  key={entry}
                  patch={{ chamber: entry, grup: undefined, page: undefined }}
                  current={current ? 'true' : undefined}
                  className={cn('-mb-px flex min-h-14 flex-col justify-center border-b-2 px-1 py-2 transition-colors', current ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
                >
                  <span className="text-sm font-semibold sm:text-base">{getChamberLabel(entry)}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {seats.seats} {countedNoun(seats.seats, 'loc ocupat', 'locuri ocupate')}
                    <span className="max-sm:hidden">
                      {' '}
                      · {seats.groupCount} {countedNoun(seats.groupCount, 'grup', 'grupuri')}
                    </span>
                  </span>
                </StateLink>
              )
            })}
          </div>
          <ChamberGroups seats={chamberSeats(hub, chamber)} state={state} known={hub.groups} />
        </>
      ) : isError ? (
        <div className="mt-6">
          <HubLoadError onRetry={retry} />
        </div>
      ) : isLoading ? (
        <HubPending rows={10} className="mt-6" />
      ) : null}
      <SourceLine className="mt-10 lg:hidden" />
    </TabPage>
  )
}

/** Variant C's list: read only when it is shown, so the groups view asks for no members until a group is opened. */
function PlainList({ state, hub }: { readonly state: GroupsState; readonly hub: ParliamentHubData | undefined }) {
  const directory = useDirectory(state)
  return (
    <>
      <StateLink patch={{ ...CLEAR_FILTERS, vedere: undefined }} className={cn(SHOW_MORE_CLASS, 'mt-1')}>
        <span aria-hidden="true">←&nbsp;</span>Înapoi la grupuri
      </StateLink>
      <DirectoryList state={state} directory={directory} hub={hub} />
    </>
  )
}

function ChamberGroups({ seats, state, known }: { readonly seats: ChamberSeats; readonly state: GroupsState; readonly known: readonly ParliamentGroup[] }) {
  const open = seats.groups.filter((group) => state.grup.includes(group.groupId))
  const openSeats = open.reduce((sum, group) => sum + group.memberCount, 0)
  return (
    <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-12">
      {/* Beside the groups from `lg`, and staying in view under the section bar while an opened group is read. */}
      <div className="min-w-0 lg:sticky lg:top-16 lg:col-span-5 lg:self-start">
        <Hemicycle seats={seats} picked={state.grup} className="max-w-md" />
        <MajorityLine seats={seats} className="mt-3 text-center" />
        {/* The seats of the rows opened, added up: whether they reach the majority is read off the two lines. The
            line names no "groups": one of the rows opened may be the unaffiliated members. */}
        {open.length > 1 ? (
          <p className="mt-1 text-center text-xs tabular-nums text-muted-foreground" aria-live="polite">
            <span className="font-semibold text-foreground">{openSeats}</span> {countedNoun(openSeats, 'loc evidențiat', 'locuri evidențiate')}
          </p>
        ) : null}
      </div>
      <div className="min-w-0 lg:col-span-7">
        <h2 className="sr-only">Grupurile din {getChamberLabel(seats.chamber)}</h2>
        <ul className={LIST_CLASS}>
          {seats.groups.map((group) => (
            <GroupDisclosure key={group.groupId} group={group} seats={seats} open={open.includes(group)} state={state} known={known} />
          ))}
        </ul>
        {seats.groups.some(isUnaffiliated) ? <p className={NOTE_CLASS}>{UNAFFILIATED_NOTE}</p> : null}
        <StateLink patch={{ vedere: 'lista', grup: undefined, chamber: undefined, page: undefined }} className={SHOW_MORE_CLASS}>
          Toți parlamentarii, în ordine alfabetică<span aria-hidden="true">&nbsp;→</span>
        </StateLink>
      </div>
    </div>
  )
}
