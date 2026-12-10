import { useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentGroup, ParliamentHubData } from '@/schemas/parliament'
import { useParliamentSeats } from '../hooks/use-parliament-members-list'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { formatSeatSharePercent } from '../lib/formatting'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '../lib/group-colors'
import { computeHemicycleLayout, sortHemicyclePositionsLeftToRight } from '../lib/hemicycle-layout'
import {
  compareGroups,
  countyLabel,
  GROUP_SWATCH_CLASS,
  isMembersListFiltered,
  isUnaffiliatedGroupId,
  MEMBERS_LIST_CHAMBERS,
  orderSeatsForHemicycle,
  seatMatches,
  type MembersListChamber,
  type MembersListQuery,
  type MembersListSeat,
} from '../lib/members-list-state'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { PARLIAMENT_ROW_CLASS, PARLIAMENT_ROWS_CLASS } from '../lib/parliament-main-theme'
import { ChamberMark } from './parliament-list-kit'

/**
 * "Grupuri parlamentare" (design A, with design C's hemicycle; owner, 9 Dec 2026): both chambers side by side
 * (stacked on a phone). Each has its seats held today, the hemicycle with a name on every seat (one open read of the
 * current seats, `parliamentSeats`), the majority, and a row per group that opens the group's page.
 *
 * The hemicycle replaces the main page's seat strip: the strip showed the same proportion in the same colours, so it
 * would say one fact twice. What the strip had and the hemicycle does not, the mark at half, is the majority line in
 * words. The hemicycle adds what the strip could not: who sits in each seat, the way to their page, and which seats
 * the list's filter holds ("N / M evidențiate").
 */

const NOTE_CLASS = 'mt-3 text-xs leading-relaxed text-muted-foreground'
// One box for both chambers' pictures (and their pending twin): the rows under them start level, side by side.
const PICTURE_BOX = 'mx-auto aspect-[15/8] w-full max-w-md'

const groupColor = (group: Pick<ParliamentGroup, 'color'>): string => group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR

function sortedGroups(groups: readonly ParliamentGroup[]): readonly ParliamentGroup[] {
  return [...groups].sort((left, right) => compareGroups({ groupId: left.groupId, count: left.memberCount }, { groupId: right.groupId, count: right.memberCount }))
}

/** The id of the note that says the unaffiliated members are not a group: their row points to it. */
const UNAFFILIATED_NOTE_ID = 'parlament-membri-neafiliati-nota'

/**
 * A chamber's groups, each row opening the group's page: the main page's rows. The unaffiliated members are not a
 * group (owner rule): their row comes last, as plain text (no group page, no share of the seats), marked to the note.
 */
function GroupRows({ groups, seats, labelledBy }: { readonly groups: readonly ParliamentGroup[]; readonly seats: number; readonly labelledBy: string }) {
  const locale = useParliamentLocale()
  return (
    <ul aria-labelledby={labelledBy} className={cn('mt-3', PARLIAMENT_ROWS_CLASS)}>
      {groups.map((group) =>
        isUnaffiliatedGroupId(group.groupId) ? (
          <li key={group.groupId} data-members-group={group.groupId} data-seats={group.memberCount} data-unaffiliated="">
            <div className={cn(PARLIAMENT_ROW_CLASS, 'min-h-11 items-center py-2 hover:bg-transparent pointer-fine:min-h-0')} aria-describedby={UNAFFILIATED_NOTE_ID}>
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className={GROUP_SWATCH_CLASS} style={{ backgroundColor: groupColor(group) }} />
                <span className="truncate text-sm text-muted-foreground">
                  {group.name}
                  <span aria-hidden="true">*</span>
                </span>
              </span>
              <span className="whitespace-nowrap text-right text-sm tabular-nums">
                <span className="font-semibold text-foreground">{group.memberCount}</span>
                <span aria-hidden="true" className="ml-2 inline-block w-10" />
              </span>
            </div>
          </li>
        ) : (
          <li key={group.groupId} data-members-group={group.groupId} data-seats={group.memberCount}>
            <Link
              to="/parlament/grupuri/$groupId"
              params={{ groupId: group.groupId }}
              search={parliamentSiteKeys as never}
              className={cn(PARLIAMENT_ROW_CLASS, 'min-h-11 items-center py-2 pointer-fine:min-h-0')}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className={GROUP_SWATCH_CLASS} style={{ backgroundColor: groupColor(group) }} />
                <span className="truncate text-sm text-foreground group-hover:underline group-hover:underline-offset-4">{group.name}</span>
              </span>
              <span className="whitespace-nowrap text-right text-sm tabular-nums">
                <span className="font-semibold text-foreground">{group.memberCount}</span>
                <span className="ml-2 inline-block w-10 text-xs text-muted-foreground">{formatSeatSharePercent(group.memberCount, seats, locale)}</span>
              </span>
            </Link>
          </li>
        ),
      )}
    </ul>
  )
}

