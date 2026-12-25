import type { ParliamentVoteSummary, ParliamentVotesSearch } from '@/schemas/parliament'
import type { MemberVoteChoice, ParliamentVotesListSearch, VoteKind, VoteOutcome, VoteSort } from '@/schemas/parliament-search'
import { formatVotePrintedClock } from './formatting'
import { rollingWindow } from './vote-activity-grid'
import { DEFAULT_VOTE_SORT, readVoteKinds } from './votes-filter-state'

/**
 * The votes list in design A, the register by day (owner, 9 Dec 2026): what it reads, what its controls write, and how
 * it groups the rows. Pure, so the page and its tests share one definition.
 */

/** An anonymous reader has the first page only, so the first page is a long one: fifty votes (it was ten). */
export const VOTES_LIST_PAGE_SIZE = 50

/** The chambers the list narrows to; `undefined` is every chamber (`all` in an old address means the same). */
export type VotesRegisterChamber = 'camera' | 'senat' | 'comun'

export function chamberOf(search: Pick<ParliamentVotesSearch, 'chamber'>): VotesRegisterChamber | undefined {
  return search.chamber === undefined || search.chamber === 'all' ? undefined : search.chamber
}

/** The results the server filters on (dev API, 9 Dec 2026: „outcome must be one of adoptat, respins"). */
const SERVED_OUTCOMES: ReadonlySet<VoteOutcome> = new Set<VoteOutcome>(['adoptat', 'respins'])

/**
 * The votes read for the address: the filters in force and the page size (the address's `pageSize`, 1 to 100, else
 * fifty). `page` is not read: the list pages forward on the cursor. Only the keys that are set, so one view is one
 * query in the cache.
 *
 * An address the server would refuse is read as the controls would have written it: a result it does not filter on
 * (`egalitate`, `necunoscut`) is dropped, and a group's position over every chamber with no period is read over the
 * last twelve months (the period then shows among the filters in force, as `withGroupRules` writes it).
 */
export function votesListRead(search: ParliamentVotesListSearch, today: Date = new Date()): ParliamentVotesSearch {
  const kinds = readVoteKinds(search)
  const chamber = chamberOf(search)
  const q = search.q?.trim()
  const groupWindow = isGroupPeriodImplied(search) ? rollingWindow({ months: 12, today }) : undefined
  const from = search.from ?? groupWindow?.startIso
  const to = search.to ?? groupWindow?.endIso
  return {
    ...(q ? { q } : {}),
    ...(chamber ? { chamber } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(search.outcome && SERVED_OUTCOMES.has(search.outcome) ? { outcome: search.outcome } : {}),
    ...(kinds.length > 0 ? { tipVot: [...kinds] } : {}),
    ...(search.grupVot ? { grupVot: search.grupVot } : {}),
    // A stance with no group describes no set of votes: it is not read (the filter builder drops it too).
    ...(search.grupVot && search.alegere ? { alegere: search.alegere } : {}),
    ...(search.ordine && search.ordine !== DEFAULT_VOTE_SORT ? { ordine: search.ordine } : {}),
    pageSize: search.pageSize ?? VOTES_LIST_PAGE_SIZE,
  }
}

/**
 * Whether the address names a group over every chamber with no period, so the read adds the last twelve months. The page
 * then says „Ultimele 12 luni" rather than the dates: they come from the clock, and a page the server rendered (and a
 * cache kept) before midnight would not match the browser's after it.
 */
export function isGroupPeriodImplied(search: Pick<ParliamentVotesSearch, 'grupVot' | 'chamber' | 'from' | 'to'>): boolean {
  return Boolean(search.grupVot) && chamberOf(search) === undefined && !search.from && !search.to
}

/** What a control may change: the list's own keys. `undefined` takes a key out of the address. */
export type VotesPatch = {
  readonly q?: string | undefined
  readonly chamber?: VotesRegisterChamber | undefined
  readonly from?: string | undefined
  readonly to?: string | undefined
  readonly outcome?: VoteOutcome | undefined
  readonly tipVot?: readonly VoteKind[] | undefined
  readonly grupVot?: string | undefined
  readonly alegere?: MemberVoteChoice | undefined
  readonly ordine?: VoteSort | undefined
  readonly page?: number | undefined
}

/**
 * „Șterge filtrele" and „Șterge tot": everything, the search words and the chamber included (as today). The page
 * size is not a filter and stays.
 */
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
  page: undefined,
}

