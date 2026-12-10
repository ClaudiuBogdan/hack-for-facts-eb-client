import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Check } from 'lucide-react'
import { useParliamentFreshness, useParliamentHub } from '@/features/parliament/hooks/use-parliament-data'
import { formatSeatSharePercent, formatSyncDate, getChamberLabel } from '@/features/parliament/lib/formatting'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '@/features/parliament/lib/group-colors'
import { computeHemicycleLayout, sortHemicyclePositionsLeftToRight } from '@/features/parliament/lib/hemicycle-layout'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentGroup, ParliamentHubData } from '@/schemas/parliament'
import { LIST_CLASS, ROW_CLASS } from './main-page.head'
import { isUnaffiliated, sortGroups, StateLink, toggleGroupPatch, type Chamber, type GroupsState } from './tab-grupuri.state'

/**
 * Who sits where: the seats each group holds in each chamber, from the hub's groups read (the seats held today).
 * No roster is read here: the picture and the figures need only the count per group.
 */

export const CHAMBERS: readonly Chamber[] = ['camera', 'senat']

export type ChamberSeats = {
  readonly chamber: Chamber
  /** Seats held today. */
  readonly seats: number
  /** Half of the seats held, plus one: the figure today's page prints under its hemicycle. */
  readonly majority: number
  /** Largest first, the unaffiliated members last. */
  readonly groups: readonly ParliamentGroup[]
  /** The groups proper: the unaffiliated members are not one. */
  readonly groupCount: number
}

export function chamberSeats(hub: ParliamentHubData, chamber: Chamber): ChamberSeats {
  const groups = sortGroups(hub.groups.filter((group) => group.chamber === chamber))
  const seats = hub.memberCountByChamber[chamber]
  return { chamber, seats, majority: Math.floor(seats / 2) + 1, groups, groupCount: groups.filter((group) => !isUnaffiliated(group)).length }
}

/** The hub's groups read, the one today's main page makes. */
export function useSeats() {
  const { data, isLoading, isError, refetch } = useParliamentHub()
  return { hub: data, isLoading, isError, retry: () => void refetch() }
}

export const groupColor = (group: Pick<ParliamentGroup, 'color'>): string => group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR

export const UNAFFILIATED_NOTE = 'Parlamentarii neafiliați nu formează un grup; sunt numărați separat.'

export function Swatch({ group, className }: { readonly group: Pick<ParliamentGroup, 'color'>; readonly className?: string }) {
  return <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-[2px]', className)} style={{ backgroundColor: groupColor(group) }} />
}

/** The chamber's name and its seats held, over a strip or a list. */
export function ChamberCaption({ seats, id }: { readonly seats: ChamberSeats; readonly id?: string }) {
  return (
    <h3 id={id} className={HUB_CAPTION_CLASS}>
      {getChamberLabel(seats.chamber)}
      <span className="ml-2 font-normal tabular-nums text-muted-foreground">
        {seats.seats} {countedNoun(seats.seats, 'loc ocupat', 'locuri ocupate')}
      </span>
    </h3>
  )
}

/**
 * The proportion at a glance: one segment per group, as wide as its seats, with a mark at half. `picked` dims the
 * groups not picked. The rows beside it say the same in words and figures, so the strip is hidden from a reader.
 */
export function SeatStrip({ seats, picked }: { readonly seats: ChamberSeats; readonly picked?: readonly string[] }) {
  const pickedIds = picked ?? []
  const dim = pickedIds.some((id) => seats.groups.some((group) => group.groupId === id))
  return (
    <div aria-hidden="true">
      <div className="relative">
        <div className="flex h-2.5 gap-px">
          {seats.groups.map((group) => (
            <span
              key={group.groupId}
              className={cn('transition-opacity', dim && !pickedIds.includes(group.groupId) && 'opacity-25')}
              style={{ width: `${(group.memberCount / seats.seats) * 100}%`, backgroundColor: groupColor(group) }}
            />
          ))}
        </div>
        <span className="absolute -inset-y-1 left-1/2 w-px bg-foreground" />
      </div>
    </div>
  )
}

export function MajorityLine({ seats, className }: { readonly seats: ChamberSeats; readonly className?: string }) {
  return (
    <p className={cn('text-xs tabular-nums text-muted-foreground', className)}>
      <span className="font-semibold text-foreground">{seats.majority}</span> {countedNoun(seats.majority, 'loc', 'locuri')} pentru majoritate
    </p>
  )
}

function SeatsFigure({ group, seats }: { readonly group: ParliamentGroup; readonly seats: number }) {
  return (
    <span className="whitespace-nowrap text-right text-sm tabular-nums">
      <span className="font-semibold text-foreground">{group.memberCount}</span>
      <span className="ml-2 inline-block w-10 text-xs text-muted-foreground">{formatSeatSharePercent(group.memberCount, seats)}</span>
    </span>
  )
}