/** A seat named. `filter` is the list's filter when it was picked: a new filter drops the pick, so the count comes back. */
type Picked = { readonly seat: MembersListSeat; readonly pinned: boolean; readonly filter: string }

const filterKey = (query: MembersListQuery): string => JSON.stringify([query.q, query.chamber ?? '', query.grup, query.judet])

/**
 * The seats of one chamber, one dot each, coloured by group and laid out by the app's geometry, group by group as the
 * rows list them. A dot names its member: on hover with a mouse (a click opens the page), on a tap on a touch screen
 * (the dots are too small to be the link: the tap shows the name, and the name under the picture is the 44 px link).
 * The dots are not tab stops: the group rows and the list below are the keyboard's way to the same people.
 */
function SeatsHemicycle({ chamber, seats, query }: { readonly chamber: MembersListChamber; readonly seats: readonly MembersListSeat[]; readonly query: MembersListQuery }) {
  const router = useRouter()
  const navigate = useNavigate()
  const siteKeys = parliamentSiteKeys(useSearch({ strict: false }) as Readonly<Record<string, unknown>>)
  const lang = siteKeys.lang
  const [pick, setPicked] = useState<Picked | null>(null)
  const currentFilter = filterKey(query)
  const picked = pick?.filter === currentFilter ? pick : null
  const lastPointer = useRef<string>('mouse')

  const ordered = useMemo(() => orderSeatsForHemicycle(seats), [seats])
  const layout = useMemo(() => computeHemicycleLayout(ordered.length), [ordered.length])
  const slots = useMemo(() => sortHemicyclePositionsLeftToRight(layout.positions), [layout])
  const hrefs = useMemo(
    () => ordered.map((seat) => router.buildLocation({ to: '/parlament/membri/$memberId', params: { memberId: seat.memberId }, search: (lang ? { lang } : {}) as never }).href),
    [ordered, router, lang],
  )
  const filtered = isMembersListFiltered(query)
  const lit = useMemo(() => (filtered ? new Set(ordered.filter((seat) => seatMatches(seat, query)).map((seat) => seat.memberId)) : null), [filtered, ordered, query])

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    lastPointer.current = event.pointerType
  }
  const onSeatClick = (event: MouseEvent<Element>, seat: MembersListSeat) => {
    if (lastPointer.current === 'touch') {
      // A dot is a few pixels on a phone: the tap names the seat; the name below is the link. The same seat again lets go.
      event.preventDefault()
      setPicked(picked?.pinned && picked.seat.memberId === seat.memberId ? null : { seat, pinned: true, filter: currentFilter })
      return
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void navigate({ to: '/parlament/membri/$memberId', params: { memberId: seat.memberId }, search: siteKeys as never })
  }

  const label = plural(ordered.length, { one: '# loc ocupat', few: '# locuri ocupate', other: '# de locuri ocupate' })
  const litCount = lit?.size ?? 0
  return (
    <div data-members-hemicycle={chamber}>
      <p className="sr-only">{lit ? t`Hemiciclul: ${label}, ${litCount} evidențiate de filtrul listei.` : t`Hemiciclul: ${label}.`}</p>
      <div className={PICTURE_BOX}>
        <svg
          viewBox={layout.viewBox}
          preserveAspectRatio="xMidYMax meet"
          aria-hidden="true"
          className="block size-full"
          onPointerDown={onPointerDown}
          onPointerLeave={() => setPicked((current) => (current?.pinned ? current : null))}
          // A tap on the picture between the seats lets the named seat go.
          onClick={(event) => {
            if (event.target === event.currentTarget) setPicked(null)
          }}
        >
          {ordered.map((seat, index) => {
            const position = layout.positions[slots[index] ?? index]
            if (!position) return null
            const dim = lit !== null && !lit.has(seat.memberId)
            const isPicked = picked?.seat.memberId === seat.memberId
            return (
              <a
                key={seat.memberId}
                href={hrefs[index]}
                tabIndex={-1}
                data-seat={seat.memberId}
                onClick={(event) => onSeatClick(event, seat)}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'touch') setPicked({ seat, pinned: false, filter: currentFilter })
                }}
              >
                <circle
                  cx={position.x}
                  cy={position.y}
                  r={layout.seatRadius}
                  fill={seat.color}
                  strokeWidth={isPicked ? 0.5 : 0.15}
                  // In dark mode a light outline: AUR's #111 would vanish into the dark background.
                  className={cn('cursor-pointer transition-opacity', isPicked ? 'stroke-foreground' : 'stroke-background dark:stroke-foreground/40', dim && 'opacity-20')}
                />
              </a>
            )
          })}
        </svg>
      </div>
      {/* A seat named by a tap is announced; one named by a passing mouse is not (it would speak on every hover). */}
      <p className="sr-only" aria-live="polite" data-members-seat-announce>
        {picked?.pinned ? `${picked.seat.fullName} · ${picked.seat.groupName}` : ''}
      </p>
      {/* One line, always there: the seat named, or what the filter lights, or how to name a seat. Nothing moves. */}
      <div className="mt-1 flex min-h-11 items-center justify-center text-center text-xs text-muted-foreground">
        {picked ? (
          <Link
            to="/parlament/membri/$memberId"
            params={{ memberId: picked.seat.memberId }}
            search={siteKeys as never}
            className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 underline-offset-4 hover:underline"
          >
            <span aria-hidden="true" className={GROUP_SWATCH_CLASS} style={{ backgroundColor: picked.seat.color }} />
            <span className="truncate">
              <span className="font-medium text-foreground">{picked.seat.fullName}</span>
              {` · ${picked.seat.groupName}`}
              {picked.seat.constituencyName ? ` · ${countyLabel(picked.seat.constituencyName)}` : null}
            </span>
            <span aria-hidden="true">→</span>
          </Link>
        ) : lit ? (
          <span className="tabular-nums" data-members-lit={litCount}>
            <Trans>
              <span className="font-semibold text-foreground">{litCount}</span> / {ordered.length} evidențiate
            </Trans>
          </span>
        ) : (
          <span>{t`Alege un loc ca să vezi cine îl ocupă.`}</span>
        )}
      </div>
    </div>
  )
}

