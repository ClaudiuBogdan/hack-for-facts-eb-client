/**
 * The Parlamentari list (`/parlament/grupuri`, design A, 9 Dec 2026): its data shapes, its state as the address holds
 * it, and the pure rules over both. No React here, so every rule is tested alone.
 *
 * Address keys are today's: `q`, `chamber`, `grup` (group ids), `judet` (county slugs), `page`, `find`. `pageSize` is
 * still accepted (an old link validates) but no longer read: the list is twenty rows a page (REMOVALS, Parlamentari).
 */

export type MembersListChamber = 'camera' | 'senat'

export const MEMBERS_LIST_CHAMBERS: readonly MembersListChamber[] = ['camera', 'senat']

/** Twenty rows a page, for everyone; a reader who is not signed in reads the first page only. */
export const MEMBERS_LIST_PAGE_SIZE = 20

/** One current seat, from `parliamentSeats`: what the hemicycle draws and names. */
export interface MembersListSeat {
  readonly memberId: string
  /** As the chamber publishes it (family name first). */
  readonly fullName: string
  readonly chamber: MembersListChamber
  /** The per-chamber group slug (`psd-camera_deputatilor`). */
  readonly groupId: string
  readonly groupName: string
  /** Null where the source gives the seat no constituency. */
  readonly constituencyName: string | null
  /** The app's colour for the group. */
  readonly color: string
}

/** A constituency of one chamber, from `parliamentConstituencies`. */
export interface MembersListConstituency {
  readonly name: string
  /** `foldSlug(name)`: the address's `judet` value. */
  readonly slug: string
  readonly chamber: MembersListChamber
  /** Seats held today. */
  readonly seats: number
  /** Every mandate of the legislature there, ended ones included: what the list counts. */
  readonly mandates: number
}

/** A row of the list: one mandate. */
export interface MembersListRow {
  readonly memberId: string
  readonly fullName: string
  readonly chamber: MembersListChamber
  /** The per-chamber group slug, derived as the server derives it; empty when the row has no group. */
  readonly groupId: string
  readonly groupName: string
  readonly constituencyName: string | null
  /** False once the seat has ended (resignation, death, …): the row stays, its votes stay its own. */
  readonly isCurrent: boolean
  readonly color: string
}

export interface MembersListPage {
  readonly rows: readonly MembersListRow[]
  readonly total: number
  /** The server caps totals at 10,000 and says so: such a total is printed as an estimate. */
  readonly totalEstimated: boolean
  readonly page: number
  readonly totalPages: number
}

/** What the list asks the API for. */
export interface MembersListQuery {
  readonly q: string
  readonly chamber: MembersListChamber | undefined
  readonly grup: readonly string[]
  readonly judet: readonly string[]
  readonly page: number
}

export interface MembersListState extends MembersListQuery {
  /** `find=1`: the old "Găsește reprezentantul" link; it opens the county control, then leaves the address. */
  readonly find: boolean
}

/** The keys the list reads, as its route schema gives them. */
export interface MembersListSearchInput {
  readonly q?: string
  readonly chamber?: string
  readonly grup?: string | readonly string[]
  readonly judet?: string | readonly string[]
  readonly page?: number
  readonly find?: string | number
}

function asList(value: string | readonly string[] | undefined): readonly string[] {
  if (value === undefined) return []
  const values = typeof value === 'string' ? [value] : value
  return [...new Set(values.map((entry) => entry.trim()).filter((entry) => entry.length > 0))]
}

/** The address as the list's state. `chamber=all` and `chamber=comun` (a votes value) mean no chamber. */
export function readMembersListState(search: MembersListSearchInput): MembersListState {
  return {
    q: search.q?.trim() ?? '',
    chamber: search.chamber === 'camera' || search.chamber === 'senat' ? search.chamber : undefined,
    grup: asList(search.grup),
    judet: asList(search.judet),
    page: search.page !== undefined && Number.isInteger(search.page) && search.page > 1 ? search.page : 1,
    find: search.find === '1' || search.find === 1,
  }
}