/** A chamber's groups, each row opening the group's page: the main page's rows, 44 px tall on a phone. */
export function GroupLinkRows({ seats, labelledBy, className }: { readonly seats: ChamberSeats; readonly labelledBy?: string; readonly className?: string }) {
  return (
    <ul aria-labelledby={labelledBy} className={cn(LIST_CLASS, className)}>
      {seats.groups.map((group) => (
        <li key={group.groupId}>
          <Link to="/parlament/grupuri/$groupId" params={{ groupId: group.groupId }} className={cn(ROW_CLASS, 'min-h-11 items-center py-2 sm:min-h-0')}>
            <span className="flex min-w-0 items-center gap-2.5">
              <Swatch group={group} />
              <span className="truncate text-sm text-foreground group-hover:underline group-hover:underline-offset-4">{group.name}</span>
            </span>
            <SeatsFigure group={group} seats={seats.seats} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * A chamber's groups as a filter: a row picks or drops its group in the list of members; the arrow at its end opens
 * the group's page. The groups of one chamber can be picked together.
 */
export function GroupFilterRows({
  seats,
  state,
  known,
  labelledBy,
  className,
}: {
  readonly seats: ChamberSeats
  readonly state: GroupsState
  readonly known: readonly ParliamentGroup[]
  readonly labelledBy?: string
  readonly className?: string
}) {
  return (
    <ul aria-labelledby={labelledBy} className={cn(LIST_CLASS, className)}>
      {seats.groups.map((group) => {
        const picked = state.grup.includes(group.groupId)
        return (
          <li key={group.groupId} className={cn('flex items-stretch', picked && 'bg-muted/60')}>
            <StateLink
              patch={toggleGroupPatch(state, group, known)}
              current={picked ? 'true' : undefined}
              title={picked ? `Scoate ${group.name} din filtru` : `Arată doar ${group.name}`}
              className={cn(ROW_CLASS, 'min-h-11 min-w-0 flex-1 items-center py-2 sm:min-h-0')}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Swatch group={group} />
                <span className={cn('truncate text-sm text-foreground', picked && 'font-semibold')}>{group.name}</span>
                {picked ? <Check aria-hidden="true" className="size-3.5 shrink-0 text-foreground" /> : null}
                {picked ? <span className="sr-only">(ales)</span> : null}
              </span>
              <SeatsFigure group={group} seats={seats.seats} />
            </StateLink>
            <Link
              to="/parlament/grupuri/$groupId"
              params={{ groupId: group.groupId }}
              aria-label={`Pagina ${isUnaffiliated(group) ? 'parlamentarilor neafiliați' : `grupului ${group.name}`}, ${getChamberLabel(group.chamber)}`}
              className="inline-flex w-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground sm:w-9"
            >
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The chamber as a hemicycle, one dot per seat held, coloured by group and laid out by the app's own geometry. The
 * dots carry no names: they are drawn from the count per group, so nothing is read past the groups. `open` dims
 * every other group.
 */
export function Hemicycle({ seats, picked = [], className }: { readonly seats: ChamberSeats; readonly picked?: readonly string[]; readonly className?: string }) {
  const owners = seats.groups.flatMap((group) => Array.from({ length: group.memberCount }, () => group))
  const layout = computeHemicycleLayout(owners.length)
  const order = sortHemicyclePositionsLeftToRight(layout.positions)
  const marked = seats.groups.filter((group) => picked.includes(group.groupId))
  const label = `${getChamberLabel(seats.chamber)}: ${String(seats.seats)} ${countedNoun(seats.seats, 'loc ocupat', 'locuri ocupate')}${marked.length > 0 ? `; evidențiate: ${marked.map((group) => `${group.name} ${String(group.memberCount)}`).join(', ')}` : ''}`
  return (
    <svg viewBox={layout.viewBox} preserveAspectRatio="xMidYMax meet" role="img" aria-label={label} className={cn('mx-auto block h-auto w-full', className)}>
      {owners.map((group, index) => {
        const position = layout.positions[order[index] ?? index]
        if (!position) return null
        return (
          <circle
            key={index}
            cx={position.x}
            cy={position.y}
            r={layout.seatRadius}
            fill={groupColor(group)}
            strokeWidth={0.15}
            className={cn('stroke-background transition-opacity', marked.length > 0 && !marked.includes(group) && 'opacity-25')}
          />
        )
      })}
    </svg>
  )
}

/**
 * Where the page's figures come from and when the tables were last loaded: the main page's source line, in its
 * words. Beside the title from `lg`, where it costs no height; at the foot of the page on a phone, where it would
 * push the list down. The load date is the API's (`lastLoadedAt`), never the time of the request.
 */
export function SourceLine({ className }: { readonly className?: string }) {
  const { data: hub } = useParliamentHub()
  const { data: freshness } = useParliamentFreshness()
  if (!hub) return null
  return (
    <p className={cn('text-sm text-muted-foreground lg:max-w-sm lg:text-right', className)}>
      {hub.legislature.label}. Surse:{' '}
      {hub.sources.map((source, index) => (
        <span key={source}>
          {index > 0 ? ', ' : null}
          <span className="font-medium text-foreground">{source}</span>
        </span>
      ))}
      {freshness?.lastLoadedAt ? `, date încărcate la ${formatSyncDate(freshness.lastLoadedAt)}` : null}
    </p>
  )
}
