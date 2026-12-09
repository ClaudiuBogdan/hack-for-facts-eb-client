import { useNavigate } from '@tanstack/react-router'
import { getOutcomeLabel, getVoteChamberLabel } from '@/features/parliament/lib/formatting'
import { DEFAULT_VOTE_SORT, readVoteKinds, VOTE_KIND_LABELS, VOTE_SORT_LABELS } from '@/features/parliament/lib/votes-filter-state'
import { rollingWindow } from '@/features/parliament/lib/vote-activity-grid'
import type { ParliamentVotesSearch } from '@/schemas/parliament'
import { MEMBER_VOTE_CHOICES, VOTE_KINDS, VOTE_OUTCOMES, VOTE_SORTS, type MemberVoteChoice, type VoteKind, type VoteOutcome, type VoteSort } from '@/schemas/parliament-search'
import { useTabSearch } from './tabs.shared'

/**
 * The votes list's state, kept in the address under today's own keys (`q`, `chamber`, `from`, `to`, `outcome`,
 * `tipVot`, `grupVot`, `alegere`, `ordine`, `pageSize`), so a view can be shared and the real page can take the design
 * without renaming anything.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const CHAMBERS = ['camera', 'senat', 'comun'] as const
export type VotesChamber = (typeof CHAMBERS)[number]

/** What a control may change: today's keys. `undefined` removes a key. */
export type VotesPatch = {
  readonly q?: string | undefined
  readonly chamber?: VotesChamber | undefined
  readonly from?: string | undefined
  readonly to?: string | undefined
  readonly outcome?: VoteOutcome | undefined
  readonly tipVot?: readonly VoteKind[] | undefined
  readonly grupVot?: string | undefined
  readonly alegere?: MemberVoteChoice | undefined
  readonly ordine?: VoteSort | undefined
}

export const EVERY_FILTER_CLEARED: VotesPatch = {
  q: undefined,
  chamber: undefined,
  from: undefined,
  to: undefined,
  outcome: undefined,
  tipVot: undefined,
  grupVot: undefined,
  alegere: undefined,
  ordine: undefined,
}

function oneOf<T extends string>(values: readonly T[], value: string | undefined): T | undefined {
  return values.find((entry) => entry === value)
}

/** `tipVot` is one kind or a list; the shared reader hands a list back as JSON text. */
function readKinds(value: string | undefined): VoteKind[] {
  if (!value) return []
  let entries: unknown = value
  if (value.startsWith('[')) {
    try {
      entries = JSON.parse(value)
    } catch {
      return []
    }
  }
  const list = Array.isArray(entries) ? entries : [entries]
  return VOTE_KINDS.filter((kind) => list.includes(kind))
}

/** Today's `pageSize` key, within the API's bounds (1 to 100); anything else is the design's own page size. */
function readPageSize(value: string | undefined, fallback: number): number {
  const size = value && /^\d{1,3}$/.test(value) ? Number(value) : Number.NaN
  return size >= 1 && size <= 100 ? size : fallback
}

/** The address as the votes read takes it: only the keys that are set, so the same view is the same query. */
export function readVotesSearch(raw: Readonly<Record<string, string | undefined>>, defaultPageSize: number): ParliamentVotesSearch {
  const kinds = readKinds(raw.tipVot)
  const chamber = oneOf(CHAMBERS, raw.chamber)
  const outcome = oneOf(VOTE_OUTCOMES, raw.outcome)
  const choice = oneOf(MEMBER_VOTE_CHOICES, raw.alegere)
  const sort = oneOf(VOTE_SORTS, raw.ordine)
  const q = raw.q?.trim()
  return {
    ...(q ? { q } : {}),
    ...(chamber ? { chamber } : {}),
    ...(raw.from && ISO_DAY.test(raw.from) ? { from: raw.from } : {}),
    ...(raw.to && ISO_DAY.test(raw.to) ? { to: raw.to } : {}),
    ...(outcome ? { outcome } : {}),
    ...(kinds.length > 0 ? { tipVot: kinds } : {}),
    ...(raw.grupVot ? { grupVot: raw.grupVot } : {}),
    // A stance with no group describes no set of votes: it is not read.
    ...(raw.grupVot && choice ? { alegere: choice } : {}),
    ...(sort && sort !== DEFAULT_VOTE_SORT ? { ordine: sort } : {}),
    page: 1,
    pageSize: readPageSize(raw.pageSize, defaultPageSize),
  }
}