export const isMembersListFiltered = (state: MembersListQuery): boolean => state.q !== '' || state.chamber !== undefined || state.grup.length > 0 || state.judet.length > 0

/**
 * A change to the address, for `mergeListSearch` / `useListSearchUpdate`: `undefined` drops a key, a list of one is
 * written as its one value (today's addresses read the same), page one is no key at all.
 */
export type MembersListPatch = {
  readonly q?: string | undefined
  readonly chamber?: MembersListChamber | undefined
  readonly grup?: readonly string[] | undefined
  readonly judet?: readonly string[] | undefined
  readonly page?: number | undefined
  readonly find?: undefined
}

const listValue = (values: readonly string[] | undefined): string | string[] | undefined =>
  values === undefined || values.length === 0 ? undefined : values.length === 1 ? values[0] : [...values]

export function toAddressPatch(patch: MembersListPatch): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if ('q' in patch) out.q = patch.q ? patch.q : undefined
  if ('chamber' in patch) out.chamber = patch.chamber
  if ('grup' in patch) out.grup = listValue(patch.grup)
  if ('judet' in patch) out.judet = listValue(patch.judet)
  if ('page' in patch) out.page = patch.page !== undefined && patch.page > 1 ? patch.page : undefined
  if ('find' in patch) out.find = undefined
  // A filter's choices and pages are not a page size: an old link's `pageSize` leaves with the first change.
  out.pageSize = undefined
  return out
}

/** Every filter emptied (the language and anything else not the list's stays). */
export const CLEAR_MEMBERS_FILTERS: MembersListPatch = { q: undefined, chamber: undefined, grup: undefined, judet: undefined, page: undefined }

/**
 * A group's colour square. In dark mode it gets a thin light ring: AUR's #111 and the dark background (#121212) are
 * otherwise one colour, and USR's blue is weak against it.
 */
export const GROUP_SWATCH_CLASS = 'size-2.5 shrink-0 rounded-[2px] dark:ring-1 dark:ring-foreground/40'

// The unaffiliated members come as an entry of the groups list; its id starts with this. They are not a group.
const UNAFFILIATED_ID = /^neafiliat/u
export const isUnaffiliatedGroupId = (groupId: string): boolean => UNAFFILIATED_ID.test(groupId)

/** The chamber a group id names (`…-camera_deputatilor`, `…-senat`). */
export function chamberOfGroupId(groupId: string): MembersListChamber | undefined {
  if (groupId.endsWith('-camera_deputatilor')) return 'camera'
  if (groupId.endsWith('-senat')) return 'senat'
  return undefined
}

/**
 * Picking a group. Design A keeps the groups picked in one chamber: a group of the other chamber starts the pick
 * again, and the chamber is set with it, where the reader sees it. Dropping the last group keeps the chamber.
 */
export function toggleGroupPatch(state: MembersListQuery, groupId: string): MembersListPatch {
  const chamber = chamberOfGroupId(groupId)
  const kept = state.grup.filter((id) => chamberOfGroupId(id) === chamber)
  const next = kept.includes(groupId) ? kept.filter((id) => id !== groupId) : [...kept, groupId]
  return { grup: next, chamber: next.length > 0 ? chamber : state.chamber, page: undefined }
}

/** Changing the chamber drops the groups picked that belong to the other one. */
export function chamberPatch(state: MembersListQuery, chamber: MembersListChamber | undefined): MembersListPatch {
  return { chamber, grup: chamber === undefined ? state.grup : state.grup.filter((id) => chamberOfGroupId(id) === chamber), page: undefined }
}

export function toggleCountyPatch(state: MembersListQuery, slug: string): MembersListPatch {
  return { judet: state.judet.includes(slug) ? state.judet.filter((entry) => entry !== slug) : [...state.judet, slug], page: undefined }
}

const SERVER_FOLD: Readonly<Record<string, string>> = { ă: 'a', â: 'a', î: 'i', ș: 's', ş: 's', ț: 't', ţ: 't', Ă: 'a', Â: 'a', Î: 'i', Ș: 's', Ş: 's', Ț: 't', Ţ: 't' }