/** The hemicycle's place while the seats load: the same picture in grey, so nothing below moves when it arrives. */
function HemicyclePending({ seats }: { readonly seats: number }) {
  const layout = useMemo(() => computeHemicycleLayout(seats), [seats])
  return (
    <div aria-hidden="true">
      <div className={PICTURE_BOX}>
        <svg viewBox={layout.viewBox} preserveAspectRatio="xMidYMax meet" className="block size-full animate-pulse">
          {layout.positions.map((position, index) => (
            <circle key={index} cx={position.x} cy={position.y} r={layout.seatRadius} className="fill-muted" />
          ))}
        </svg>
      </div>
      <div className="mt-1 min-h-11" />
    </div>
  )
}

function ChamberSeats({
  chamber,
  hub,
  seats,
  seatsState,
  query,
}: {
  readonly chamber: MembersListChamber
  readonly hub: ParliamentHubData
  readonly seats: readonly MembersListSeat[] | undefined
  readonly seatsState: { readonly isError: boolean; readonly retry: () => void }
  readonly query: MembersListQuery
}) {
  const held = hub.memberCountByChamber[chamber]
  const groups = sortedGroups(hub.groups.filter((group) => group.chamber === chamber))
  const headingId = `parlament-membri-${chamber}`
  const chamberSeats = useMemo(() => seats?.filter((seat) => seat.chamber === chamber), [seats, chamber])
  const majority = Math.floor(held / 2) + 1
  return (
    <div className="min-w-0" data-members-chamber={chamber} data-seats={held}>
      <h3 id={headingId} className={cn(HUB_CAPTION_CLASS, 'flex flex-wrap items-baseline gap-x-2')}>
        <ChamberMark chamber={chamber} />
        <span className="font-normal tabular-nums text-muted-foreground">{plural(held, { one: '# loc ocupat', few: '# locuri ocupate', other: '# de locuri ocupate' })}</span>
      </h3>
      <div className="mt-3">
        {chamberSeats ? (
          chamberSeats.length === 0 ? (
            <p className="border-y border-border/70 py-4 text-sm text-muted-foreground">{t`Niciun loc în lista servită.`}</p>
          ) : (
            <SeatsHemicycle chamber={chamber} seats={chamberSeats} query={query} />
          )
        ) : seatsState.isError ? (
          <div className="py-4">
            <p className="text-sm text-muted-foreground">{t`Locurile cu numele parlamentarilor nu s-au încărcat.`}</p>
            <button
              type="button"
              onClick={seatsState.retry}
              className="mt-2 inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted pointer-fine:min-h-9"
            >
              {t`Încearcă din nou`}
            </button>
          </div>
        ) : (
          <HemicyclePending seats={held} />
        )}
      </div>
      <p className="text-xs tabular-nums text-muted-foreground">
        <span className="font-semibold text-foreground">{majority}</span>{' '}
        {plural(majority, { one: 'loc pentru majoritate', few: 'locuri pentru majoritate', other: 'de locuri pentru majoritate' })}
      </p>
      <GroupRows groups={groups} seats={held} labelledBy={headingId} />
    </div>
  )
}