/**
 * A change as the address takes it, with the rules for a group's position applied in the same step: a stance needs its
 * group, and an empty period is filled with the last twelve months, in sight. Over every chamber the server asks for a
 * period, so it is always there. In one chamber (owner, 24 Dec 2026: every year of a whole chamber takes seconds) it
 * comes with the group, and the reader may take it off; every year then stays. `current` is the address itself, not
 * what is read for it: a period the read implies counts as none. A filter change starts the list over (`page` leaves
 * the address).
 */
export function withGroupRules(current: ParliamentVotesSearch, changes: VotesPatch, today: Date): VotesPatch {
  const next = { ...current, ...changes }
  const out: { -readonly [K in keyof VotesPatch]: VotesPatch[K] } = { ...changes, page: undefined }
  if (!next.grupVot && next.alegere) out.alegere = undefined
  const isDayGivenUp = Boolean(current.from) && current.from === current.to
  const mayHaveNoPeriod = chamberOf(next) !== undefined && chamberOf(current) !== undefined && Boolean(current.grupVot) && !isDayGivenUp
  if (next.grupVot && !mayHaveNoPeriod && !next.from && !next.to) {
    const window = rollingWindow({ months: 12, today })
    out.from = window.startIso
    out.to = window.endIso
  }
  return out
}

/** The address keys of a patch: lists as lists, the rest as they are (`undefined` drops a key). */
export function patchToAddress(patch: VotesPatch): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch }
  if (patch.tipVot !== undefined) out.tipVot = patch.tipVot.length > 0 ? [...patch.tipVot] : undefined
  return out
}

/** The sort in force: the newest first when the address names none. */
export function sortOf(search: Pick<ParliamentVotesSearch, 'ordine'>): VoteSort {
  return search.ordine ?? DEFAULT_VOTE_SORT
}

/**
 * Day headings stand over a date order with no title search. A search finds a vote here and one there: a heading over
 * each would be three lines for one vote, so those rows say their own date and chamber.
 */
export function isGroupedByDay(search: Pick<ParliamentVotesSearch, 'ordine' | 'q'>): boolean {
  return sortOf(search).startsWith('voteDate') && !search.q?.trim()
}

/** The filters in force, one removable entry each (labels are the page's). The chamber and the search are on the page. */
export type ActiveVotesFilter =
  | { readonly key: 'period'; readonly from: string | undefined; readonly to: string | undefined; readonly clear: VotesPatch }
  | { readonly key: 'outcome'; readonly outcome: VoteOutcome; readonly clear: VotesPatch }
  | { readonly key: `kind-${VoteKind}`; readonly kind: VoteKind; readonly clear: VotesPatch }
  | { readonly key: 'group'; readonly group: string; readonly choice: MemberVoteChoice | undefined; readonly clear: VotesPatch }
  | { readonly key: 'sort'; readonly sort: VoteSort; readonly clear: VotesPatch }

export function activeVotesFilters(search: ParliamentVotesSearch): ActiveVotesFilter[] {
  const out: ActiveVotesFilter[] = []
  if (search.from || search.to) out.push({ key: 'period', from: search.from, to: search.to, clear: { from: undefined, to: undefined } })
  if (search.outcome) out.push({ key: 'outcome', outcome: search.outcome, clear: { outcome: undefined } })
  const kinds = readVoteKinds(search)
  for (const kind of kinds) {
    const rest = kinds.filter((entry) => entry !== kind)
    out.push({ key: `kind-${kind}`, kind, clear: { tipVot: rest.length > 0 ? rest : undefined } })
  }
  if (search.grupVot) out.push({ key: 'group', group: search.grupVot, choice: search.alegere, clear: { grupVot: undefined, alegere: undefined } })
  if (search.ordine && search.ordine !== DEFAULT_VOTE_SORT) out.push({ key: 'sort', sort: search.ordine, clear: { ordine: undefined } })
  return out
}

/** How many of the panel's fields narrow the list: the number on „Filtre". The kinds count once. */
export function panelFilterCount(search: ParliamentVotesSearch): number {
  const entries = activeVotesFilters(search)
  return entries.filter((entry) => !entry.key.startsWith('kind-')).length + (readVoteKinds(search).length > 0 ? 1 : 0)
}