/** The server's fold for names and constituencies (`shared/shell/repo/fold.ts`): Romanian letters, marks, case. */
export function foldAsServer(value: string): string {
  let out = ''
  for (const letter of value) out += SERVER_FOLD[letter] ?? letter
  return out.normalize('NFKD').replace(/[̀-ͯ]/gu, '').toLowerCase().trim()
}

/**
 * Whether a seat meets the list's filter, by the server's own rule for `parliamentMembers`, so the hemicycle lights
 * the seats the list holds: every word of the name is in the folded name; a group matches by id or name; a county by
 * its folded name. The list also holds ended mandates, which have no seat: they are never lit.
 */
export function seatMatches(seat: MembersListSeat, state: MembersListQuery): boolean {
  if (state.chamber !== undefined && seat.chamber !== state.chamber) return false
  if (state.grup.length > 0) {
    const wanted = state.grup.map((id) => id.toLowerCase())
    if (!wanted.includes(seat.groupId.toLowerCase()) && !wanted.includes(seat.groupName.toLowerCase())) return false
  }
  if (state.judet.length > 0) {
    if (seat.constituencyName === null) return false
    const county = foldAsServer(seat.constituencyName)
    if (!state.judet.some((slug) => foldAsServer(slug) === county)) return false
  }
  if (state.q !== '') {
    const name = foldAsServer(seat.fullName)
    if (
      !foldAsServer(state.q)
        .split(/\s+/u)
        .every((word) => name.includes(word))
    )
      return false
  }
  return true
}

/** Largest first, the unaffiliated members last (they are not a group), then by id so the order never wobbles. */
export function compareGroups(left: { readonly groupId: string; readonly count: number }, right: { readonly groupId: string; readonly count: number }): number {
  return Number(isUnaffiliatedGroupId(left.groupId)) - Number(isUnaffiliatedGroupId(right.groupId)) || right.count - left.count || left.groupId.localeCompare(right.groupId)
}

/** A chamber's seats in the order the hemicycle draws them, left to right: group by group, as the rows list them. */
export function orderSeatsForHemicycle(seats: readonly MembersListSeat[]): readonly MembersListSeat[] {
  const counts = new Map<string, number>()
  for (const seat of seats) counts.set(seat.groupId, (counts.get(seat.groupId) ?? 0) + 1)
  const order = [...counts.entries()].map(([groupId, count]) => ({ groupId, count })).sort(compareGroups)
  const rank = new Map(order.map((entry, index) => [entry.groupId, index]))
  // A stable sort: within a group the seats keep the server's order (by name).
  return [...seats].sort((left, right) => (rank.get(left.groupId) ?? 0) - (rank.get(right.groupId) ?? 0))
}

/**
 * A county as a reader writes it. The source prints them in capitals ("BISTRIŢA-NĂSĂUD"); only the case changes
 * ("Bistriţa-Năsăud"), the letters stay the source's.
 */
export function countyLabel(name: string): string {
  return name.toLocaleLowerCase('ro').replace(/(^|[\s-])(\p{L})/gu, (_match, lead: string, letter: string) => `${lead}${letter.toLocaleUpperCase('ro')}`)
}

/** One entry of the county control: a constituency across the chambers the list shows. */
export interface MembersListCounty {
  readonly slug: string
  readonly name: string
  /** Mandates there in the chambers shown: the count the list will print once it is picked (no other filter). */
  readonly mandates: number
}

/** The counties to choose from: one entry per constituency, its mandates summed over the chamber(s) shown. */
export function countiesForChamber(constituencies: readonly MembersListConstituency[], chamber: MembersListChamber | undefined): readonly MembersListCounty[] {
  const bySlug = new Map<string, { name: string; mandates: number }>()
  for (const entry of constituencies) {
    const known = bySlug.get(entry.slug)
    const mandates = chamber === undefined || entry.chamber === chamber ? entry.mandates : 0
    bySlug.set(entry.slug, { name: known?.name ?? entry.name, mandates: (known?.mandates ?? 0) + mandates })
  }
  return [...bySlug.entries()].map(([slug, value]) => ({ slug, ...value })).sort((left, right) => left.name.localeCompare(right.name, 'ro'))
}