/** The seats of both chambers, with the three states of the groups read told apart; the seats read has its own. */
export function MembersSeatsSection({
  hub,
  hubState,
  query,
}: {
  readonly hub: ParliamentHubData | undefined
  readonly hubState: { readonly isLoading: boolean; readonly isError: boolean; readonly retry: () => void }
  readonly query: MembersListQuery
}) {
  const seats = useParliamentSeats()
  if (hub) {
    if (hub.groups.length === 0) return <p className="border-y border-border/70 py-4 text-sm text-muted-foreground">{t`Niciun grup parlamentar în lista servită.`}</p>
    return (
      <>
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 sm:gap-8">
          {MEMBERS_LIST_CHAMBERS.map((chamber) => (
            <ChamberSeats key={chamber} chamber={chamber} hub={hub} seats={seats.data} seatsState={{ isError: seats.isError, retry: () => void seats.refetch() }} query={query} />
          ))}
        </div>
        {hub.groups.some((group) => isUnaffiliatedGroupId(group.groupId)) ? (
          <p id={UNAFFILIATED_NOTE_ID} className={NOTE_CLASS}>
            <span aria-hidden="true">* </span>
            {t`Parlamentarii neafiliați nu formează un grup; sunt numărați separat.`}
          </p>
        ) : null}
      </>
    )
  }
  if (hubState.isError) return <HubLoadError onRetry={hubState.retry} />
  return hubState.isLoading ? <HubPending rows={8} /> : null
}