/** Whether anything narrows the list at all, the search and the chamber included: when „Șterge" has work to do. */
export function hasAnyVotesFilter(search: ParliamentVotesSearch): boolean {
  return Boolean(search.q?.trim()) || chamberOf(search) !== undefined || activeVotesFilters(search).length > 0
}

// ── a vote ──────────────────────────────────────────────────────────────────

/** A vote's served day (`YYYY-MM-DD`), or `null` when the API serves none. */
export function voteDay(vote: Pick<ParliamentVoteSummary, 'heldAt'>): string | null {
  return vote.heldAt === null ? null : vote.heldAt.slice(0, 10)
}

/**
 * The clock the chamber printed for the division („12:19"), from its own text, never through a `Date`. Camera and
 * joint divisions carry it; the Senate publishes none, and nothing is shown then.
 */
export function voteClock(vote: Pick<ParliamentVoteSummary, 'heldAtSourceText'>): string | undefined {
  return formatVotePrintedClock(vote.heldAtSourceText)
}

/**
 * Which side of the tally leads, from the served relation and the counts: `for` (more for than against), `against`
 * (more against), `tie`, or `unpublished` (the source published no counts). It says nothing about a bill: a chamber
 * voting for a rejection report leads `for`.
 */
export type TallyLead = 'for' | 'against' | 'tie' | 'unpublished'

export function tallyLead(vote: Pick<ParliamentVoteSummary, 'tallyRelation' | 'tally'>): TallyLead {
  if (vote.tallyRelation === 'for_exceeds_against') return 'for'
  if (vote.tallyRelation === 'for_does_not_exceed_against') return vote.tally.pentru === vote.tally.impotriva ? 'tie' : 'against'
  return 'unpublished'
}

/**
 * Whether a group name of the votes data is the unaffiliated members, not a group (owner rule: not a party). The votes
 * spell them „neafiliat", „Senatori neafiliați" and „Parlamentar fara apartenenta la grupurile parlamentare" (dev API,
 * 9 Dec 2026).
 */
export function isUnaffiliatedVoteGroup(name: string): boolean {
  const folded = name.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('ro')
  return folded.includes('neafiliat') || folded.includes('fara apartenenta')
}

/** Whether a subject only repeats the title (it is then not printed twice). */
export function repeatsTitle(subject: string | undefined, title: string): boolean {
  return subject !== undefined && subject.trim().toLocaleLowerCase('ro') === title.trim().toLocaleLowerCase('ro')
}

// ── the register ────────────────────────────────────────────────────────────

export type Run<T> = { readonly key: string; readonly items: T[] }

/** Splits a list into runs of neighbours that share a key: the list's own order is kept, nothing is re-sorted. */
export function runs<T>(items: readonly T[], keyOf: (item: T) => string): Run<T>[] {
  const out: Run<T>[] = []
  for (const item of items) {
    const key = keyOf(item)
    const last = out[out.length - 1]
    if (last && last.key === key) last.items.push(item)
    else out.push({ key, items: [item] })
  }
  return out
}

/** The key of a vote's day run: its day, or one shared key for the votes with no served date. */
export const UNDATED_DAY = 'fara-data'

export type RegisterDay = {
  readonly key: string
  /** `null` for the votes the API serves no date for. */
  readonly day: string | null
  readonly chambers: ReadonlyArray<{ readonly chamber: ParliamentVoteSummary['chamber']; readonly votes: readonly ParliamentVoteSummary[] }>
}

/**
 * The register: the votes under their day, and within a day under the chamber that voted, in the order the server gave
 * them. A chamber that comes back later in the same day is a second run (the server orders by day, not by chamber).
 */
export function registerDays(votes: readonly ParliamentVoteSummary[]): RegisterDay[] {
  return runs(votes, (vote) => voteDay(vote) ?? UNDATED_DAY).map((run) => ({
    key: run.key,
    day: run.key === UNDATED_DAY ? null : run.key,
    chambers: runs(run.items, (vote) => vote.chamber).map((chamberRun) => ({ chamber: chamberRun.items[0]!.chamber, votes: chamberRun.items })),
  }))
}