/**
 * The server's two rules for a group's position, applied where the change is made, in the same step:
 * a stance needs its group; and with every chamber listed, a group is searched within a period, so an empty
 * period is filled with the last twelve months, in sight (the period's own chip and fields show it).
 */
function withGroupRules(current: ParliamentVotesSearch, changes: VotesPatch): VotesPatch {
  const next = { ...current, ...changes }
  const out: { -readonly [K in keyof VotesPatch]: VotesPatch[K] } = { ...changes }
  if (!next.grupVot && next.alegere) out.alegere = undefined
  if (next.grupVot && !next.chamber && !next.from && !next.to) {
    const window = rollingWindow({ months: 12, today: new Date() })
    out.from = window.startIso
    out.to = window.endIso
  }
  return out
}

export type VotesState = {
  readonly search: ParliamentVotesSearch
  /** Applies at once, in place of the current address (as today), without moving the page. */
  readonly change: (changes: VotesPatch) => void
}

export function useVotesState(pageSize: number): VotesState {
  const raw = useTabSearch()
  const navigate = useNavigate()
  const search = readVotesSearch(raw, pageSize)
  const change = (changes: VotesPatch) => {
    const patch = withGroupRules(search, changes)
    void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...patch })) as never, hash: '', replace: true, resetScroll: false })
  }
  return { search, change }
}

/** The sort in force (the newest first when the address names none). */
export function sortOf(search: ParliamentVotesSearch): VoteSort {
  return search.ordine ?? DEFAULT_VOTE_SORT
}

/** Rows follow one another by day only under a date order. */
export function isDateOrder(search: ParliamentVotesSearch): boolean {
  return sortOf(search).startsWith('voteDate')
}

/** `2026-01-28` as „28 ian. 2026". */
export function shortDay(iso: string): string {
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** `2026-12-07` as „Luni, 7 decembrie 2026": the weekday is the calendar's, the date the source's. */
export function longDay(iso: string): string {
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return iso
  const text = parsed.toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return text.charAt(0).toLocaleUpperCase('ro') + text.slice(1)
}

export const CHOICE_LABELS: Readonly<Record<MemberVoteChoice, string>> = {
  pentru: 'Pentru',
  impotriva: 'Împotrivă',
  abtinere: 'Abținere',
  nu_a_votat: 'Nu au votat',
}

export type ActiveFilter = {
  readonly key: string
  readonly label: string
  readonly clear: VotesPatch
}

/**
 * Every narrowing in force, as one removable entry each. `skip` leaves out what the page already shows as a
 * pressed control (the chamber where it is a row of buttons on the page).
 */
export function activeFilters(search: ParliamentVotesSearch, skip: { readonly chamber?: boolean; readonly q?: boolean; readonly period?: boolean } = {}): ActiveFilter[] {
  const out: ActiveFilter[] = []
  if (search.q && !skip.q) out.push({ key: 'q', label: `Conține: ${search.q}`, clear: { q: undefined } })
  if (search.chamber && search.chamber !== 'all' && !skip.chamber) out.push({ key: 'chamber', label: getVoteChamberLabel(search.chamber), clear: { chamber: undefined } })
  if ((search.from || search.to) && !skip.period) {
    const label = search.from && search.from === search.to ? shortDay(search.from) : `${search.from ? shortDay(search.from) : 'început'} – ${search.to ? shortDay(search.to) : 'prezent'}`
    out.push({ key: 'period', label, clear: { from: undefined, to: undefined } })
  }
  // The filter's own words, not the raw value: the result is the tally's majority, not the fate of a bill.
  if (search.outcome) out.push({ key: 'outcome', label: getOutcomeLabel(search.outcome), clear: { outcome: undefined } })
  const kinds = readVoteKinds(search)
  for (const kind of kinds) {
    const rest = kinds.filter((entry) => entry !== kind)
    out.push({ key: `kind-${kind}`, label: VOTE_KIND_LABELS[kind], clear: { tipVot: rest.length > 0 ? rest : undefined } })
  }
  if (search.grupVot) {
    out.push({ key: 'group', label: search.alegere ? `${search.grupVot}: ${CHOICE_LABELS[search.alegere]}` : `${search.grupVot}: toate voturile`, clear: { grupVot: undefined, alegere: undefined } })
  }
  if (search.ordine) out.push({ key: 'sort', label: `Ordine: ${VOTE_SORT_LABELS[search.ordine].toLowerCase()}`, clear: { ordine: undefined } })
  return out
}
