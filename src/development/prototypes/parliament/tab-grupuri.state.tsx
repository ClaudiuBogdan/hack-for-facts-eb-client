import type { ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import type { ParliamentGroup, ParliamentMembersSearch } from '@/schemas/parliament'
import { useTabSearch } from './tabs.shared'

/**
 * The Grupuri tab's state, kept in the address under today's own keys (`q`, `chamber`, `grup`, `judet`, `page`,
 * `find`), so a link made on today's page reads the same here and the real page needs no new names. `vedere` is new
 * and belongs to variant C alone (its alphabetical list).
 */

export type Chamber = 'camera' | 'senat'

export type GroupsState = {
  /** The name typed, trimmed; empty when none. */
  readonly q: string
  readonly chamber: Chamber | undefined
  /** Group ids (`<slug>-<chamber>`), all of one chamber: see `toggleGroupPatch`. */
  readonly grup: readonly string[]
  /** County slugs. */
  readonly judet: readonly string[]
  readonly page: number
  /** Variant C: the alphabetical list in place of the groups. */
  readonly list: boolean
  /** `find=1`: today's "find my representative" link; here it opens the county list. */
  readonly find: boolean
}

export type GroupsPatch = {
  readonly q?: string | undefined
  readonly chamber?: Chamber | undefined
  readonly grup?: readonly string[] | undefined
  readonly judet?: readonly string[] | undefined
  readonly page?: number | undefined
  readonly vedere?: 'lista' | undefined
  readonly find?: undefined
}

/** One value or several: the address holds a lone value as text and several as a list (`useTabSearch` gives the list as JSON text). */
function readList(value: string | undefined): readonly string[] {
  if (!value) return []
  if (value.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
    } catch {
      return []
    }
  }
  return [value]
}

export function useGroupsState(): GroupsState {
  const search = useTabSearch()
  const page = Number(search.page)
  return {
    q: search.q?.trim() ?? '',
    chamber: search.chamber === 'camera' || search.chamber === 'senat' ? search.chamber : undefined,
    grup: readList(search.grup),
    judet: readList(search.judet),
    page: Number.isInteger(page) && page > 1 ? page : 1,
    list: search.vedere === 'lista',
    find: search.find === '1',
  }
}

/** A patch as the address stores it: an empty text, an empty list and page one are left out. */
function toSearch(patch: GroupsPatch): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch }
  if ('q' in patch) out.q = patch.q ? patch.q : undefined
  if ('grup' in patch) out.grup = patch.grup && patch.grup.length > 0 ? (patch.grup.length === 1 ? patch.grup[0] : [...patch.grup]) : undefined
  if ('judet' in patch) out.judet = patch.judet && patch.judet.length > 0 ? (patch.judet.length === 1 ? patch.judet[0] : [...patch.judet]) : undefined
  if ('page' in patch) out.page = patch.page && patch.page > 1 ? patch.page : undefined
  return out
}

/** Changes the tab's keys from a control (a field, a list): replaces the entry and keeps the scroll, as today's page does. */
export function useSetGroupsState(): (patch: GroupsPatch) => void {
  const navigate = useNavigate()
  return (patch) => {
    void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...toSearch(patch) })) as never, replace: true, resetScroll: false })
  }
}

/** A link that changes the tab's keys and keeps the rest (the variant included). */
export function StateLink({
  patch,
  className,
  children,
  current,
  label,
  title,
}: {
  readonly patch: GroupsPatch
  readonly className?: string
  readonly children: ReactNode
  readonly current?: 'page' | 'true'
  readonly label?: string
  readonly title?: string
}) {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return (
    <Link to="." search={{ ...search, ...toSearch(patch) } as never} hash="" replace resetScroll={false} className={className} aria-current={current} aria-label={label} title={title}>
      {children}
    </Link>
  )
}

/** The members read for a state, as today's page asks it. */
export function membersSearch(state: GroupsState, pageSize: number): ParliamentMembersSearch {
  return {
    ...(state.q ? { q: state.q } : {}),
    ...(state.chamber ? { chamber: state.chamber } : {}),
    ...(state.grup.length > 0 ? { grup: [...state.grup] } : {}),
    ...(state.judet.length > 0 ? { judet: [...state.judet] } : {}),
    page: state.page,
    pageSize,
  }
}

export const isFiltered = (state: GroupsState): boolean => state.q !== '' || state.chamber !== undefined || state.grup.length > 0 || state.judet.length > 0

/** Everything a filter can hold, emptied. */
export const CLEAR_FILTERS: GroupsPatch = { q: undefined, chamber: undefined, grup: undefined, judet: undefined, page: undefined }

// The unaffiliated members come as an entry of the groups list; its id starts with this. They are not a group.
const UNAFFILIATED_ID = /^neafiliat/
export const isUnaffiliated = (group: Pick<ParliamentGroup, 'groupId'>): boolean => UNAFFILIATED_ID.test(group.groupId)

/** Largest first; the unaffiliated members last. */
export function sortGroups(groups: readonly ParliamentGroup[]): readonly ParliamentGroup[] {
  return [...groups].sort((left, right) => Number(isUnaffiliated(left)) - Number(isUnaffiliated(right)) || right.memberCount - left.memberCount)
}

/**
 * Picking a group. The members read matches a group by its name and takes the chamber from the groups picked only
 * when they share one, so groups of both chambers at once would bring the other chamber's namesakes too. Here the
 * groups picked always belong to one chamber: a group of the other chamber starts the selection again, and the
 * chamber is set with it, where the reader can see it.
 */
export function toggleGroupPatch(state: GroupsState, group: Pick<ParliamentGroup, 'groupId' | 'chamber'>, known: readonly ParliamentGroup[]): GroupsPatch {
  const chamberOf = (id: string): Chamber | undefined => known.find((entry) => entry.groupId === id)?.chamber
  const kept = state.grup.filter((id) => chamberOf(id) === group.chamber)
  const next = kept.includes(group.groupId) ? kept.filter((id) => id !== group.groupId) : [...kept, group.groupId]
  return { grup: next, chamber: next.length > 0 ? group.chamber : state.chamber, page: undefined }
}

/** Changing the chamber drops the groups picked: they belong to the chamber left behind. */
export const chamberPatch = (chamber: Chamber | undefined): GroupsPatch => ({ chamber, grup: undefined, page: undefined })

export function toggleCountyPatch(state: GroupsState, slug: string): GroupsPatch {
  return { judet: state.judet.includes(slug) ? state.judet.filter((entry) => entry !== slug) : [...state.judet, slug], page: undefined }
}

/**
 * A county as a reader writes it. The source prints them in capitals ("BISTRIŢA-NĂSĂUD"); here only the case
 * changes ("Bistriţa-Năsăud"), the letters stay the source's.
 */
export function countyLabel(name: string): string {
  return name.toLocaleLowerCase('ro').replace(/(^|[\s-])(\p{L})/gu, (_match, lead: string, letter: string) => `${lead}${letter.toLocaleUpperCase('ro')}`)
}
